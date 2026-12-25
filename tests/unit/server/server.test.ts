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
    const tb = (await b.req({ t: 'signup', username: 'player_b', password: 'secret1', nickname: '비이' })).token!;
    expect(tb).toBeTruthy();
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
    // 폭파 로비에서는 데스매치 전용 맵을 못 고른다
    expect((await a.req({ t: 'lobbyMap', map: 'cinderforge' })).err).toBe('bad_request');
    expect((await a.req({ t: 'lobbyMode', mode: 'tdm' })).ok).toBe(true);
    expect((await a.req({ t: 'lobbyMap', map: 'cinderforge' })).ok).toBe(true);
    const mark = b.got.length;
    expect((await a.req({ t: 'lobbyStart' })).ok).toBe(true);
    // 요원 선택: 모두 확정해야(또는 시간이 다 돼야) 시작한다. 모르는 요원은 무시한다
    await b.until((m) => m.t === 'select', mark);
    a.send({ t: 'agentPick', agent: '없음', lock: true });
    a.send({ t: 'agentPick', agent: 'h', lock: true });
    b.send({ t: 'agentPick', agent: 'gangdu', lock: true });
    const start = await b.until<Extract<ServerMsg, { t: 'start' }>>((m) => m.t === 'start', mark);
    expect(start.m.roster.map((r) => [r.name, r.agent]).sort()).toEqual([['비이', 'gangdu'], ['에이', 'h']]);
    expect(start.m.mode).toBe('tdm');
    expect(start.m.roster).toHaveLength(2);
    // 로딩 화면에 보일 랭크 점수(F2-13)
    expect(start.m.roster.every((r: { rank?: number }) => typeof r.rank === 'number')).toBe(true);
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

    // b의 연결이 끊겨도 자리가 남고, 같은 토큰으로 다시 이으면 하던 경기가 상태보다 먼저 온다(§J-1)
    b.close();
    await a.until((m) => m.t === 'away' && m.list.length === 1);
    expect(a.state()!.lobby.members).toHaveLength(2);
    const b2 = new Client();
    await b2.open(tb);
    const back = await b2.until<Extract<ServerMsg, { t: 'start' }>>((m) => m.t === 'start');
    expect([back.m.resume, back.m.seed]).toEqual([true, start.m.seed]);
    await b2.until((m) => m.t === 'state');
    expect(b2.got.findIndex((m) => m.t === 'start')).toBeLessThan(b2.got.findIndex((m) => m.t === 'state'));
    await a.until((m) => m.t === 'away' && m.list.length === 0);

    // b가 직접 나가면(탈주) 바로 a 팀이 이기고 방이 닫힌다
    b2.send({ t: 'leaveMatch' });
    const over = await a.until<Extract<ServerMsg, { t: 'snap' }>>((m) => m.t === 'snap' && m.s.game.winner !== null);
    expect(over.s.game.winner).toBe('us');
    a.close();
    b2.close();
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
  it('채팅(§J-6): 친구 개인 채팅·안 읽은 수·기록, 로비 채팅, 경기 팀·전체 채팅', async () => {
    const d = new Client();
    const e = new Client();
    await d.open();
    await e.open();
    expect((await d.req({ t: 'signup', username: 'player_d', password: 'secret1', nickname: '디이' })).ok).toBe(true);
    const re = await e.req({ t: 'signup', username: 'player_e', password: 'secret1', nickname: '이이' });

    // 친구가 아니면 개인 채팅을 못 한다
    expect((await d.req({ t: 'chat', ch: 'dm', to: '이이', text: '안녕' })).err).toBe('not_friends');
    expect((await d.req({ t: 'friendAdd', nickname: '이이' })).ok).toBe(true);
    // 빈 글·너무 긴 글은 안 된다
    expect((await d.req({ t: 'chat', ch: 'dm', to: '이이', text: '   ' })).err).toBe('bad_request');
    expect((await d.req({ t: 'chat', ch: 'dm', to: '이이', text: 'ㅋ'.repeat(101) })).err).toBe('bad_request');

    let mark = e.got.length;
    expect((await d.req({ t: 'chat', ch: 'dm', to: '이이', text: '  안녕\n 하세요 ' })).ok).toBe(true);
    const got = await e.until<Extract<ServerMsg, { t: 'chat' }>>((m) => m.t === 'chat', mark);
    expect(got.m).toMatchObject({ ch: 'dm', from: '디이', to: '이이', text: '안녕 하세요' });
    await e.stateWhere((s) => s.friends.some((f) => f.nickname === '디이' && f.unread === 1));
    // 보낸 사람에게도 돌아온다
    await d.until((m) => m.t === 'chat' && m.m.text === '안녕 하세요');

    // 기록을 받으면 읽은 것이 된다
    const h = await e.req({ t: 'dmHistory', nickname: '디이' });
    expect(h.chat?.map((m) => [m.from, m.text])).toEqual([['디이', '안녕 하세요']]);
    await e.stateWhere((s) => s.friends.some((f) => f.nickname === '디이' && f.unread === 0));

    // 오프라인 친구에게 보내면 다시 들어왔을 때 안 읽은 수로 보인다
    e.close();
    await d.stateWhere((s) => s.friends.some((f) => f.nickname === '이이' && f.status === 'offline'));
    expect((await d.req({ t: 'chat', ch: 'dm', to: '이이', text: '나중에 봐' })).ok).toBe(true);
    const e2 = new Client();
    await e2.open(re.token);
    await e2.stateWhere((s) => s.friends.some((f) => f.nickname === '디이' && f.unread === 1));
    expect((await e2.req({ t: 'dmRead', nickname: '디이' })).ok).toBe(true);
    await e2.stateWhere((s) => s.friends.some((f) => f.nickname === '디이' && f.unread === 0));

    // 로비 채팅: 같은 로비 사람 모두(양 팀)
    await d.stateWhere((s) => s.friends.some((f) => f.nickname === '이이' && f.status === 'online'));
    expect((await d.req({ t: 'invite', nickname: '이이' })).ok).toBe(true);
    await e2.stateWhere((s) => s.invites.length === 1);
    expect((await e2.req({ t: 'inviteAnswer', from: '디이', accept: true })).ok).toBe(true);
    await d.stateWhere((s) => s.lobby.members.length === 2);
    mark = d.got.length;
    expect((await e2.req({ t: 'chat', ch: 'lobby', text: '준비 완료' })).ok).toBe(true);
    const lm = await d.until<Extract<ServerMsg, { t: 'chat' }>>((m) => m.t === 'chat' && m.m.ch === 'lobby', mark);
    expect(lm.m).toMatchObject({ from: '이이', text: '준비 완료' });

    // 경기 밖에서는 팀·전체 채팅을 못 한다
    expect((await d.req({ t: 'chat', ch: 'team', text: '팀' })).err).toBe('bad_request');
    expect((await d.req({ t: 'lobbyStart' })).ok).toBe(true);
    for (const c of [d, e2]) {
      await c.until((m) => m.t === 'select');
      c.send({ t: 'agentPick', agent: 'h', lock: true });
    }
    await e2.until((m) => m.t === 'start');
    await d.until((m) => m.t === 'start');

    // 팀 채팅은 상대(다른 팀)에게 가지 않고, 전체 채팅은 모두에게 간다
    const eMark = e2.got.length;
    const dMark = d.got.length;
    expect((await d.req({ t: 'chat', ch: 'team', text: '우리끼리' })).ok).toBe(true);
    const mine = await d.until<Extract<ServerMsg, { t: 'chat' }>>((m) => m.t === 'chat' && m.m.ch === 'team', dMark);
    expect(mine.m).toMatchObject({ from: '디이', ally: true, dead: false });
    expect((await d.req({ t: 'chat', ch: 'all', text: '모두' })).ok).toBe(true);
    const all = await e2.until<Extract<ServerMsg, { t: 'chat' }>>((m) => m.t === 'chat' && m.m.ch === 'all', eMark);
    expect(all.m).toMatchObject({ from: '디이', text: '모두', ally: false });
    expect(e2.got.slice(eMark).some((m) => m.t === 'chat' && m.m.ch === 'team')).toBe(false);
    d.close();
    e2.close();
  }, 20_000);

  it('프로필 사진(§J-7): JPEG만 올리고, 친구 상태에 버전이 보이고, 닉네임으로 받는다', async () => {
    const f = new Client();
    const g = new Client();
    await f.open();
    await g.open();
    expect((await f.req({ t: 'signup', username: 'player_f', password: 'secret1', nickname: '에프' })).ok).toBe(true);
    expect((await g.req({ t: 'signup', username: 'player_g', password: 'secret1', nickname: '지이' })).ok).toBe(true);
    expect((await f.req({ t: 'friendAdd', nickname: '지이' })).ok).toBe(true);
    // JPEG가 아니면 거절(PNG 머리)
    const png = `data:image/jpeg;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]).toString('base64')}`;
    expect((await f.req({ t: 'avatarSet', data: png })).err).toBe('bad_request');
    expect((await f.req({ t: 'avatarSet', data: 'data:image/jpeg;base64,' + 'A'.repeat(13_000) })).err).toBe('bad_request');
    const jpg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70]).toString('base64')}`;
    expect((await f.req({ t: 'avatarSet', data: jpg })).ok).toBe(true);
    // 너무 자주 바꾸면 거절
    expect((await f.req({ t: 'avatarSet', data: jpg })).err).toBe('rate_limited');
    const gs = await g.stateWhere((s) => (s.friends.find((x) => x.nickname === '에프')?.av ?? 0) > 0);
    const av = gs.friends.find((x) => x.nickname === '에프')!.av;
    const got = await g.req({ t: 'avatarGet', nickname: '에프' });
    expect(got.avatar).toEqual({ nickname: '에프', av, data: jpg });
    expect((await g.req({ t: 'avatarGet', nickname: '없는사람' })).err).toBe('not_found');
    expect((await f.req({ t: 'profile' })).profile?.av).toBe(av);
    f.close();
    g.close();
  });

  it('랭크전 자동 매칭(§O O-14): 줄 서기·취소·일행 제한 → 무작위 경기 → 탈주 -120(0점 바닥), 남은 쪽 상승', async () => {
    const h = new Client();
    const i = new Client();
    await h.open();
    await i.open();
    await h.req({ t: 'signup', username: 'player_h', password: 'secret1', nickname: '에치' });
    await i.req({ t: 'signup', username: 'player_i', password: 'secret1', nickname: '아이' });
    expect((await h.req({ t: 'queueJoin', size: 6 })).err).toBe('bad_request');
    expect((await h.req({ t: 'queueJoin', size: 2 })).ok).toBe(true);
    await h.stateWhere((s) => s.lobby.queue?.size === 2 && s.lobby.queue.waiting === 1);
    expect((await h.req({ t: 'queueJoin', size: 1 })).err).toBe('in_queue');
    expect((await h.req({ t: 'lobbyStart' })).err).toBe('teams_uneven');
    expect((await h.req({ t: 'queueLeave' })).ok).toBe(true);
    await h.stateWhere((s) => s.lobby.queue === null && s.rank === 0);

    // 둘이 일행이면 1대1에는 설 수 없다
    await h.req({ t: 'friendAdd', nickname: '아이' });
    await h.req({ t: 'invite', nickname: '아이' });
    expect((await i.req({ t: 'inviteAnswer', from: '에치', accept: true })).ok).toBe(true);
    expect((await h.req({ t: 'queueJoin', size: 1 })).err).toBe('party_too_big');
    expect((await i.req({ t: 'queueJoin', size: 2 })).err).toBe('not_host');
    // 일행이 줄 서 있을 때 한 명이 나가면 매칭이 풀린다
    expect((await h.req({ t: 'queueJoin', size: 2 })).ok).toBe(true);
    await i.stateWhere((s) => s.lobby.queue?.waiting === 2);
    expect((await i.req({ t: 'lobbyLeave' })).ok).toBe(true);
    await h.stateWhere((s) => s.lobby.members.length === 1 && s.lobby.queue === null);

    // 각자 1대1에 서면 바로 잡힌다
    const mh = h.got.length;
    const mi = i.got.length;
    expect((await h.req({ t: 'queueJoin', size: 1 })).ok).toBe(true);
    expect((await i.req({ t: 'queueJoin', size: 1 })).ok).toBe(true);
    for (const c of [h, i]) {
      await c.until((m) => m.t === 'select');
      c.send({ t: 'agentPick', agent: 'h', lock: true });
    }
    const start = await h.until<Extract<ServerMsg, { t: 'start' }>>((m) => m.t === 'start', mh);
    expect(start.m).toMatchObject({ ranked: true, matched: true });
    await i.until((m) => m.t === 'start', mi);
    await h.stateWhere((s) => s.lobby.inMatch && s.lobby.queue === null);
    i.send({ t: 'leaveMatch' });
    const left = await i.until<Extract<ServerMsg, { t: 'rank' }>>((m) => m.t === 'rank', mi);
    expect(left.r).toEqual({ before: 0, after: 0 });
    const won = await h.until<Extract<ServerMsg, { t: 'rank' }>>((m) => m.t === 'rank', mh);
    expect(won.r).toEqual({ before: 0, after: 75 });
    // 나간 사람은 바로 다시 줄을 설 수 있다(혼자 로비가 '경기 중'에 묶이지 않는다)
    await i.stateWhere((s) => !s.lobby.inMatch);
    expect((await i.req({ t: 'queueJoin', size: 3 })).ok).toBe(true);
    const p = (await h.req({ t: 'profile' })).profile!.record;
    expect(p.rank).toBe(75);
    expect(p.recent[0]!.rank).toEqual({ before: 0, after: 75 });
    h.close();
    i.close();
  }, 20_000);
});
