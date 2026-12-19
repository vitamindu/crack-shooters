import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startServer, type RunningServer } from '../../../server/src/app';
import { PROTOCOL_VERSION, encodeInput, type AccountState, type ClientMsg, type ClientRequest, type ServerMsg } from '../../../src/net/protocol';

let server: RunningServer;

beforeAll(async () => {
  server = await startServer({ port: 0, host: '127.0.0.1', dataDir: null, log: () => {} });
});
afterAll(async () => {
  await server.close();
});

/** 테스트용 클라이언트: 받은 메시지를 모아 두고 조건을 기다린다 */
class Client {
  readonly ws: WebSocket;
  readonly got: ServerMsg[] = [];
  private rid = 1;
  private waiters: (() => void)[] = [];

  private readonly opened: Promise<void>;

  constructor(origin?: string) {
    this.ws = new WebSocket(`ws://127.0.0.1:${server.port}`, origin ? { origin } : {});
    this.opened = new Promise<void>((resolve, reject) => {
      this.ws.once('open', () => resolve());
      this.ws.once('error', reject);
    });
    this.opened.catch(() => {});
    this.ws.on('message', (d) => {
      this.got.push(JSON.parse(String(d)) as ServerMsg);
      for (const w of this.waiters.splice(0)) w();
    });
  }

  async open(token?: string): Promise<void> {
    await this.opened;
    this.send({ t: 'hello', v: PROTOCOL_VERSION, token });
    await this.until((m) => m.t === 'session');
  }

  send(m: ClientMsg): void {
    this.ws.send(JSON.stringify(m));
  }

  async until<T extends ServerMsg>(pred: (m: ServerMsg) => boolean, from = 0, ms = 4000): Promise<T> {
    const end = Date.now() + ms;
    for (;;) {
      const hit = this.got.slice(from).find(pred);
      if (hit) return hit as T;
      if (Date.now() > end) throw new Error(`timeout; got ${this.got.map((m) => m.t).join(',')}`);
      await new Promise<void>((r) => {
        this.waiters.push(r);
        setTimeout(r, 50);
      });
    }
  }

  /** 요청 보내고 응답(res)을 기다린다 */
  async req(m: ClientRequest): Promise<Extract<ServerMsg, { t: 'res' }>> {
    const rid = this.rid++;
    this.send({ ...m, rid } as ClientMsg);
    return this.until((x) => x.t === 'res' && x.rid === rid);
  }

  state(): AccountState | null {
    for (let i = this.got.length - 1; i >= 0; i--) {
      const m = this.got[i]!;
      if (m.t === 'state') return m.s;
    }
    return null;
  }

  async stateWhere(pred: (s: AccountState) => boolean): Promise<AccountState> {
    await this.until((m) => m.t === 'state' && m.s !== null && pred(m.s));
    return this.state()!;
  }

  close(): void {
    this.ws.close();
  }
}

describe('서버 통합(WebSocket)', () => {
  it('health', async () => {
    const r = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect(await r.text()).toBe('ok');
  });

  it('허용하지 않은 페이지에서는 접속할 수 없다', async () => {
    const c = new Client('https://evil.example');
    await expect(new Promise((resolve, reject) => {
      c.ws.once('open', resolve);
      c.ws.once('error', reject);
    })).rejects.toBeTruthy();
  });

  it('가입 → 친구 → 초대·수락 → 팀 맞춤 → 1대1 시작 → 입력·스냅샷 → 탈주하면 상대 승리', async () => {
    const a = new Client();
    const b = new Client();
    await a.open();
    await b.open();
    const ra = await a.req({ t: 'signup', username: 'player_a', password: 'secret1', nickname: '에이' });
    expect(ra.ok).toBe(true);
    expect(ra.token).toBeTruthy();
    expect((await b.req({ t: 'signup', username: 'player_b', password: 'secret1', nickname: '비이' })).ok).toBe(true);
    await a.stateWhere((s) => s.nickname === '에이' && s.lobby.members.length === 1);

    expect((await a.req({ t: 'invite', nickname: '비이' })).err).toBe('not_friends');
    expect((await a.req({ t: 'friendAdd', nickname: '비이' })).ok).toBe(true);
    await b.stateWhere((s) => s.friends.some((f) => f.nickname === '에이' && f.status === 'online'));
    expect((await a.req({ t: 'invite', nickname: '비이' })).ok).toBe(true);
    await b.stateWhere((s) => s.invites.some((i) => i.from === '에이'));
    expect((await b.req({ t: 'inviteAnswer', from: '에이', accept: true })).ok).toBe(true);
    const sa = await a.stateWhere((s) => s.lobby.members.length === 2);
    expect(sa.lobby.host).toBe('에이');
    expect(sa.lobby.members.map((m) => m.team).sort()).toEqual(['A', 'B']);

    // 방장만 시작할 수 있다
    expect((await b.req({ t: 'lobbyStart' })).err).toBe('not_host');
    expect((await a.req({ t: 'lobbyMode', mode: 'tdm' })).ok).toBe(true);
    const mark = b.got.length;
    expect((await a.req({ t: 'lobbyStart' })).ok).toBe(true);
    const start = await b.until<Extract<ServerMsg, { t: 'start' }>>((m) => m.t === 'start', mark);
    expect(start.m.mode).toBe('tdm');
    expect(start.m.roster).toHaveLength(2);
    await a.stateWhere((s) => s.lobby.inMatch && s.friends[0]!.status === 'match');

    // 입력을 보내면 스냅샷 ack가 따라온다
    const wires = [];
    for (let s = 1; s <= 10; s++) wires.push(encodeInput(s, {
      moveX: 0, moveY: 1, yaw: 0, pitch: 0, jump: false, crouch: false, fire: false, reload: false, switchWeapon: false,
      selectSlot: null, scope: false, throwHeld: false, selectThrow: null, bombHeld: false, pick: null,
      buy: null, sell: null, drop: false, dropBomb: false, pickup: false,
    }));
    a.send({ t: 'in', i: wires });
    const snap = await a.until<Extract<ServerMsg, { t: 'snap' }>>((m) => m.t === 'snap' && m.s.ack === 10);
    expect(snap.s.game.phase).toBe('live');

    // b가 끊기면(탈주) a 팀이 이기고 방이 닫힌다
    b.close();
    const over = await a.until<Extract<ServerMsg, { t: 'snap' }>>((m) => m.t === 'snap' && m.s.game.winner !== null);
    expect(over.s.game.winner).toBe('us');
    a.close();
  }, 20_000);

  it('토큰으로 다시 접속하면 로그인 상태, 다른 기기에서 들어오면 예전 연결은 끊긴다', async () => {
    const a = new Client();
    await a.open();
    const r = await a.req({ t: 'signup', username: 'player_c', password: 'secret1', nickname: '씨이' });
    const a2 = new Client();
    await a2.open(r.token);
    const s = a2.got.find((m) => m.t === 'session');
    expect(s && s.t === 'session' && s.token).toBe(r.token);
    await a.until((m) => m.t === 'session' && m.token === null, 1);
    a2.send({ t: 'logout' });
    await a2.until((m) => m.t === 'session' && m.token === null, 2);
    const a3 = new Client();
    await a3.open(r.token);
    const s3 = a3.got.find((m) => m.t === 'session');
    expect(s3 && s3.t === 'session' && s3.token).toBeNull();
    a.close();
    a2.close();
    a3.close();
  });
});
