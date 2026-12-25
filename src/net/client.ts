/**
 * 서버 연결(WebSocket 하나): 로그인 토큰 보관, 요청·응답, 상태·경기 메시지 받기, 끊기면 다시 잇기.
 * 서버 주소: VITE_SERVER_URL → 로컬 개발이면 ws://localhost:8787 → 배포 서버.
 */
import {
  PROTOCOL_VERSION, type AccountState, type AwayInfo, type AgentSelectInfo, type ChatMsg, type ClientMsg, type ClientRequest, type ErrorCode, type MatchStartInfo, type ProfileInfo, type AvatarInfo, type RankChange,
  type ServerMsg, type Snapshot, type WireInput,
} from './protocol';
import type { AgentId } from '../data/agents';
import type { FighterStats } from '../game/stats';

/** 배포 서버(Fly.io 도쿄, fly.toml의 app) */
export const PROD_SERVER = 'wss://crack-shooters-srv.fly.dev';
const TOKEN_KEY = 'cs.token';

export function serverUrl(): string {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_SERVER_URL;
  if (env) return env;
  const q = new URLSearchParams(location.search).get('server');
  if (q) return q;
  const h = location.hostname;
  if (h === 'localhost' || h === '127.0.0.1') return `ws://${h}:8787`;
  return PROD_SERVER;
}

/** 요청 응답 */
export interface ReqResult {
  ok: boolean;
  err?: ErrorCode;
  token?: string;
  profile?: ProfileInfo;
  chat?: ChatMsg[];
  avatar?: AvatarInfo;
}

export type NetStatus = 'idle' | 'connecting' | 'open' | 'closed';

export interface NetHandlers {
  status(s: NetStatus): void;
  session(loggedIn: boolean): void;
  state(s: AccountState | null): void;
  /** 요원 선택 창(§P) */
  select(m: AgentSelectInfo): void;
  start(m: MatchStartInfo): void;
  snap(s: Snapshot): void;
  stats(s: FighterStats[]): void;
  /** 채팅 한 줄(§J-6) */
  chat(m: ChatMsg): void;
  /** 랭크 점수가 바뀌었다(§O O-12) */
  rank(r: RankChange): void;
  end(why?: 'dodge'): void;
  error(code: ErrorCode): void;
  /** 재접속을 기다리는 사람들(§J-1) */
  away(list: AwayInfo[]): void;
}

export class NetClient {
  private ws: WebSocket | null = null;
  private rid = 1;
  private readonly pending = new Map<number, (r: ReqResult) => void>();
  private wanted = false;
  private retry = 0;
  private retryTimer = 0;
  /** 경기에서 나가는 중(서버가 답할 때까지). 연결이 끊긴 채 나가도 다시 이어지면 알린다 */
  private leaving = false;
  status: NetStatus = 'idle';
  loggedIn = false;
  account: AccountState | null = null;

  constructor(private readonly h: NetHandlers, private readonly url = serverUrl()) {}

  get token(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  private setToken(t: string | null): void {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      // 저장이 막힌 브라우저는 이번 실행에서만
    }
  }

  /** 접속(이미 열려 있으면 그대로). 끊기면 알아서 다시 잇는다 */
  connect(): void {
    this.wanted = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    clearTimeout(this.retryTimer);
    this.setStatus('connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.scheduleRetry();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.setStatus('open');
      this.raw({ t: 'hello', v: PROTOCOL_VERSION, token: this.token ?? undefined });
    };
    ws.onmessage = (e) => {
      let m: ServerMsg;
      try {
        m = JSON.parse(String(e.data)) as ServerMsg;
      } catch {
        return;
      }
      this.onMessage(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      for (const r of this.pending.values()) r({ ok: false, err: 'bad_request' });
      this.pending.clear();
      this.setStatus('closed');
      if (this.wanted) this.scheduleRetry();
    };
  }

  /** 지금 연결을 버리고 새로 잇는다(와이파이가 끊기면 브라우저는 한참 동안 모른다) */
  reconnect(): void {
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = null;
      ws.close();
    }
    for (const r of this.pending.values()) r({ ok: false, err: 'bad_request' });
    this.pending.clear();
    this.retry = 0;
    this.connect();
  }

  /** 접속을 끊는다(메뉴로 돌아갈 때) */
  disconnect(): void {
    this.wanted = false;
    clearTimeout(this.retryTimer);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.loggedIn = false;
    this.account = null;
    this.setStatus('idle');
  }

  private scheduleRetry(): void {
    this.retry++;
    const delay = Math.min(8000, 500 * 2 ** Math.min(4, this.retry - 1));
    this.retryTimer = window.setTimeout(() => {
      if (this.wanted) this.connect();
    }, delay);
  }

  private setStatus(s: NetStatus): void {
    this.status = s;
    this.h.status(s);
  }

  /** 마지막으로 잰 왕복 시간(ms, 부드럽게 한 값). 아직 모르면 null */
  ping: number | null = null;

  /** 핑 재기 한 번 보내기(연결이 열려 있을 때만) */
  sendPing(): void {
    this.raw({ t: 'ping', c: performance.now() });
  }

  private raw(m: ClientMsg): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }

  request(m: ClientRequest): Promise<ReqResult> {
    const rid = this.rid++;
    return new Promise((resolve) => {
      if (!this.raw({ ...m, rid } as ClientMsg)) {
        resolve({ ok: false, err: 'bad_request' });
        return;
      }
      this.pending.set(rid, resolve);
    });
  }

  logout(): void {
    this.raw({ t: 'logout' });
    this.forgetToken();
  }

  /** 이 기기의 로그인 정보를 지운다(서버에 알릴 수 없을 때) */
  forgetToken(): void {
    this.setToken(null);
    this.loggedIn = false;
    this.account = null;
    this.h.session(false);
  }

  sendInputs(i: WireInput[]): void {
    if (i.length) this.raw({ t: 'in', i });
  }

  pickAgent(agent: AgentId, lock: boolean): void {
    this.raw({ t: 'agentPick', agent, lock });
  }

  leaveMatch(): void {
    this.leaving = true;
    this.raw({ t: 'leaveMatch' });
  }

  private onMessage(m: ServerMsg): void {
    switch (m.t) {
      case 'welcome':
        this.ping = null;
        break;
      case 'pong': {
        const rtt = Math.max(0, performance.now() - m.c);
        this.ping = this.ping === null ? rtt : this.ping + (rtt - this.ping) * 0.3;
        break;
      }
      case 'session':
        if (m.token === null && this.loggedIn) this.setToken(null);
        if (m.token) this.setToken(m.token);
        this.loggedIn = m.token !== null;
        if (!this.loggedIn) this.account = null;
        if (this.loggedIn && this.leaving) this.raw({ t: 'leaveMatch' });
        this.h.session(this.loggedIn);
        break;
      case 'res': {
        if (m.token) this.setToken(m.token);
        const r = this.pending.get(m.rid);
        this.pending.delete(m.rid);
        if (r) r(m);
        else if (!m.ok && m.err) this.h.error(m.err);
        break;
      }
      case 'state':
        this.account = m.s;
        this.h.state(m.s);
        break;
      case 'select':
        if (!this.leaving) this.h.select(m.m);
        break;
      case 'start':
        if (!this.leaving) this.h.start(m.m);
        break;
      case 'snap':
        this.h.snap(m.s);
        break;
      case 'stats':
        this.h.stats(m.s);
        break;
      case 'chat':
        this.h.chat(m.m);
        break;
      case 'rank':
        this.h.rank(m.r);
        break;
      case 'away':
        this.h.away(m.list);
        break;
      case 'end':
        if (this.leaving) this.leaving = false;
        else this.h.end(m.why);
        break;
    }
  }
}
