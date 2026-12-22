/**
 * 계정 저장소(아이디 + 비밀번호, §J-2). FIGHT GUYS(vitamindu/evnbin server/accounts.ts)와 같은 방식을 새로 작성.
 *
 * - 저장: dataDir/accounts.json 하나(원자적 쓰기: 임시 파일 → rename). Fly에서는 볼륨 /data, 로컬은 ./.data.
 * - 비밀번호: scrypt(N=16384, r=8, p=1, 64바이트) + 사용자별 16바이트 salt, 비교는 timingSafeEqual.
 * - 토큰: 무작위 32바이트(base64url). 파일에는 SHA-256 해시만 저장, 30일 만료, 계정당 최대 10개.
 * - 닉네임: 화면에 보이는 이름, 대소문자 구분 없이 하나만.
 * - 친구: 계정 키 목록. 추가·삭제는 항상 양쪽에.
 * - 프로필 사진(§J-7): dataDir/avatars/<계정 키 해시>.txt 에 data URL로. accounts.json에는 버전 번호만.
 */
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  addRecord, emptyRecord, isValidNickname, isValidPassword, isValidUsername, type ErrorCode, type MatchRecord, type PlayerRecord, type RankChange,
} from '../../src/net/protocol';
import { applyRank } from '../../src/game/rank';

export class AccountError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

export const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_TOKENS = 10;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LEN = 64;

interface StoredToken {
  hash: string;
  expiresAt: number;
}

interface StoredUser {
  username: string;
  nickname: string;
  salt: string;
  hash: string;
  createdAt: number;
  friends: string[];
  tokens: StoredToken[];
  /** 온라인 전적(§J-5). 예전 계정에는 없다 */
  record?: PlayerRecord;
  /** 프로필 사진 버전(없거나 0이면 사진 없음, §J-7) */
  av?: number;
}

interface StoreFile {
  version: 1;
  users: Record<string, StoredUser>;
}

export const accountKey = (username: string): string => username.toLowerCase();
const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize('NFC'), salt, KEY_LEN, SCRYPT, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

/** 데이터 폴더: DATA_DIR → /data(있으면) → ./.data */
export function defaultDataDir(): string {
  if (process.env.DATA_DIR) return process.env.DATA_DIR;
  if (existsSync('/data')) return '/data';
  return join(process.cwd(), '.data');
}

export interface Session {
  token: string;
  key: string;
}

export class AccountStore {
  private data: StoreFile = { version: 1, users: {} };
  /** 토큰 해시 → 계정 키 */
  private readonly byToken = new Map<string, string>();
  /** 소문자 닉네임 → 계정 키 */
  private readonly byNick = new Map<string, string>();
  /** 같은 아이디·닉네임으로 동시에 가입하는 것을 막는다 */
  private readonly pending = new Set<string>();
  private readonly file: string | null;
  private readonly avatarDir: string | null;
  /** 읽어 둔 프로필 사진(계정 키 → data URL). 파일 없이 돌 때는 여기에만 */
  private readonly avatars = new Map<string, string>();

  /** dir이 null이면 파일 없이 메모리에만(테스트) */
  constructor(
    dir: string | null,
    private readonly now: () => number = Date.now,
    private readonly log: (m: string) => void = (m) => console.log(m),
  ) {
    if (dir) {
      mkdirSync(dir, { recursive: true });
      this.file = join(dir, 'accounts.json');
      this.avatarDir = join(dir, 'avatars');
      mkdirSync(this.avatarDir, { recursive: true });
      this.load();
    } else {
      this.file = null;
      this.avatarDir = null;
    }
  }

  get size(): number {
    return Object.keys(this.data.users).length;
  }

  private load(): void {
    if (!this.file || !existsSync(this.file)) return;
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf8')) as StoreFile;
      if (!parsed || typeof parsed.users !== 'object') throw new Error('bad format');
      this.data = { version: 1, users: parsed.users };
    } catch (err) {
      // 깨진 파일은 지우지 않고 옆에 남긴다
      const backup = `${this.file}.corrupt-${this.now()}`;
      renameSync(this.file, backup);
      this.log(`[accounts] could not read accounts file (${(err as Error).message}); moved aside`);
      this.data = { version: 1, users: {} };
    }
    const t = this.now();
    for (const [key, u] of Object.entries(this.data.users)) {
      u.tokens = (u.tokens ?? []).filter((tok) => tok.expiresAt > t);
      for (const tok of u.tokens) this.byToken.set(tok.hash, key);
      u.friends = Array.isArray(u.friends) ? u.friends.filter((f) => typeof f === 'string') : [];
      this.byNick.set(u.nickname.toLowerCase(), key);
    }
    for (const u of Object.values(this.data.users)) u.friends = u.friends.filter((f) => this.data.users[f]);
  }

  private save(): void {
    if (!this.file) return;
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data));
    renameSync(tmp, this.file);
  }

  private issueToken(key: string, user: StoredUser): string {
    const token = randomBytes(32).toString('base64url');
    const hash = sha256(token);
    user.tokens.push({ hash, expiresAt: this.now() + TOKEN_TTL_MS });
    while (user.tokens.length > MAX_TOKENS) {
      const old = user.tokens.shift()!;
      this.byToken.delete(old.hash);
    }
    this.byToken.set(hash, key);
    return token;
  }

  async signup(username: unknown, password: unknown, nickname: unknown): Promise<Session> {
    if (!isValidUsername(username)) throw new AccountError('invalid_username');
    if (!isValidNickname(nickname)) throw new AccountError('invalid_nickname');
    if (!isValidPassword(password)) throw new AccountError('weak_password');
    const key = accountKey(username);
    const nick = `#${nickname.toLowerCase()}`;
    if (this.data.users[key] || this.pending.has(key)) throw new AccountError('username_taken');
    if (this.byNick.has(nickname.toLowerCase()) || this.pending.has(nick)) throw new AccountError('nickname_taken');
    this.pending.add(key);
    this.pending.add(nick);
    try {
      const salt = randomBytes(16);
      const hash = await scrypt(password, salt);
      const user: StoredUser = {
        username, nickname, salt: salt.toString('base64'), hash: hash.toString('base64'),
        createdAt: this.now(), friends: [], tokens: [],
      };
      this.data.users[key] = user;
      this.byNick.set(nickname.toLowerCase(), key);
      const token = this.issueToken(key, user);
      this.save();
      return { token, key };
    } finally {
      this.pending.delete(key);
      this.pending.delete(nick);
    }
  }

  async login(username: unknown, password: unknown): Promise<Session> {
    const key = typeof username === 'string' ? accountKey(username) : '';
    const user = key ? this.data.users[key] : undefined;
    const pw = typeof password === 'string' ? password.slice(0, 200) : '';
    // 없는 아이디도 같은 시간이 걸리게 한 번 계산한다
    const salt = user ? Buffer.from(user.salt, 'base64') : randomBytes(16);
    const got = await scrypt(pw, salt);
    if (!user) throw new AccountError('bad_credentials');
    const want = Buffer.from(user.hash, 'base64');
    if (want.length !== got.length || !timingSafeEqual(want, got)) throw new AccountError('bad_credentials');
    const token = this.issueToken(key, user);
    this.save();
    return { token, key };
  }

  /** 토큰 → 계정 키(없거나 만료면 null) */
  verify(token: unknown): string | null {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
    const h = sha256(token);
    const key = this.byToken.get(h);
    if (!key) return null;
    const user = this.data.users[key];
    const tok = user?.tokens.find((t) => t.hash === h);
    if (!user || !tok) {
      this.byToken.delete(h);
      return null;
    }
    if (tok.expiresAt <= this.now()) {
      user.tokens = user.tokens.filter((t) => t !== tok);
      this.byToken.delete(h);
      this.save();
      return null;
    }
    return key;
  }

  logout(token: unknown): void {
    const key = this.verify(token);
    if (!key) return;
    const h = sha256(token as string);
    const user = this.data.users[key]!;
    user.tokens = user.tokens.filter((t) => t.hash !== h);
    this.byToken.delete(h);
    this.save();
  }

  username(key: string): string | null {
    return this.data.users[key]?.username ?? null;
  }

  nickname(key: string): string | null {
    return this.data.users[key]?.nickname ?? null;
  }

  /** 닉네임 → 계정 키(대소문자 무시) */
  findByNickname(nickname: unknown): string | null {
    if (typeof nickname !== 'string') return null;
    return this.byNick.get(nickname.trim().toLowerCase()) ?? null;
  }

  friends(key: string): string[] {
    return [...(this.data.users[key]?.friends ?? [])];
  }

  areFriends(a: string, b: string): boolean {
    return this.data.users[a]?.friends.includes(b) ?? false;
  }

  /** 닉네임으로 친구 추가(바로 서로 친구). 상대 계정 키를 돌려준다 */
  addFriend(key: string, nickname: unknown): string {
    const me = this.data.users[key];
    if (!me) throw new AccountError('unauthorized');
    const other = this.findByNickname(nickname);
    if (!other) throw new AccountError('not_found');
    if (other === key) throw new AccountError('self');
    if (me.friends.includes(other)) throw new AccountError('already_friends');
    me.friends.push(other);
    const o = this.data.users[other]!;
    if (!o.friends.includes(key)) o.friends.push(key);
    this.save();
    return other;
  }

  /** 친구 삭제(양쪽에서). 상대 계정 키를 돌려준다 */
  /** 전적(없으면 빈 전적) */
  recordOf(key: string): PlayerRecord {
    return this.data.users[key]?.record ?? emptyRecord();
  }

  /** 프로필 사진 버전(0 = 없음) */
  avatarVersion(key: string): number {
    return this.data.users[key]?.av ?? 0;
  }

  private avatarFile(key: string): string | null {
    return this.avatarDir ? join(this.avatarDir, `${sha256(key).slice(0, 32)}.txt`) : null;
  }

  /** 프로필 사진(data URL), 없으면 null */
  avatar(key: string): string | null {
    if (!this.avatarVersion(key)) return null;
    const cached = this.avatars.get(key);
    if (cached) return cached;
    const f = this.avatarFile(key);
    if (!f || !existsSync(f)) return null;
    try {
      const d = readFileSync(f, 'utf8');
      this.avatars.set(key, d);
      return d;
    } catch {
      return null;
    }
  }

  /** 프로필 사진을 바꾼다(null이면 지운다). 새 버전을 돌려준다. 모양 검사는 부르는 쪽(app)이 한다 */
  setAvatar(key: string, data: string | null): number {
    const u = this.data.users[key];
    if (!u) return 0;
    const f = this.avatarFile(key);
    if (data) {
      if (f) {
        const tmp = `${f}.tmp`;
        writeFileSync(tmp, data);
        renameSync(tmp, f);
      }
      this.avatars.set(key, data);
      u.av = Math.max((u.av ?? 0) + 1, this.now());
    } else {
      if (f) rmSync(f, { force: true });
      this.avatars.delete(key);
      u.av = 0;
    }
    this.save();
    return u.av;
  }

  /** 온라인 경기 한 판을 기록한다. 랭크전이면 delta만큼 점수를 바꾸고 그 결과를 돌려준다 */
  addMatch(key: string, m: MatchRecord, delta: number | null = null): RankChange | null {
    const u = this.data.users[key];
    if (!u) return null;
    const before = this.rankOf(key);
    const rank = delta === null ? undefined : { before, after: applyRank(before, delta) };
    u.record = addRecord(u.record ?? emptyRecord(), rank ? { ...m, rank } : m);
    this.save();
    return rank ?? null;
  }

  /** 랭크 점수(기록이 없으면 0) */
  rankOf(key: string): number {
    return this.data.users[key]?.record?.rank ?? 0;
  }

  removeFriend(key: string, nickname: unknown): string {
    const me = this.data.users[key];
    if (!me) throw new AccountError('unauthorized');
    const other = this.findByNickname(nickname);
    if (!other || !me.friends.includes(other)) throw new AccountError('not_found');
    me.friends = me.friends.filter((f) => f !== other);
    const o = this.data.users[other];
    if (o) o.friends = o.friends.filter((f) => f !== key);
    this.save();
    return other;
  }
}

/** 로그인 실패·가입 횟수 제한(IP별, 10분 창) */
export class RateLimiter {
  private readonly failures = new Map<string, number[]>();
  private readonly signups = new Map<string, number[]>();

  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 10 * 60 * 1000,
    private readonly maxSignups = 10,
    private readonly now: () => number = Date.now,
  ) {}

  private recent(map: Map<string, number[]>, ip: string): number[] {
    const t = this.now();
    const list = (map.get(ip) ?? []).filter((x) => t - x < this.windowMs);
    if (list.length) map.set(ip, list);
    else map.delete(ip);
    return list;
  }

  loginBlocked(ip: string): boolean {
    return this.recent(this.failures, ip).length >= this.maxFailures;
  }

  loginFailed(ip: string): void {
    this.failures.set(ip, [...this.recent(this.failures, ip), this.now()]);
  }

  loginOk(ip: string): void {
    this.failures.delete(ip);
  }

  signupBlocked(ip: string): boolean {
    return this.recent(this.signups, ip).length >= this.maxSignups;
  }

  signedUp(ip: string): void {
    this.signups.set(ip, [...this.recent(this.signups, ip), this.now()]);
  }

  sweep(): void {
    for (const ip of [...this.failures.keys()]) this.recent(this.failures, ip);
    for (const ip of [...this.signups.keys()]) this.recent(this.signups, ip);
  }
}
