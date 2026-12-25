/**
 * 게임 서버: HTTP(GET /health) + WebSocket 한 포트. 계정·친구·로비·경기 방을 한 연결로 처리한다(§J-2, §J-3).
 */
import { createServer, type IncomingMessage } from 'node:http';
import { randomInt } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import { AGENT_PICK_TIME, isAgentId } from '../../src/data/agents';
import type { MatchMode } from '../../src/game/match';
import { MATCH_MAPS, isMatchMapId, mapAllowsMode, matchMapById, type MatchMapId } from '../../src/data/maps/index';
import {
  AVATAR, LOBBY_MAX, PROTOCOL_VERSION, cleanChat, isAvatarData, isChatChannel, type AccountState, type ChatMsg, type ClientMsg, type ErrorCode, type LobbyTeam, type Presence, type ProfileInfo, type AvatarInfo, type ServerMsg,
} from '../../src/net/protocol';
import { AccountError, AccountStore, RateLimiter } from './accounts';
import { ChatStore } from './chat';
import { LobbyError, LobbyStore, type Lobby } from './lobby';
import { MatchQueue } from './queue';
import { MatchRoom, NET } from './room';


/** 프로필 사진을 다시 바꿀 수 있기까지(ms) */
const AVATAR_COOLDOWN_MS = 3000;

/** data URL의 내용이 정말 JPEG인가(첫 바이트 FF D8 FF) */
function isJpeg(data: string): boolean {
  const b = Buffer.from(data.slice(AVATAR.prefix.length, AVATAR.prefix.length + 8), 'base64');
  return b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

export interface ServerOptions {
  port: number;
  host?: string;
  /** 허용할 페이지 주소. localhost·127.0.0.1은 언제나 허용 */
  allowedOrigins?: readonly string[];
  /** null이면 계정을 파일에 저장하지 않는다(테스트) */
  dataDir: string | null;
  log?: (m: string) => void;
}

export interface RunningServer {
  port: number;
  accounts: AccountStore;
  lobbies: LobbyStore;
  chat: ChatStore;
  close(): Promise<void>;
}

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
/** 연결 하나가 1초에 보낼 수 있는 메시지 수(입력은 60개 정도) */
const MSG_PER_SEC = 240;
/** 생존 확인 간격(ms) */
const HEARTBEAT_MS = 5000;

interface Conn {
  ws: WebSocket;
  ip: string;
  key: string | null;
  token: string | null;
  hello: boolean;
  msgs: number;
  msgWindow: number;
  /** 답이 없는 생존 확인 횟수 */
  quiet: number;
}

function clientIp(req: IncomingMessage): string {
  const fly = req.headers['fly-client-ip'];
  if (typeof fly === 'string' && fly) return fly;
  return req.socket.remoteAddress ?? 'unknown';
}

function codeOf(err: unknown): ErrorCode {
  if (err instanceof AccountError || err instanceof LobbyError) return err.code;
  return 'bad_request';
}

export async function startServer(opts: ServerOptions): Promise<RunningServer> {
  const log = opts.log ?? ((m: string) => console.log(m));
  const accounts = new AccountStore(opts.dataDir, Date.now, log);
  const limiter = new RateLimiter();
  const lobbies = new LobbyStore();
  const chat = new ChatStore();
  const conns = new Set<Conn>();
  const connOf = new Map<string, Conn>();
  const rooms = new Set<MatchRoom>();
  /** 계정 키 → 지금 들어가 있는(또는 마지막) 경기 방 */
  const playing = new Map<string, MatchRoom>();
  const queue = new MatchQueue();
  const allowed = opts.allowedOrigins ?? [];

  const send = (c: Conn | undefined, msg: ServerMsg): void => {
    if (c && c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(msg));
  };
  const sendKey = (key: string, msg: ServerMsg): void => send(connOf.get(key), msg);

  const roomOf = (key: string): MatchRoom | null => {
    const r = playing.get(key);
    return r && !r.closed && r.has(key) ? r : null;
  };

  /** 프로필 사진을 마지막으로 바꾼 시각(계정 키 → ms) */
  const avatarAt = new Map<string, number>();

  const presence = (key: string): Presence => {
    if (!connOf.has(key)) return 'offline';
    if (roomOf(key)) return 'match';
    const l = lobbies.get(key);
    return l && l.members.length > 1 ? 'lobby' : 'online';
  };

  const stateFor = (key: string): AccountState => {
    const lobby = lobbies.ensure(key);
    const now = Date.now();
    const q = queue.get(lobby.id);
    return {
      username: accounts.username(key) ?? '',
      nickname: accounts.nickname(key) ?? '',
      av: accounts.avatarVersion(key),
      rank: accounts.rankOf(key),
      friends: accounts.friends(key)
        .map((f) => ({ nickname: accounts.nickname(f) ?? '?', status: presence(f), unread: chat.unread(key, f), av: accounts.avatarVersion(f), rank: accounts.rankOf(f) }))
        .sort((a, b) => Number(b.status !== 'offline') - Number(a.status !== 'offline') || a.nickname.localeCompare(b.nickname)),
      invites: lobbies.invitesFor(key).map((i) => ({
        from: accounts.nickname(i.from) ?? '?',
        left: Math.max(0, Math.ceil((120_000 - (now - i.at)) / 1000)),
      })),
      lobby: {
        id: lobby.id,
        host: accounts.nickname(lobby.host) ?? '?',
        mode: lobby.mode,
        map: lobby.map,
        members: lobby.members.map((m) => ({ nickname: accounts.nickname(m.key) ?? '?', team: m.team, av: accounts.avatarVersion(m.key), rank: accounts.rankOf(m.key) })),
        inMatch: lobby.inMatch,
        ranked: lobby.ranked,
        queue: q ? { size: q.size, waited: Math.floor((now - q.since) / 1000), waiting: queue.waiting(q.size) } : null,
      },
    };
  };

  /** key와 같은 로비 사람, 친구에게 새 상태를 보낸다 */
  const touch = (...keys: string[]): void => {
    const targets = new Set<string>();
    for (const k of keys) {
      targets.add(k);
      for (const m of lobbies.get(k)?.members ?? []) targets.add(m.key);
      for (const f of accounts.friends(k)) targets.add(f);
    }
    for (const t of targets) {
      const c = connOf.get(t);
      if (c) send(c, { t: 'state', s: stateFor(t) });
    }
  };
  const touchLobby = (l: Lobby | null): void => {
    if (l) touch(...l.members.map((m) => m.key));
  };

  /** 이 인원 줄에서 기다리는 사람들에게 새 상태(대기 인원)를 보낸다 */
  const touchQueue = (size: number): void => {
    for (const id of queue.lobbies(size)) for (const m of lobbies.byId(id)?.members ?? []) sendKey(m.key, { t: 'state', s: stateFor(m.key) });
  };

  /** 매칭 줄에서 뺀다(취소·일행이 바뀜). 서 있었으면 true */
  const dropQueue = (l: Lobby | null | undefined): boolean => {
    const e = l ? queue.get(l.id) : null;
    if (!l || !e) return false;
    queue.leave(l.id);
    touchLobby(l);
    touchQueue(e.size);
    return true;
  };

  /** 로비 사람 중 한 명이라도 경기 방에 있으면 '경기 중' */
  const syncInMatch = (l: Lobby | null | undefined): void => {
    if (l) lobbies.setInMatch(l.id, l.members.some((m) => roomOf(m.key) !== null));
  };

  const leaveRoom = (key: string): boolean => {
    const r = roomOf(key);
    if (!r) return false;
    r.leave(key);
    playing.delete(key);
    syncInMatch(lobbies.get(key));
    return true;
  };

  /** 경기에서 빠졌는데 접속도 없는 사람: 남겨 뒀던 로비 자리를 비운다 */
  const clearOffline = (key: string): void => {
    if (connOf.has(key)) return;
    const l = lobbies.disconnect(key);
    syncInMatch(l);
    touchLobby(l);
    touch(key);
  };

  const startRoom = (mode: MatchMode, map: MatchMapId, ranked: boolean, sides: { us: string[]; them: string[] }, matched = false): void => {
    const members = (['us', 'them'] as const).flatMap((team) => sides[team].map((key) => ({ key, name: accounts.nickname(key) ?? '?', team, rank: accounts.rankOf(key) })));
    const room = new MatchRoom(mode, members, randomInt(1, 2 ** 31), sendKey, matchMapById(map), (k, r, delta) => {
      const change = accounts.addMatch(k, r, delta);
      if (change) sendKey(k, { t: 'rank', r: change });
    }, ranked, matched);
    rooms.add(room);
    for (const m of members) playing.set(m.key, room);
    for (const m of members) syncInMatch(lobbies.get(m.key));
    room.select(AGENT_PICK_TIME);
    touch(...members.map((m) => m.key));
    log(`[room] started ${ranked ? 'ranked ' : ''}${mode} ${map} ${sides.us.length}v${sides.them.length}`);
  };

  /** 줄에서 맞는 사람들이 모였으면 무작위 모드·맵으로 랭크전을 연다 */
  const tryMatch = (size: number): void => {
    for (let found = queue.take(size); found; found = queue.take(size)) {
      const mode: MatchMode = randomInt(2) === 0 ? 'bomb' : 'tdm';
      const maps = MATCH_MAPS.map((m) => m.id as MatchMapId).filter((id) => mapAllowsMode(id, mode));
      startRoom(mode, maps[randomInt(maps.length)]!, true, { us: found.a.flatMap((e) => e.keys), them: found.b.flatMap((e) => e.keys) }, true);
    }
  };

  const bind = (c: Conn, key: string, token: string): void => {
    const old = connOf.get(key);
    if (old && old !== c) {
      // 다른 기기·탭에서 들어오면 예전 연결을 끊는다
      old.key = null;
      send(old, { t: 'session', token: null });
      old.ws.close(4001, 'replaced');
    }
    c.key = key;
    c.token = token;
    connOf.set(key, c);
    lobbies.ensure(key);
    send(c, { t: 'session', token });
    // 하던 경기가 남아 있으면 이어서(§J-1). 상태보다 먼저 보내야 화면이 '경기가 끝났다'로 알지 않는다
    roomOf(key)?.resume(key);
    touch(key);
  };

  /** 로그아웃하면 경기에서 빠지고(탈주) 로비에서 나간다. 연결만 끊겼으면(lost) 하던 경기와 로비 자리를 남겨 둔다(§J-1) */
  const unbind = (c: Conn, lost = false): void => {
    const key = c.key;
    if (!key) return;
    c.key = null;
    if (connOf.get(key) === c) connOf.delete(key);
    const room = lost ? roomOf(key) : null;
    if (room) {
      room.lose(key);
      touch(key);
      return;
    }
    leaveRoom(key);
    dropQueue(lobbies.get(key));
    const l = lobbies.disconnect(key);
    syncInMatch(l);
    touchLobby(l);
    touch(key);
  };

  const handle = async (c: Conn, msg: ClientMsg): Promise<void> => {
    if (msg.t === 'hello') {
      if (msg.v !== PROTOCOL_VERSION) {
        send(c, { t: 'res', rid: 0, ok: false, err: 'version' });
        c.ws.close(4002, 'version');
        return;
      }
      c.hello = true;
      send(c, { t: 'welcome', v: PROTOCOL_VERSION });
      const key = msg.token ? accounts.verify(msg.token) : null;
      if (key && msg.token) bind(c, key, msg.token);
      else send(c, { t: 'session', token: null });
      return;
    }
    if (!c.hello) return;
    if (msg.t === 'ping') {
      if (typeof msg.c === 'number') send(c, { t: 'pong', c: msg.c });
      return;
    }
    const rid = 'rid' in msg && typeof msg.rid === 'number' ? msg.rid : 0;
    const ok = (extra: { token?: string; profile?: ProfileInfo; avatar?: AvatarInfo } = {}) => send(c, { t: 'res', rid, ok: true, ...extra });
    const fail = (err: ErrorCode) => send(c, { t: 'res', rid, ok: false, err });

    try {
      switch (msg.t) {
        case 'signup': {
          if (limiter.signupBlocked(c.ip)) return fail('rate_limited');
          const s = await accounts.signup(msg.username, msg.password, msg.nickname);
          limiter.signedUp(c.ip);
          if (c.key) unbind(c);
          ok({ token: s.token });
          bind(c, s.key, s.token);
          return;
        }
        case 'login': {
          if (limiter.loginBlocked(c.ip)) return fail('rate_limited');
          try {
            const s = await accounts.login(msg.username, msg.password);
            limiter.loginOk(c.ip);
            if (c.key) unbind(c);
            ok({ token: s.token });
            bind(c, s.key, s.token);
          } catch (e) {
            limiter.loginFailed(c.ip);
            throw e;
          }
          return;
        }
        case 'logout': {
          if (c.token) accounts.logout(c.token);
          unbind(c);
          c.token = null;
          send(c, { t: 'session', token: null });
          return;
        }
        default:
          break;
      }

      const key = c.key;
      if (!key) return fail('unauthorized');
      switch (msg.t) {
        case 'friendAdd': {
          const other = accounts.addFriend(key, msg.nickname);
          ok();
          touch(key, other);
          return;
        }
        case 'friendRemove': {
          const other = accounts.removeFriend(key, msg.nickname);
          chat.forget(key, other);
          ok();
          touch(key, other);
          return;
        }
        case 'invite': {
          const to = accounts.findByNickname(msg.nickname);
          if (!to) return fail('not_found');
          lobbies.invite(key, to, accounts.areFriends(key, to), connOf.has(to));
          ok();
          touch(key, to);
          return;
        }
        case 'inviteAnswer': {
          const from = accounts.findByNickname(msg.from);
          if (!from) return fail('expired');
          if (!msg.accept) {
            lobbies.decline(key, from);
            ok();
            touch(key);
            return;
          }
          const old = lobbies.get(key);
          const oldMembers = old ? old.members.map((m) => m.key) : [];
          const joined = lobbies.accept(key, from);
          // 일행이 바뀌면 매칭을 다시 눌러야 한다
          if (old?.id !== joined.id) {
            dropQueue(old);
            dropQueue(joined);
          }
          ok();
          touch(key, ...oldMembers);
          return;
        }
        case 'lobbyLeave': {
          if (roomOf(key)) return fail('in_match');
          dropQueue(lobbies.get(key));
          const l = lobbies.leave(key);
          syncInMatch(l);
          lobbies.ensure(key);
          ok();
          touchLobby(l);
          touch(key);
          return;
        }
        case 'lobbyTeam': {
          const target = accounts.findByNickname(msg.nickname);
          if (!target || (msg.team !== 'A' && msg.team !== 'B')) return fail('bad_request');
          lobbies.setTeam(key, target, msg.team as LobbyTeam);
          ok();
          touch(key);
          return;
        }
        case 'lobbyShuffle':
          lobbies.shuffle(key);
          ok();
          touch(key);
          return;
        case 'lobbyMode': {
          if (msg.mode !== 'bomb' && msg.mode !== 'tdm') return fail('bad_request');
          lobbies.setMode(key, msg.mode as MatchMode);
          ok();
          touch(key);
          return;
        }
        case 'profile': {
          // 나 또는 친구의 전적(§J-5 J5-6)
          const target = msg.nickname === undefined ? key : accounts.findByNickname(msg.nickname);
          if (!target) return fail('not_found');
          if (target !== key && !accounts.areFriends(key, target)) return fail('not_friends');
          ok({ profile: { nickname: accounts.nickname(target) ?? '?', record: accounts.recordOf(target), av: accounts.avatarVersion(target) } });
          return;
        }
        case 'avatarSet': {
          // 프로필 사진(§J-7): JPEG data URL만, 크기 제한, 너무 자주 바꾸지 못하게
          if (msg.data !== null && !(isAvatarData(msg.data) && isJpeg(msg.data))) return fail('bad_request');
          const nowMs = Date.now();
          if (nowMs - (avatarAt.get(key) ?? 0) < AVATAR_COOLDOWN_MS) return fail('rate_limited');
          avatarAt.set(key, nowMs);
          accounts.setAvatar(key, msg.data);
          ok();
          // 친구·로비 사람에게 새 버전을 알린다
          touch(key, ...accounts.friends(key));
          return;
        }
        case 'avatarGet': {
          const target = typeof msg.nickname === 'string' ? accounts.findByNickname(msg.nickname) : null;
          if (!target) return fail('not_found');
          ok({ avatar: { nickname: accounts.nickname(target) ?? '?', av: accounts.avatarVersion(target), data: accounts.avatar(target) } });
          return;
        }
        case 'lobbyMap': {
          if (!isMatchMapId(msg.map)) return fail('bad_request');
          // 데스매치 전용 맵은 폭파 모드 로비에서 고를 수 없다
          if (!mapAllowsMode(msg.map, lobbies.get(key)?.mode ?? 'bomb')) return fail('bad_request');
          lobbies.setMap(key, msg.map);
          ok();
          touch(key);
          return;
        }
        case 'lobbyStart': {
          const l = lobbies.startable(key);
          if (queue.get(l.id)) return fail('in_queue');
          const side = (t: LobbyTeam): string[] => l.members.filter((m) => m.team === t).map((m) => m.key);
          ok();
          startRoom(l.mode, l.map, l.ranked, { us: side('A'), them: side('B') });
          return;
        }
        case 'lobbyRanked':
          if (typeof msg.on !== 'boolean') return fail('bad_request');
          lobbies.setRanked(key, msg.on);
          ok();
          touch(key);
          return;
        case 'queueJoin': {
          if (!Number.isInteger(msg.size) || msg.size < 1 || msg.size > LOBBY_MAX / 2) return fail('bad_request');
          const l = lobbies.queueable(key, msg.size);
          if (queue.get(l.id)) return fail('in_queue');
          const keys = l.members.map((m) => m.key);
          queue.join({ lobbyId: l.id, size: msg.size, since: Date.now(), keys, points: keys.reduce((n, k) => n + accounts.rankOf(k), 0) });
          ok();
          tryMatch(msg.size);
          touchLobby(l);
          touchQueue(msg.size);
          return;
        }
        case 'queueLeave':
          dropQueue(lobbies.get(key));
          ok();
          return;
        case 'chat': {
          const text = cleanChat(msg.text);
          if (!text || !isChatChannel(msg.ch)) return fail('bad_request');
          const me = accounts.nickname(key) ?? '?';
          const at = Date.now();
          if (msg.ch === 'dm') {
            const to = typeof msg.to === 'string' ? accounts.findByNickname(msg.to) : null;
            if (!to) return fail('not_found');
            if (to === key) return fail('self');
            if (!accounts.areFriends(key, to)) return fail('not_friends');
            if (!chat.allow(key)) return fail('rate_limited');
            chat.addDm(key, to, text, at);
            const m: ChatMsg = { ch: 'dm', from: me, to: accounts.nickname(to) ?? '?', text, at };
            ok();
            send(c, { t: 'chat', m });
            const tc = connOf.get(to);
            if (tc) {
              send(tc, { t: 'chat', m });
              send(tc, { t: 'state', s: stateFor(to) });
            }
            return;
          }
          if (msg.ch === 'lobby') {
            const l = lobbies.get(key);
            if (!l) return fail('bad_request');
            if (!chat.allow(key)) return fail('rate_limited');
            ok();
            for (const mem of l.members) sendKey(mem.key, { t: 'chat', m: { ch: 'lobby', from: me, text, at } });
            return;
          }
          const r = roomOf(key);
          if (!r) return fail('bad_request');
          if (!chat.allow(key)) return fail('rate_limited');
          r.chat(key, msg.ch, text, at);
          ok();
          return;
        }
        case 'dmHistory':
        case 'dmRead': {
          const other = typeof msg.nickname === 'string' ? accounts.findByNickname(msg.nickname) : null;
          if (!other) return fail('not_found');
          if (!accounts.areFriends(key, other)) return fail('not_friends');
          const changed = chat.read(key, other);
          if (msg.t === 'dmHistory') {
            const myNick = accounts.nickname(key) ?? '?';
            const otherNick = accounts.nickname(other) ?? '?';
            send(c, {
              t: 'res', rid, ok: true,
              chat: chat.history(key, other).map((e) => ({
                ch: 'dm' as const, from: e.from === key ? myNick : otherNick, to: e.from === key ? otherNick : myNick, text: e.text, at: e.at,
              })),
            });
          } else ok();
          if (changed) send(c, { t: 'state', s: stateFor(key) });
          return;
        }
        case 'in':
          roomOf(key)?.input(key, msg.i);
          return;
        case 'agentPick':
          if (!isAgentId(msg.agent) || typeof msg.lock !== 'boolean') return;
          roomOf(key)?.pickAgent(key, msg.agent, msg.lock);
          return;
        case 'leaveMatch': {
          const left = leaveRoom(key);
          send(c, { t: 'end' });
          if (left) touch(key);
          return;
        }
        default:
          return fail('bad_request');
      }
    } catch (err) {
      if (!(err instanceof AccountError || err instanceof LobbyError)) log(`[server] error: ${(err as Error).stack ?? err}`);
      fail(codeOf(err));
    }
  };

  const http = createServer((req, res) => {
    if (req.method === 'GET' && (req.url === '/health' || req.url === '/')) {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      res.end('ok');
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({
    server: http,
    maxPayload: 16 * 1024,
    verifyClient: (info: { origin: string }) => {
      const o = info.origin;
      return !o || LOCAL_ORIGIN.test(o) || allowed.includes('*') || allowed.includes(o);
    },
  });

  wss.on('connection', (ws, req) => {
    const c: Conn = { ws, ip: clientIp(req), key: null, token: null, hello: false, msgs: 0, msgWindow: Date.now(), quiet: 0 };
    conns.add(c);
    ws.on('message', (data) => {
      const now = Date.now();
      if (now - c.msgWindow > 1000) {
        c.msgWindow = now;
        c.msgs = 0;
      }
      if (++c.msgs > MSG_PER_SEC) {
        ws.close(4003, 'too many messages');
        return;
      }
      let msg: ClientMsg;
      try {
        msg = JSON.parse(String(data)) as ClientMsg;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
      void handle(c, msg);
    });
    ws.on('close', () => {
      conns.delete(c);
      unbind(c, true);
    });
    ws.on('pong', () => {
      c.quiet = 0;
    });
    ws.on('error', () => ws.close());
  });

  // 경기 방 루프(60Hz). 밀리면 몇 틱을 한 번에 따라잡는다
  const dt = 1 / NET.tickRate;
  let last = performance.now();
  let acc = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (acc >= dt) {
      acc -= dt;
      for (const r of rooms) {
        r.step(dt);
        for (const k of r.keys()) {
          // 재접속 시간이 지나 탈주가 됐다
          if (r.closed || r.has(k) || playing.get(k) !== r) continue;
          playing.delete(k);
          syncInMatch(lobbies.get(k));
          clearOffline(k);
        }
        if (!r.closed) continue;
        rooms.delete(r);
        for (const k of r.keys()) if (playing.get(k) === r) playing.delete(k);
        for (const k of r.keys()) syncInMatch(lobbies.get(k));
        for (const k of r.keys()) if (connOf.has(k)) touch(k);
        for (const k of r.keys()) if (!playing.has(k)) clearOffline(k);
      }
    }
  }, 4);
  // 와이파이가 끊기면 닫힘 신호가 오지 않는다: 생존 확인에 두 번 답이 없으면 끊긴 것으로 본다
  const beat = setInterval(() => {
    for (const c of conns) {
      if (c.quiet >= 2) c.ws.terminate();
      else {
        c.quiet++;
        c.ws.ping();
      }
    }
  }, HEARTBEAT_MS);
  const sweep = setInterval(() => {
    limiter.sweep();
    chat.sweep();
  }, 60_000);

  await new Promise<void>((resolve) => http.listen(opts.port, opts.host ?? '0.0.0.0', resolve));
  const addr = http.address();
  const port = typeof addr === 'object' && addr ? addr.port : opts.port;

  return {
    port,
    accounts,
    lobbies,
    chat,
    close: async () => {
      clearInterval(loop);
      clearInterval(sweep);
      clearInterval(beat);
      for (const c of conns) c.ws.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}
