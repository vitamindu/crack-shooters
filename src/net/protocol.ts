/**
 * 클라이언트 ↔ 서버 메시지(WebSocket, JSON). docs/00-spec.md §J-2, §J-3.
 * 계정·친구·로비와 경기 입력·스냅샷을 한 연결로 주고받는다. 서버와 클라이언트가 같이 쓴다(DOM 없음).
 */
import type { Corpse, Duel, Field, Scan, Wave } from '../game/ults';
import type { Snare, Trap } from '../game/trap';
import type { AgentId } from '../data/agents';
import type { BombState, KillEntry, MatchEvent, MatchMode, Phase, RoundReason } from '../game/match';
import type { PlayerState } from '../game/player';
import type { Projectile, Smoke } from '../game/throwables';
import type { Loadout } from '../game/weapons';
import type { Side, Vec3 } from '../game/map';
import type { Score, Team } from '../game/score';
import type { DeathCause } from '../game/player';
import { THROWABLE_ORDER, type ThrowableId } from '../data/throwables';
import { WEAPONS, type WeaponId, type WeaponSlot } from '../data/weapons';
import type { MatchInput } from '../game/match';
import type { FighterStats } from '../game/stats';
import { SHOP_ITEMS, type ShopItem } from '../data/economy';

export const PROTOCOL_VERSION = 23;

/**
 * 프로필 사진(§J-7): 가운데를 정사각형으로 잘라 size px JPEG data URL로 보낸다.
 * maxChars는 웹소켓 한 메시지(16KB) 안에 들어가게 정한 상한
 */
export const AVATAR = { size: 128, maxChars: 12_000, prefix: 'data:image/jpeg;base64,' } as const;

/** 올바른 모양의 프로필 사진 data URL인가(내용 검사는 서버가 한 번 더) */
export function isAvatarData(s: unknown): s is string {
  return typeof s === 'string' && s.length <= AVATAR.maxChars && s.startsWith(AVATAR.prefix)
    && /^[A-Za-z0-9+/]+={0,2}$/.test(s.slice(AVATAR.prefix.length));
}

// ── 계정 규칙(§J-2) ─────────────────────────────────────
/** 아이디: 3~12자, 영문·숫자·한글·밑줄 */
export const USERNAME_PATTERN = /^[A-Za-z0-9_가-힣]{3,12}$/u;
/** 닉네임: 2~10자, 영문·숫자·한글·밑줄 */
export const NICKNAME_PATTERN = /^[A-Za-z0-9_가-힣]{2,10}$/u;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 64;

export const isValidUsername = (u: unknown): u is string => typeof u === 'string' && USERNAME_PATTERN.test(u);
export const isValidNickname = (n: unknown): n is string => typeof n === 'string' && NICKNAME_PATTERN.test(n);
export const isValidPassword = (p: unknown): p is string =>
  typeof p === 'string' && p.length >= PASSWORD_MIN && p.length <= PASSWORD_MAX;

export type ErrorCode =
  | 'bad_request' | 'unauthorized' | 'rate_limited' | 'bad_credentials' | 'invalid_username' | 'weak_password'
  | 'invalid_nickname' | 'username_taken' | 'nickname_taken' | 'not_found' | 'self' | 'already_friends'
  | 'not_friends' | 'offline' | 'lobby_full' | 'not_host' | 'in_match' | 'teams_uneven' | 'expired' | 'version'
  | 'in_queue' | 'party_too_big';

/** 화면에 보이는 오류 문구 */
export const ERROR_TEXT: Record<ErrorCode, string> = {
  bad_request: '잘못된 요청',
  unauthorized: '다시 로그인해 주세요',
  rate_limited: '잠시 뒤에 다시 시도해 주세요',
  bad_credentials: '아이디 또는 비밀번호가 틀렸습니다',
  invalid_username: '아이디는 3~12자(영문·숫자·한글·_)',
  weak_password: `비밀번호는 ${PASSWORD_MIN}자 이상`,
  invalid_nickname: '닉네임은 2~10자(영문·숫자·한글·_)',
  username_taken: '이미 있는 아이디입니다',
  nickname_taken: '이미 있는 닉네임입니다',
  not_found: '찾을 수 없습니다',
  self: '자기 자신입니다',
  already_friends: '이미 친구입니다',
  not_friends: '친구에게만 할 수 있습니다',
  offline: '접속하지 않은 친구입니다',
  lobby_full: '로비가 가득 찼습니다(10명)',
  not_host: '방장만 할 수 있습니다',
  in_match: '경기 중에는 할 수 없습니다',
  teams_uneven: '양 팀 인원이 같아야 시작할 수 있습니다',
  expired: '초대가 사라졌습니다',
  version: '게임을 새로고침해 주세요(버전이 다름)',
  in_queue: '매칭 중입니다. 먼저 매칭을 취소해 주세요',
  party_too_big: '일행이 고른 인원보다 많습니다',
};

// ── 로비 ─────────────────────────────────────────────
export const LOBBY_MAX = 10;
export const INVITE_TTL_MS = 120_000;
export type LobbyTeam = 'A' | 'B';
export type Presence = 'offline' | 'online' | 'lobby' | 'match';

export const PRESENCE_TEXT: Record<Presence, string> = { offline: '오프라인', online: '온라인', lobby: '로비', match: '경기 중' };

export interface FriendInfo {
  nickname: string;
  status: Presence;
  /** 이 친구가 보냈는데 아직 안 읽은 개인 채팅 수(§J-6) */
  unread: number;
  /** 프로필 사진 버전(0 = 없음, §J-7). 바뀌면 다시 받는다 */
  av: number;
  /** 랭크 점수(O-11) */
  rank: number;
}

export interface LobbyMember {
  nickname: string;
  team: LobbyTeam;
  /** 프로필 사진 버전(0 = 없음) */
  av: number;
  rank: number;
}

/** 자동 매칭 대기(O-14) */
export interface QueueInfo {
  /** 한 팀 인원(1~5) */
  size: number;
  /** 기다린 시간(초) */
  waited: number;
  /** 이 인원으로 기다리는 사람 수(나와 일행 포함) */
  waiting: number;
}

export interface LobbyInfo {
  id: number;
  host: string;
  mode: MatchMode;
  /** 경기 맵 id(§G-1-2 G2-5) */
  map: string;
  members: LobbyMember[];
  inMatch: boolean;
  /** 랭크전으로 시작하나(방장이 고른다, O-14) */
  ranked: boolean;
  queue: QueueInfo | null;
}

export interface AccountState {
  username: string;
  nickname: string;
  /** 내 프로필 사진 버전(0 = 없음) */
  av: number;
  /** 내 랭크 점수(O-11) */
  rank: number;
  friends: FriendInfo[];
  /** 받은 초대(보낸 사람 닉네임, 남은 초) */
  invites: { from: string; left: number }[];
  lobby: LobbyInfo;
}

// ── 경기 입력 ─────────────────────────────────────────
const SLOT_CODE: readonly WeaponSlot[] = ['primary', 'secondary', 'melee', 'ult'];
const WEAPON_CODE = Object.keys(WEAPONS) as WeaponId[];

/** 무기 선택 창으로 고른 무기(구매 단계·데스매치, D2-11)까지 담은 경기 입력 */
export interface NetInput extends MatchInput {
  pick: WeaponId | null;
}

/**
 * 한 틱 입력을 짧은 배열로: [seq, moveX, moveY, yaw, pitch, 단추 비트, 칸, 투척물, 무기, 상점]
 * 비트: 1 점프, 2 앉기, 4 발사, 8 장전, 16 조준, 32 투척 누름, 64 설치·해체, 128 다음 무기,
 *       256 총 버리기, 512 폭탄 버리기, 1024 줍기, 2048 능력, 4096 앵커 회수, 8192 궁극기
 * 상점: 0 없음, n>0 SHOP_ITEMS[n-1] 사기, n<0 SHOP_ITEMS[-n-1] 되팔기
 * 본 시각: 그 입력 때 화면에 그린 서버 시각(초, 랙 보상 §J-4). 모르면 -1
 */
export type WireInput = [number, number, number, number, number, number, number, number, number, number, number];

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function encodeInput(seq: number, i: NetInput): WireInput {
  const bits = (i.jump ? 1 : 0) | (i.crouch ? 2 : 0) | (i.fire ? 4 : 0) | (i.reload ? 8 : 0) | (i.scope ? 16 : 0)
    | (i.throwHeld ? 32 : 0) | (i.bombHeld ? 64 : 0) | (i.switchWeapon ? 128 : 0)
    | (i.drop ? 256 : 0) | (i.dropBomb ? 512 : 0) | (i.pickup ? 1024 : 0) | (i.skill ? 2048 : 0) | (i.recall ? 4096 : 0) | (i.ult ? 8192 : 0);
  const shop = i.buy ? SHOP_ITEMS.indexOf(i.buy) + 1 : i.sell ? -(SHOP_ITEMS.indexOf(i.sell) + 1) : 0;
  return [
    seq, r3(i.moveX), r3(i.moveY), r3(i.yaw), r3(i.pitch), bits,
    i.selectSlot ? SLOT_CODE.indexOf(i.selectSlot) : -1,
    i.selectThrow ? THROWABLE_ORDER.indexOf(i.selectThrow) : -1,
    i.pick ? WEAPON_CODE.indexOf(i.pick) : -1,
    shop,
    i.viewTime !== undefined && i.viewTime >= 0 ? r3(i.viewTime) : -1,
  ];
}

/** 무기 선택 창에 있는 총만(궁극기 무기는 고를 수 없다) */
function pickable(id: WeaponId | undefined): WeaponId | null {
  return id && WEAPONS[id].slot !== 'ult' ? id : null;
}

const clamp = (v: unknown, lo: number, hi: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
  return Math.max(lo, Math.min(hi, n));
};

/** 서버가 받은 입력을 검사해서 푼다(이상한 값은 잘라낸다). 형식이 틀리면 null */
export function decodeInput(w: unknown): { seq: number; input: NetInput } | null {
  if (!Array.isArray(w) || w.length !== 11 || !w.every((x) => typeof x === 'number' && Number.isFinite(x))) return null;
  const [seq, mx, my, yaw, pitch, bits, slot, thr, pick, shopCode, view] = w as number[];
  const shop = Math.trunc(shopCode!);
  const item = (shop !== 0 ? SHOP_ITEMS[Math.abs(shop) - 1] : undefined) ?? null;
  if (!Number.isInteger(seq) || seq! < 0) return null;
  const b = Math.trunc(bits!);
  // 대각선도 길이 1을 넘지 않게
  let moveX = clamp(mx, -1, 1);
  let moveY = clamp(my, -1, 1);
  const len = Math.hypot(moveX, moveY);
  if (len > 1) {
    moveX /= len;
    moveY /= len;
  }
  return {
    seq: seq!,
    input: {
      moveX, moveY,
      yaw: clamp(yaw, -1e4, 1e4),
      pitch: clamp(pitch, -1.6, 1.6),
      jump: (b & 1) !== 0, crouch: (b & 2) !== 0, fire: (b & 4) !== 0, reload: (b & 8) !== 0, scope: (b & 16) !== 0,
      throwHeld: (b & 32) !== 0, bombHeld: (b & 64) !== 0, switchWeapon: (b & 128) !== 0,
      selectSlot: SLOT_CODE[Math.trunc(slot!)] ?? null,
      selectThrow: (THROWABLE_ORDER[Math.trunc(thr!)] as ThrowableId | undefined) ?? null,
      pick: pickable(WEAPON_CODE[Math.trunc(pick!)]),
      drop: (b & 256) !== 0, dropBomb: (b & 512) !== 0, pickup: (b & 1024) !== 0, skill: (b & 2048) !== 0, recall: (b & 4096) !== 0, ult: (b & 8192) !== 0,
      buy: shop > 0 ? item : null,
      sell: shop < 0 ? item : null,
      viewTime: view! >= 0 ? view : undefined,
    },
  };
}

// ── 경기 시작·스냅샷 ───────────────────────────────────
export interface RosterEntry {
  id: number;
  name: string;
  team: Team;
  /** 랭크 점수(로딩 화면 F2-13). 예전 서버는 보내지 않는다 */
  rank?: number;
  /** 고른 요원(§P). 상대 팀 것은 경기가 시작될 때 처음 알려 준다 */
  agent: AgentId;
}

/** 요원 선택 창(§P P-4). 우리 팀만 보낸다. 누가 고를 때마다 다시 온다 */
export interface AgentSelectInfo {
  mode: MatchMode;
  map: string;
  /** 한 팀 인원 */
  size: number;
  ranked: boolean;
  matched: boolean;
  /** 남은 시간(초) */
  left: number;
  you: number;
  team: { id: number; name: string; agent: AgentId; locked: boolean }[];
}

/** 연결이 끊긴 사람의 자리를 남겨 두는 시간(초, §J-1) */
export const REJOIN_SEC = 60;

/** 재접속을 기다리는 사람 */
export interface AwayInfo {
  name: string;
  left: number;
}

export interface MatchStartInfo {
  mode: MatchMode;
  map: string;
  /** 서버 기준 'us' 팀의 시작 진영 */
  startSide: Side;
  seed: number;
  /** 나의 서버 id */
  you: number;
  roster: RosterEntry[];
  /** 랭크전인가(O-14) */
  ranked: boolean;
  /** 자동 매칭으로 잡힌 경기인가(끝나면 랭크전 화면으로) */
  matched: boolean;
  /** 하던 경기로 돌아왔다(연결이 끊겼다가 다시 이어짐) */
  resume?: true;
}

/** 다른 선수(보이는 것만, §J-3 visibility) */
export interface SnapFighter {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  crouched: boolean;
  alive: boolean;
  grounded: boolean;
  weapon: WeaponId;
  /** 걷기·달리기 동작용 */
  gait: PlayerState['gait'];
  /** 세워 둔 앵커 자리(§P P-8) */
  anchor?: Vec3;
  /** 보호막을 두르고 있다(§P P-9) */
  shield?: true;
  /** 쳐 둔 트랩(§P P-11). 상대 것은 가까이 있을 때만 온다 */
  traps?: Trap[];
  /** 트랩에 묶여 있다 */
  snare?: Snare;
  /** 궁극기(§P-1): 생명의 표식 자리 / 되살아나는 중(초) / 파동 준비 / 결투장 번호 */
  mark?: Vec3;
  rebirth?: number;
  rift?: true;
  duel?: number;
}

export interface SnapGame {
  phase: Phase;
  phaseLeft: number;
  liveTime: number;
  round: number;
  side: Side;
  score: Score;
  roundResult: { winner: Team; reason: RoundReason } | null;
  winner: Team | 'draw' | null;
  bomb: BombState;
  /** 내 돈과 되팔 수 있는 것(§E-2) */
  money: number;
  sellable: ShopItem[];
  /** 살아 있는 선수 id(보이지 않는 상대도: 생존 인원 표시용) */
  alive: number[];
  /** 나간 선수 id(탈주) */
  gone: number[];
}

/** 나만 아는 내 상태(서버가 정한 값으로 예측을 맞춘다) */
export interface SnapMe {
  /** 궁극기 충전(%) */
  ult: number;
  p: PlayerState;
  l: Loadout;
  flashLeft: number;
  flashTotal: number;
  respawnLeft: number;
  killedBy: { by: number | null; weapon: WeaponId | DeathCause; head: boolean; pen?: boolean } | null;
}

export interface SnapDrop {
  id: number;
  weapon: WeaponId;
  pos: Vec3;
  owner: number | null;
  lockLeft: number;
}

export interface SnapHeal {
  id: number;
  pos: Vec3;
}

/** 화염병 불길(§P P-10) */
export interface SnapFire {
  id: number;
  pos: Vec3;
  left: number;
  owner: number;
}

export interface Snapshot {
  /** 서버 시간(초) */
  time: number;
  /** 서버가 마지막으로 처리한 내 입력 번호 */
  ack: number;
  game: SnapGame;
  me: SnapMe;
  fighters: SnapFighter[];
  projectiles: Projectile[];
  smokes: Smoke[];
  /** 바닥에 떨어진 무기(모두에게, §E-2-1) */
  drops: SnapDrop[];
  /** 데스매치 힐팩(모두에게) */
  heals: SnapHeal[];
  fires: SnapFire[];
  /** 궁극기(§P-1): 파동·결투·장판·업로드, 그리고 상대 시체 표식(MUSEONG에게만) */
  waves: Wave[];
  duels: Duel[];
  fields: Field[];
  scans: Scan[];
  corpses: Corpse[];
  /** 지난 스냅샷 뒤에 생긴 일(나에게 해당하는 것만) */
  events: MatchEvent[];
}

export type ClientMsg =
  | { t: 'hello'; v: number; token?: string }
  | { t: 'signup'; rid: number; username: string; password: string; nickname: string }
  | { t: 'login'; rid: number; username: string; password: string }
  | { t: 'logout' }
  | { t: 'friendAdd'; rid: number; nickname: string }
  | { t: 'friendRemove'; rid: number; nickname: string }
  | { t: 'invite'; rid: number; nickname: string }
  | { t: 'inviteAnswer'; rid: number; from: string; accept: boolean }
  | { t: 'lobbyLeave'; rid: number }
  | { t: 'lobbyTeam'; rid: number; nickname: string; team: LobbyTeam }
  | { t: 'lobbyShuffle'; rid: number }
  | { t: 'lobbyMode'; rid: number; mode: MatchMode }
  | { t: 'lobbyMap'; rid: number; map: string }
  /** 로비 경기를 랭크전으로(방장) */
  | { t: 'lobbyRanked'; rid: number; on: boolean }
  /** 자동 매칭 줄 서기(방장이 일행을 데리고)·그만두기(누구나) */
  | { t: 'queueJoin'; rid: number; size: number }
  | { t: 'queueLeave'; rid: number }
  /** 전적 보기: 닉네임이 없으면 나, 있으면 친구(§J-5 J5-6) */
  | { t: 'profile'; rid: number; nickname?: string }
  | { t: 'lobbyStart'; rid: number }
  /** 내 프로필 사진 올리기(data null이면 지우기, §J-7) */
  | { t: 'avatarSet'; rid: number; data: string | null }
  /** 닉네임의 프로필 사진 받기(로그인한 사람 누구나) */
  | { t: 'avatarGet'; rid: number; nickname: string }
  /** 채팅 보내기(§J-6). dm이면 to에 친구 닉네임 */
  | { t: 'chat'; rid: number; ch: ChatChannel; to?: string; text: string }
  /** 친구와 나눈 개인 채팅 기록(최근 CHAT_HISTORY개). 받는 순간 읽은 것으로 친다 */
  | { t: 'dmHistory'; rid: number; nickname: string }
  /** 열어 둔 대화에 새 메시지가 왔을 때: 읽음 */
  | { t: 'dmRead'; rid: number; nickname: string }
  | { t: 'in'; i: WireInput[] }
  | { t: 'leaveMatch' }
  /** 요원 고르기(§P). lock이면 확정(더 못 바꾼다) */
  | { t: 'agentPick'; agent: string; lock: boolean }
  /** 핑 재기(v0.10.6): 서버가 c를 그대로 돌려준다 */
  | { t: 'ping'; c: number };

/** 응답(res)을 기다리는 요청(rid는 보내는 쪽이 붙인다) */
type WithoutRid<T> = T extends { rid: number } ? Omit<T, 'rid'> : never;
export type ClientRequest = WithoutRid<ClientMsg>;

/** 온라인 경기 한 판의 결과(§J-5 J5-4) */
export interface MatchRecord {
  /** 끝난 시각(ms) */
  at: number;
  mode: MatchMode;
  map: string;
  result: 'win' | 'loss' | 'draw';
  kills: number;
  deaths: number;
  assists: number;
  headKills: number;
  mvp: boolean;
  /** 경기 상세(1.0.0부터, O-10). 예전 기록에는 없다 */
  detail?: MatchDetail;
  /** 랭크전이면 점수 변화 */
  rank?: RankChange;
}

export interface RankChange {
  before: number;
  after: number;
}

/** 전적 상세: 양 팀 점수판과 내 무기별 기록. 팀 'us'가 이 기록의 주인 쪽 */
export interface MatchDetail {
  score: { us: number; them: number };
  /** 경기 시간(초) */
  time: number;
  /** 점수판에서 내 id */
  me: number;
  /** MVP의 id(중간에 나간 기록이면 null) */
  mvp: number | null;
  players: FighterStats[];
  /** 내가 킬이나 피해를 낸 무기(피해 많은 순) */
  weapons: { id: string; kills: number; damage: number }[];
}

/** 계정 전적(§J-5 J5-4) */
export interface PlayerRecord {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  kills: number;
  deaths: number;
  assists: number;
  headKills: number;
  mvps: number;
  /** 랭크 점수(O-11). 없으면 0 */
  rank?: number;
  /** 최근 경기(새것이 앞, 최대 RECENT_MAX) */
  recent: MatchRecord[];
}

export const RECENT_MAX = 10;

export function emptyRecord(): PlayerRecord {
  return { matches: 0, wins: 0, losses: 0, draws: 0, kills: 0, deaths: 0, assists: 0, headKills: 0, mvps: 0, recent: [] };
}

/** 전적에 한 판을 더한다(새 객체) */
export function addRecord(r: PlayerRecord, m: MatchRecord): PlayerRecord {
  return {
    matches: r.matches + 1,
    wins: r.wins + (m.result === 'win' ? 1 : 0),
    losses: r.losses + (m.result === 'loss' ? 1 : 0),
    draws: r.draws + (m.result === 'draw' ? 1 : 0),
    kills: r.kills + m.kills,
    deaths: r.deaths + m.deaths,
    assists: r.assists + m.assists,
    headKills: r.headKills + m.headKills,
    mvps: r.mvps + (m.mvp ? 1 : 0),
    rank: m.rank ? m.rank.after : r.rank ?? 0,
    recent: [m, ...r.recent].slice(0, RECENT_MAX),
  };
}

export interface ProfileInfo {
  nickname: string;
  record: PlayerRecord;
  /** 프로필 사진 버전(0 = 없음) */
  av: number;
}

/** avatarGet 응답: 버전과 사진(없으면 null) */
export interface AvatarInfo {
  nickname: string;
  av: number;
  data: string | null;
}

// ── 채팅(§J-6) ─────────────────────────────────────────
/** dm: 친구 개인 · lobby: 로비 전체(양 팀) · team: 경기 중 우리 팀 · all: 경기 중 전체 */
export type ChatChannel = 'dm' | 'lobby' | 'team' | 'all';
export const CHAT_CHANNELS: readonly ChatChannel[] = ['dm', 'lobby', 'team', 'all'];
/** 한 줄 최대 글자 수 */
export const CHAT_MAX = 100;
/** 친구 한 명과의 대화를 서버가 기억하는 개수(메모리, 서버를 다시 켜면 사라진다) */
export const CHAT_HISTORY = 50;
/** 도배 막기: windowMs 안에 count줄까지 */
export const CHAT_RATE = { count: 5, windowMs: 5000 } as const;

export interface ChatMsg {
  ch: ChatChannel;
  /** 보낸 사람 닉네임 */
  from: string;
  /** dm: 받는 사람 닉네임 */
  to?: string;
  text: string;
  /** 서버 시각(ms) */
  at: number;
  /** 경기 채팅: 받는 사람 기준 같은 팀인가 */
  ally?: boolean;
  /** 경기 채팅: 보낼 때 죽어 있었는가 */
  dead?: boolean;
}

/** 채팅 글 다듬기: 제어 문자 빼고, 공백 하나로, 앞뒤 공백 없애기. 비었거나 CHAT_MAX보다 길면 null */
export function cleanChat(text: unknown): string | null {
  if (typeof text !== 'string' || text.length > CHAT_MAX * 4) return null;
  // eslint-disable-next-line no-control-regex
  const t = text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/gu, ' ').replace(/\s+/gu, ' ').trim();
  if (!t || [...t].length > CHAT_MAX) return null;
  return t;
}

export const isChatChannel = (c: unknown): c is ChatChannel => typeof c === 'string' && (CHAT_CHANNELS as readonly string[]).includes(c);

export type ServerMsg =
  | { t: 'welcome'; v: number }
  | { t: 'session'; token: string | null }
  | { t: 'res'; rid: number; ok: boolean; err?: ErrorCode; token?: string; profile?: ProfileInfo; chat?: ChatMsg[]; avatar?: AvatarInfo }
  /** 채팅 한 줄(§J-6). 보낸 사람에게도 돌아온다 */
  | { t: 'chat'; m: ChatMsg }
  | { t: 'state'; s: AccountState | null }
  /** 요원 선택 창 열기·새로 고침 */
  | { t: 'select'; m: AgentSelectInfo }
  | { t: 'start'; m: MatchStartInfo }
  | { t: 'snap'; s: Snapshot }
  /** 경기 점수판(바뀔 때만, §J-5). id와 팀은 서버 기준 */
  | { t: 'stats'; s: FighterStats[] }
  /** 랭크전이 끝나(또는 나가서) 바뀐 내 점수 */
  | { t: 'rank'; r: RankChange }
  /** 경기 방이 닫혔다. dodge: 요원을 고르는 중에 누가 나가 경기가 취소됐다 */
  | { t: 'end'; why?: 'dodge' }
  /** 재접속을 기다리는 사람들(바뀔 때마다) */
  | { t: 'away'; list: AwayInfo[] }
  | { t: 'pong'; c: number };

export type { KillEntry };
