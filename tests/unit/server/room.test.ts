import { describe, expect, it } from 'vitest';
import { MatchRoom, NET } from '../../../server/src/room';
import { addRecord, emptyRecord, encodeInput, type MatchRecord, type NetInput, type ServerMsg, type Snapshot } from '../../../src/net/protocol';
import { TDM } from '../../../src/data/match';
import { damagePlayer } from '../../../src/game/player';
import { noteDamage, noteDeath } from '../../../src/game/stats';

function idle(over: Partial<NetInput> = {}): NetInput {
  return {
    moveX: 0, moveY: 0, yaw: 0, pitch: 0, jump: false, crouch: false, fire: false, reload: false, switchWeapon: false,
    selectSlot: null, scope: false, throwHeld: false, selectThrow: null, bombHeld: false, pick: null,
    buy: null, sell: null, drop: false, dropBomb: false, pickup: false, ...over,
  };
}

function room(n: number, mode: 'bomb' | 'tdm' = 'bomb') {
  const inbox = new Map<string, ServerMsg[]>();
  const results: { key: string; r: MatchRecord }[] = [];
  const members = [];
  for (let i = 0; i < n; i++) members.push({ key: `a${i}`, name: `우리${i}`, team: 'us' as const });
  for (let i = 0; i < n; i++) members.push({ key: `b${i}`, name: `상대${i}`, team: 'them' as const });
  const r = new MatchRoom(mode, members, 7, (key, msg) => {
    const list = inbox.get(key) ?? [];
    list.push(msg);
    inbox.set(key, list);
  }, undefined, (key, rec) => results.push({ key, r: rec }));
  r.start();
  const snaps = (key: string): Snapshot[] => (inbox.get(key) ?? []).flatMap((m) => (m.t === 'snap' ? [m.s] : []));
  const last = (key: string): Snapshot => snaps(key).at(-1)!;
  const events = (key: string) => snaps(key).flatMap((s) => s.events);
  return { r, inbox, snaps, last, events, results };
}

describe('서버 경기 방(§J-3)', () => {
  it('시작하면 각자 자기 id와 명단을 받고, 봇은 없다', () => {
    const { r, inbox } = room(2);
    const start = inbox.get('b1')!.find((m) => m.t === 'start');
    expect(start && start.t === 'start' && start.m.you).toBe(4);
    expect(start && start.t === 'start' && start.m.roster.map((x) => x.team)).toEqual(['us', 'us', 'them', 'them']);
    expect(r.st.bots.every((b) => b.remote)).toBe(true);
    expect(r.st.player.alive).toBe(false);
  });

  it('입력대로 움직이고, 처리한 입력 번호(ack)가 스냅샷에 온다', () => {
    const { r, last } = room(1);
    const b = r.st.bots[0]!;
    const z0 = b.p.z;
    const wires = [];
    for (let s = 1; s <= 30; s++) wires.push(encodeInput(s, idle({ moveY: 1, yaw: b.p.yaw })));
    r.input('a0', wires);
    for (let i = 0; i < 30; i++) r.step();
    expect(last('a0').ack).toBe(30);
    expect(Math.hypot(b.p.x - last('a0').me.p.x, b.p.z - last('a0').me.p.z)).toBeLessThan(0.5);
    expect(Math.abs(b.p.z - z0) + Math.abs(b.p.x - r.st.bots[0]!.p.x)).toBeGreaterThan(0);
    expect(last('a0').me.p.z).not.toBeCloseTo(z0, 1);
  });

  it('입력이 안 오면 마지막 입력의 누름 상태만 이어 간다(점프 같은 한 번짜리는 되풀이하지 않는다)', () => {
    const { r } = room(1);
    r.input('a0', [encodeInput(1, idle({ jump: true, moveY: 1 }))]);
    r.step();
    const b = r.st.bots[0]!;
    for (let i = 0; i < 55; i++) r.step();
    expect(b.p.grounded).toBe(true);
    expect(b.p.gait).not.toBe('idle');
  });

  it('입력이 늦게 오면 그동안 메운 틱 수만큼 건너뛰고, 건너뛴 입력의 점프는 살린다(v0.10.2)', () => {
    const { r, last } = room(1);
    r.input('a0', [encodeInput(1, idle({ moveY: 1 }))]);
    r.step();
    // 3틱 동안 입력이 안 온다(서버는 지난 입력으로 메운다)
    r.step();
    r.step();
    r.step();
    const b = r.st.bots[0]!;
    expect(b.p.grounded).toBe(true);
    // 늦게 온 2~4번은 이미 메웠으니 건너뛰고, 5번부터 처리한다
    r.input('a0', [2, 3, 4, 5, 6].map((s) => encodeInput(s, idle({ moveY: 1, jump: s === 3 }))));
    r.step();
    r.step();
    expect(last('a0').ack).toBe(6);
    // 건너뛴 3번의 점프는 다음 틱에 했다
    expect(b.p.grounded).toBe(false);
  });

  it('입력 큐가 길면 오래된 것을 버린다', () => {
    const { r, last } = room(1);
    const wires = [];
    for (let s = 1; s <= 25; s++) wires.push(encodeInput(s, idle()));
    r.input('a0', wires);
    r.step();
    r.step();
    expect(last('a0').ack).toBeGreaterThanOrEqual(25 - NET.maxQueue);
  });

  it('벽에 가린 상대도 스냅샷에 있다(0.9.0: 적이 깜빡이지 않게 모두 보낸다)', () => {
    const { r, last } = room(1);
    r.step();
    r.step();
    expect(last('a0').fighters.map((f) => f.id)).toEqual([2]);
  });

  it('맞힘은 쏜 사람에게, 피해는 맞은 사람에게만 간다', () => {
    const { r, events } = room(1);
    const [a, b] = r.st.bots;
    r.st.phase = 'live';
    r.st.phaseLeft = 100;
    b!.p.x = a!.p.x;
    b!.p.y = a!.p.y;
    b!.p.z = a!.p.z - 4;
    const pitch = Math.atan2(1.2 - 1.62, 4);
    r.input('a0', [encodeInput(1, idle({ fire: true, yaw: 0, pitch }))]);
    r.step();
    r.step();
    expect(events('a0').some((e) => e.type === 'hit' && e.targetId === 2)).toBe(true);
    expect(events('b0').some((e) => e.type === 'hit')).toBe(false);
    expect(events('b0').some((e) => e.type === 'playerHurt' && e.from !== undefined)).toBe(true);
    expect(events('b0').some((e) => e.type === 'botShot' && e.id === 1)).toBe(true);
    expect(events('a0').some((e) => e.type === 'botShot')).toBe(false);
  });

  it('폭파 모드는 돈으로 사고(무기 선택 창은 무시), 데스매치는 무기 선택 창으로 받는다', () => {
    const { r } = room(1);
    r.input('a0', [encodeInput(1, idle({ pick: 'lancer' })), encodeInput(2, idle({ buy: 'hammer' }))]);
    r.step();
    r.step();
    const me = r.st.bots[0]!;
    expect(me.loadout.primary).toBeNull();
    expect(me.loadout.secondary?.id).toBe('hammer');
    expect(me.wallet.money).toBe(800 - 700);
    const snap = r.snapshot([...(r as unknown as { players: Map<string, Parameters<typeof r.snapshot>[0]> }).players.values()][0]!);
    expect(snap.game.money).toBe(100);
    expect(snap.game.sellable).toEqual(['hammer']);
    const t = room(1, 'tdm').r;
    t.input('a0', [encodeInput(1, idle({ pick: 'lancer' }))]);
    t.step();
    expect(t.st.bots[0]!.loadout.primary?.id).toBe('lancer');
    // 죽어 있을 때 고르면 그 총을 들고 부활한다(D2-13)
    const dead = t.st.bots[0]!;
    damagePlayer(dead.p, 999, 'shot');
    t.step();
    expect(dead.p.alive).toBe(false);
    t.input('a0', [encodeInput(2, idle({ pick: 'viper' }))]);
    for (let i = 0; i < 60 * TDM.respawnDelay + 10; i++) t.step();
    expect(dead.p.alive).toBe(true);
    expect(dead.loadout.primary?.id).toBe('viper');
    expect(dead.loadout.current).toBe('primary');
  });

  it('탈주: 킬피드에 "탈주", 팀 인원에서 빠지고, 한 팀이 모두 나가면 남은 팀 승리', () => {
    const { r, events } = room(2);
    r.leave('a1');
    r.step();
    r.step();
    expect(events('a0').some((e) => e.type === 'kill' && e.entry.weapon === 'left' && e.entry.victim === '우리1')).toBe(true);
    r.leave('a0');
    r.step();
    expect(r.st.winner).toBe('them');
    expect(r.st.phase).toBe('over');
  });

  it('끝나고 8초 뒤 방을 닫고 모두에게 알린다', () => {
    const { r, inbox } = room(1);
    r.leave('a0');
    for (let i = 0; i < NET.tickRate * NET.closeAfter + 2; i++) r.step();
    expect(r.closed).toBe(true);
    expect(inbox.get('b0')!.some((m) => m.t === 'end')).toBe(true);
  });

  it('점수판: 시작할 때와 바뀔 때 모두에게 기록을 보낸다(§J-5)', () => {
    const { r, inbox } = room(1);
    const stats = (key: string) => (inbox.get(key) ?? []).flatMap((m) => (m.t === 'stats' ? [m.s] : []));
    expect(stats('a0')).toHaveLength(1);
    expect(stats('a0')[0]!.map((s) => s.name).sort()).toEqual(['상대0', '우리0']);
    r.leave('b0');
    for (let i = 0; i < NET.snapEvery * 2; i++) r.step();
    expect(stats('a0').at(-1)!.find((s) => s.name === '상대0')!.left).toBe(true);
  });

  it('전적: 나간 사람은 그때 패배, 남은 사람은 경기가 끝날 때 승리(MVP 포함)로 한 번씩 기록', () => {
    const { r, results } = room(1);
    r.leave('b0');
    expect(results).toEqual([{ key: 'b0', r: expect.objectContaining({ result: 'loss', mvp: false, mode: 'bomb', map: 'twinroof' }) }]);
    for (let i = 0; i < 10; i++) r.step();
    expect(results).toHaveLength(2);
    expect(results[1]).toEqual({ key: 'a0', r: expect.objectContaining({ result: 'win', mvp: true }) });
  });

  it('전적 상세(O-10): 내 쪽이 us, 무기별 킬·피해, 스코어', () => {
    const { r, results } = room(1);
    const them = r.st.bots.find((b) => b.team === 'them')!;
    const us = r.st.bots.find((b) => b.team === 'us')!;
    noteDamage(r.st.stats, them.id, us.id, 100.4, 'lancer');
    noteDamage(r.st.stats, them.id, us.id, 30, 'grenade');
    noteDeath(r.st.stats, us.id, them.id, true, false, 'lancer');
    r.st.score = { us: 2, them: 5 };
    r.leave('a0');
    for (let i = 0; i < 10; i++) r.step();
    const loser = results.find((x) => x.key === 'a0')!.r.detail!;
    expect(loser.score).toEqual({ us: 2, them: 5 });
    expect(loser.weapons).toEqual([]);
    expect(loser.mvp).toBeNull();
    const win = results.find((x) => x.key === 'b0')!.r.detail!;
    expect(win.score).toMatchObject({ us: r.st.score.them, them: r.st.score.us });
    expect(win.weapons).toEqual([{ id: 'lancer', kills: 1, damage: 100 }, { id: 'grenade', kills: 0, damage: 30 }]);
    expect(win.players.find((p) => p.id === win.me)).toMatchObject({ team: 'us', kills: 1, headKills: 1, damage: 130 });
    expect(win.mvp).toBe(win.me);
  });

  it('전적 합치기: 최근 10경기만 남긴다', () => {
    let rec = emptyRecord();
    for (let i = 0; i < 12; i++) {
      rec = addRecord(rec, { at: i, mode: 'tdm', map: 'saltyard', result: i % 2 ? 'win' : 'loss', kills: 2, deaths: 1, assists: 1, headKills: 1, mvp: i === 0 });
    }
    expect(rec).toMatchObject({ matches: 12, wins: 6, losses: 6, kills: 24, mvps: 1 });
    expect(rec.recent).toHaveLength(10);
    expect(rec.recent[0]!.at).toBe(11);
  });

  it('랭크전 점수(O-13): 탈주자 -120, 탈주자 있는 팀이 지면 남은 사람 0점, 상대는 정상 상승', () => {
    const got = new Map<string, number | null>();
    const members = [
      { key: 'a0', name: '가', team: 'us' as const }, { key: 'a1', name: '나', team: 'us' as const },
      { key: 'b0', name: '다', team: 'them' as const }, { key: 'b1', name: '라', team: 'them' as const },
    ];
    const r = new MatchRoom('tdm', members, 7, () => undefined, undefined, (k, _m, d) => got.set(k, d), true);
    r.step();
    r.leave('a0');
    expect(got.get('a0')).toBe(-120);
    r.st.score.them = 50;
    for (let i = 0; i < 5; i++) r.step();
    expect(got.get('a1')).toBe(0);
    expect(got.get('b0')).toBe(75);
    expect(got.get('b1')).toBe(75);
  });

  it('일반전은 랭크 점수가 없다', () => {
    const { r, results } = room(1);
    r.leave('b0');
    expect(results[0]!.r.rank).toBeUndefined();
  });
});

describe('재접속(§J-1)', () => {
  const run = (r: MatchRoom, sec: number) => { for (let i = 0; i < sec * NET.tickRate; i++) r.step(); };

  it('끊기면 자리가 남고 가만히 선다. 돌아오면 하던 경기를 처음부터 다시 받고 입력 번호도 새로 센다', () => {
    const { r, inbox, last } = room(1, 'tdm');
    const b = r.st.bots[0]!;
    r.input('a0', [1, 2, 3].map((s) => encodeInput(s, idle({ moveY: 1, yaw: b.p.yaw, fire: true }))));
    run(r, 0.1);
    r.lose('a0');
    run(r, 0.5);
    const at = [b.p.x, b.p.z];
    const ammo = b.loadout.secondary!.mag;
    run(r, 5);
    expect([b.p.x, b.p.z]).toEqual(at);
    expect(b.loadout.secondary!.mag).toBe(ammo);
    expect(b.gone).toBeFalsy();
    expect(r.has('a0')).toBe(true);
    const away = inbox.get('b0')!.filter((m) => m.t === 'away');
    expect(away).toEqual([{ t: 'away', list: [{ name: '우리0', left: 60 }] }]);

    const from = inbox.get('a0')!.length;
    r.resume('a0');
    const got = inbox.get('a0')!.slice(from);
    expect(got.map((m) => m.t)).toEqual(['start', 'snap', 'stats', 'away']);
    expect(got[0]!.t === 'start' && [got[0]!.m.resume, got[0]!.m.you]).toEqual([true, 1]);
    expect(got[3]).toEqual({ t: 'away', list: [] });
    r.input('a0', [encodeInput(1, idle({ moveY: 1, yaw: b.p.yaw }))]);
    run(r, 0.1);
    expect(last('a0').ack).toBe(1);
  });

  it('60초가 지나면 탈주로 치고 상대가 이긴다', () => {
    const { r, results, last } = room(1, 'tdm');
    r.lose('a0');
    run(r, 59.5);
    expect(results).toEqual([]);
    run(r, 1);
    expect(r.has('a0')).toBe(false);
    expect(last('b0').game.winner).toBe('them');
    expect(results.find((x) => x.key === 'a0')!.r.result).toBe('loss');
  });

  it('기다리는 동안 데스매치에서 죽으면 돌아올 때까지 부활하지 않는다', () => {
    const { r } = room(1, 'tdm');
    const b = r.st.bots[0]!;
    r.lose('a0');
    b.p.alive = false;
    b.p.health = 0;
    b.killedBy = { by: 2, weapon: 'spark', head: false };
    run(r, TDM.respawnDelay + 5);
    expect(b.p.alive).toBe(false);
    r.resume('a0');
    run(r, 0.5);
    expect(b.p.alive).toBe(true);
  });

  it('폭탄을 들고 끊기면 내려놓는다', () => {
    const { r } = room(2, 'bomb');
    while (r.st.phase !== 'live') r.step();
    const key = r.st.bomb.carrier! <= 2 ? `a${r.st.bomb.carrier! - 1}` : `b${r.st.bomb.carrier! - 3}`;
    const who = r.st.bomb.carrier;
    r.lose(key);
    run(r, 2);
    expect(r.st.bomb.status).toBe('dropped');
    expect(r.st.bomb.carrier).not.toBe(who);
  });

  it('입력이 1초 넘게 안 오면 달리던 것을 멈춘다', () => {
    const { r } = room(1, 'tdm');
    const b = r.st.bots[0]!;
    r.input('a0', [encodeInput(1, idle({ moveX: 1, yaw: b.p.yaw }))]);
    run(r, 1.5);
    expect(Math.hypot(b.p.vx, b.p.vz)).toBeLessThan(0.01);
  });

  it('요원을 고르는 중에 끊기면 취소되지 않고, 돌아오면 고르던 창을 다시 받는다', () => {
    const inbox = new Map<string, ServerMsg[]>();
    const r = new MatchRoom('tdm', [{ key: 'a0', name: '가', team: 'us' }, { key: 'b0', name: '나', team: 'them' }], 7, (k, m) => inbox.set(k, [...(inbox.get(k) ?? []), m]));
    r.select(20);
    r.pickAgent('a0', 'lee', false);
    r.lose('a0');
    run(r, 2);
    expect(r.closed).toBe(false);
    r.resume('a0');
    const sel = inbox.get('a0')!.filter((m) => m.t === 'select').at(-1);
    expect(sel?.t === 'select' && sel.m.team[0]!.agent).toBe('lee');
    // 고르는 시간 안에 못 돌아오면 취소한다. 모두 확정했어도 끊긴 사람이 있으면 기다린다
    r.pickAgent('a0', 'lee', true);
    r.pickAgent('b0', 'h', true);
    r.lose('a0');
    run(r, 1);
    expect(r.closed).toBe(false);
    run(r, 20);
    expect(inbox.get('b0')!.at(-1)).toEqual({ t: 'end', why: 'dodge' });
  });
});

describe('요원 선택(§P P-4)', () => {
  function picking(ranked = false) {
    const inbox = new Map<string, ServerMsg[]>();
    const results: { key: string; rank: number | null }[] = [];
    const members = [
      { key: 'a0', name: '가', team: 'us' as const }, { key: 'a1', name: '나', team: 'us' as const },
      { key: 'b0', name: '다', team: 'them' as const }, { key: 'b1', name: '라', team: 'them' as const },
    ];
    const r = new MatchRoom('tdm', members, 7, (key, msg) => inbox.set(key, [...(inbox.get(key) ?? []), msg]), undefined,
      (key, _rec, rank) => results.push({ key, rank }), ranked);
    r.select(2);
    const of = (key: string, t: ServerMsg['t']) => (inbox.get(key) ?? []).filter((m) => m.t === t);
    return { r, of, results };
  }

  it('우리 팀이 고른 것만 보이고, 확정하면 못 바꾸며, 모두 확정하면 바로 시작한다', () => {
    const { r, of } = picking();
    r.pickAgent('a0', 'gangdu', true);
    r.pickAgent('a0', 'h', true);
    const seen = of('a1', 'select').at(-1);
    expect(seen?.t === 'select' && seen.m.team).toEqual([
      { id: 1, name: '가', agent: 'gangdu', locked: true }, { id: 2, name: '나', agent: 'h', locked: false },
    ]);
    // 상대 팀에는 아무것도 가지 않는다
    expect(of('b0', 'select')).toHaveLength(1);
    r.step();
    expect(of('a0', 'start')).toHaveLength(0);
    for (const k of ['a1', 'b0', 'b1']) r.pickAgent(k, 'h', true);
    r.step();
    const start = of('b0', 'start')[0];
    expect(start?.t === 'start' && start.m.roster.map((x) => x.agent)).toEqual(['gangdu', 'h', 'h', 'h']);
    expect(r.st.bots.map((b) => b.agent)).toEqual(['gangdu', 'h', 'h', 'h']);
    expect(r.st.time).toBe(0);
  });

  it('시간이 다 되면 확정하지 않아도 고르던 요원으로 시작한다', () => {
    const { r, of } = picking();
    r.pickAgent('b1', 'gangdu', false);
    for (let i = 0; i < 2 * NET.tickRate - 5; i++) r.step();
    expect(of('b1', 'start')).toHaveLength(0);
    for (let i = 0; i < 10; i++) r.step();
    expect(of('b1', 'start')).toHaveLength(1);
    expect(r.st.bots.at(-1)!.agent).toBe('gangdu');
  });

  it('고르는 중에 나가면 경기가 취소되고, 랭크전이면 나간 사람만 점수가 깎인다', () => {
    const normal = picking();
    normal.r.leave('a0');
    expect(normal.r.closed).toBe(true);
    expect(normal.of('b0', 'end')).toEqual([{ t: 'end', why: 'dodge' }]);
    expect(normal.results).toEqual([]);
    const ranked = picking(true);
    ranked.r.leave('a0');
    expect(ranked.results.map((x) => x.key)).toEqual(['a0']);
    expect(ranked.results[0]!.rank).toBeLessThan(0);
  });
});
