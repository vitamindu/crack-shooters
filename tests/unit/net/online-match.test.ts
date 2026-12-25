/** 온라인 경기 클라이언트(NetMatch): 위치 보정을 화면에서 녹이기, 입력 묶어 보내기(v0.10.2) */
import { describe, expect, it } from 'vitest';
import { MatchRoom } from '../../../server/src/room';
import type { AgentId } from '../../../src/data/agents';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { matchWorlds, type MatchEvent } from '../../../src/game/match';
import { currentWeapon, giveWeapon } from '../../../src/game/weapons';
import { CORRECTION, NetMatch } from '../../../src/net/online-match';
import type { MatchStartInfo, NetInput, ServerMsg, Snapshot } from '../../../src/net/protocol';

function idle(): Omit<NetInput, 'pick'> {
  return {
    moveX: 0, moveY: 0, yaw: 0, pitch: 0, jump: false, crouch: false, fire: false, reload: false, switchWeapon: false,
    selectSlot: null, scope: false, throwHeld: false, selectThrow: null, bombHeld: false,
    buy: null, sell: null, drop: false, dropBomb: false, pickup: false,
  };
}

function setup() {
  const inbox: ServerMsg[] = [];
  const r = new MatchRoom('tdm', [{ key: 'a', name: '나', team: 'us' }, { key: 'b', name: '너', team: 'them' }], 3, (k, m) => {
    if (k === 'a') inbox.push(m);
  }, TWINROOF_MAP, () => undefined);
  r.start();
  const start = inbox.find((m) => m.t === 'start') as { t: 'start'; m: MatchStartInfo };
  const net = new NetMatch(TWINROOF_MAP, matchWorlds(TWINROOF_MAP), start.m);
  const lastSnap = (): Snapshot => (inbox.filter((m) => m.t === 'snap').at(-1) as { t: 'snap'; s: Snapshot }).s;
  return { r, net, lastSnap };
}

describe('NetMatch', () => {
  it('되살아난 상대는 죽은 자리에서 일어서지 않고 바로 스폰에 나타난다(O-3)', () => {
    const { r, net, lastSnap } = setup();
    const foe = () => net.st.bots.find((b) => b.team === 'them')!;
    const real = () => r.st.bots.find((b) => b.team === 'them')!;
    let t = 0;
    const go = (n: number): void => {
      for (let i = 0; i < n; i++) {
        r.step();
        t += 1 / 60;
        if (i % 2 === 1) net.applySnap(lastSnap(), t);
        net.interpolate(t);
      }
    };
    go(20);
    // 가운데로 옮겨 놓고 죽인다
    real().p.x = 3;
    real().p.z = 0;
    go(20);
    real().p.alive = false;
    real().p.health = 0;
    // 부활 대기 3초를 지나 4초까지
    let stoodAtCorpse = 0;
    for (let i = 0; i < 120; i++) {
      go(2);
      if (foe().p.alive && Math.hypot(foe().p.x - 3, foe().p.z) < 5) stoodAtCorpse++;
    }
    expect(foe().p.alive).toBe(true);
    expect(stoodAtCorpse).toBe(0);
  });

  it('상대·아군이 총을 바꾸면 꺼내는 시간이 지나 새 총이 화면에 나온다(관전 총 어긋남)', () => {
    const { r, net, lastSnap } = setup();
    const real = r.st.bots.find((b) => b.team === 'them')!;
    const shown = net.st.bots.find((b) => b.team === 'them')!;
    let t = 0;
    const go = (n: number): void => {
      for (let i = 0; i < n; i++) {
        r.step();
        t += 1 / 60;
        if (i % 2 === 1) net.applySnap(lastSnap(), t);
        net.interpolate(t);
      }
    };
    go(20);
    for (const id of ['longshot', 'hammer', 'viper'] as const) {
      giveWeapon(real.loadout, id);
      go(75);
      expect(currentWeapon(shown.loadout).id).toBe(id);
      // equipLeft가 남아 있으면 1인칭 화면은 이전 총을 계속 보여 준다(viewmodel.ts lowering)
      expect(shown.loadout.equipLeft).toBe(0);
    }
  });

  it('서버가 내 위치를 조금 고치면 화면 보정 값으로 받아 천천히 0으로 녹인다', () => {
    const { r, net, lastSnap } = setup();
    r.step();
    r.step();
    net.applySnap(lastSnap(), 0);
    // 예측이 서버보다 0.5m 앞서 있었다고 치자
    net.st.player.x += 0.5;
    r.step();
    r.step();
    net.applySnap(lastSnap(), 0.033);
    const c = net.correction(0);
    expect(c.x).toBeCloseTo(0.5, 2);
    const later = net.correction(CORRECTION.smooth * 5);
    expect(Math.abs(later.x)).toBeLessThan(0.01);
  });

  it('멀리 어긋나면(순간이동·부활) 보정 없이 바로 옮긴다', () => {
    const { r, net, lastSnap } = setup();
    r.step();
    r.step();
    net.applySnap(lastSnap(), 0);
    net.st.player.x += CORRECTION.snap + 1;
    r.step();
    r.step();
    net.applySnap(lastSnap(), 0.033);
    expect(net.correction(0).x).toBe(0);
  });

  it('죽어 있을 때 무기 선택 창에서 고르면 서버까지 가서 그 총을 들고 부활한다(D2-13)', () => {
    const { r, net, lastSnap } = setup();
    const real = r.st.bots.find((b) => b.team === 'us')!;
    let t = 0;
    const go = (n: number): void => {
      for (let i = 0; i < n; i++) {
        net.tick(idle());
        r.input('a', net.takeOutbox(2));
        r.step();
        t += 1 / 60;
        if (i % 2 === 1) net.applySnap(lastSnap(), t);
      }
    };
    go(20);
    real.p.alive = false;
    real.p.health = 0;
    go(20);
    expect(net.st.player.alive).toBe(false);
    net.pick = 'viper';
    go(240);
    expect(net.st.player.alive).toBe(true);
    expect(currentWeapon(net.st.loadout).id).toBe('viper');
  });

  it('입력은 2틱씩 묶어서 보낸다', () => {
    const { net } = setup();
    net.tick(idle());
    expect(net.takeOutbox(2)).toHaveLength(0);
    net.tick(idle());
    expect(net.takeOutbox(2)).toHaveLength(2);
  });
});

describe('온라인 대쉬(§P P-7)', () => {
  it('예측과 서버가 같은 자리로 가고, 상대에게는 소리용 이벤트가 간다', () => {
    const inbox: Record<string, ServerMsg[]> = { a: [], b: [] };
    const r = new MatchRoom('tdm', [{ key: 'a', name: '나', team: 'us' }, { key: 'b', name: '너', team: 'them' }], 3, (k, m) => void inbox[k]!.push(m), TWINROOF_MAP);
    r.select(9);
    r.pickAgent('a', 'gangdu', true);
    r.pickAgent('b', 'h', true);
    r.step();
    const start = inbox.a!.find((m) => m.t === 'start') as { t: 'start'; m: MatchStartInfo };
    const net = new NetMatch(TWINROOF_MAP, matchWorlds(TWINROOF_MAP), start.m);
    const snaps = () => inbox.a!.filter((m) => m.t === 'snap') as { t: 'snap'; s: Snapshot }[];
    net.applySnap(snaps().at(-1)!.s, 0);
    const yaw = net.st.player.yaw;
    const mine: string[] = [];
    for (let i = 0; i < 24; i++) {
      mine.push(...net.tick({ ...idle(), yaw, skill: i === 2 }).map((e) => e.type));
      r.input('a', net.takeOutbox());
      r.step();
    }
    const real = r.st.bots.find((b) => b.id === net.myId)!.p;
    expect(mine.filter((t) => t === 'dash')).toHaveLength(1);
    expect(real.dashReady).toBe(false);
    expect(net.st.player.x).toBeCloseTo(real.x, 2);
    expect(net.st.player.z).toBeCloseTo(real.z, 2);
    // 스냅샷으로 맞춘 뒤에도 그대로
    net.applySnap(snaps().at(-1)!.s, 0.4);
    expect([net.st.player.dashReady, net.st.player.dashLeft]).toEqual([false, 0]);
    const events = (k: string) => inbox[k]!.flatMap((m) => (m.t === 'snap' ? m.s.events : [])).filter((e) => e.type === 'dash');
    expect([events('a').length, events('b').length]).toEqual([0, 1]);
  });
});

describe('온라인 앵커(§P P-8)', () => {
  it('예측과 서버가 같이 이동하고, 상대 화면에서는 미끄러지지 않고 옮겨지며, 부서진 것도 전해진다', () => {
    const inbox: Record<string, ServerMsg[]> = { a: [], b: [] };
    const r = new MatchRoom('tdm', [{ key: 'a', name: '나', team: 'us' }, { key: 'b', name: '너', team: 'them' }], 3, (k, m) => void inbox[k]!.push(m), TWINROOF_MAP);
    r.select(9);
    r.pickAgent('a', 'lee', true);
    r.pickAgent('b', 'h', true);
    r.step();
    const netOf = (k: string) => new NetMatch(TWINROOF_MAP, matchWorlds(TWINROOF_MAP), (inbox[k]!.find((m) => m.t === 'start') as { t: 'start'; m: MatchStartInfo }).m);
    const [a, b] = [netOf('a'), netOf('b')];
    const last = (k: string) => (inbox[k]!.filter((m) => m.t === 'snap').at(-1) as { t: 'snap'; s: Snapshot }).s;
    let t = 0;
    let yaw = 0;
    const mine: string[] = [];
    const seen: string[] = [];
    const path: number[][] = [];
    const real = () => r.st.bots.find((x) => x.id === a.myId)!.p;
    const shown = () => b.st.bots[0]!.p;
    const go = (n: number, inp: Partial<ReturnType<typeof idle>> & { skill?: boolean } = {}): void => {
      for (let i = 0; i < n; i++) {
        mine.push(...a.tick({ ...idle(), yaw, ...inp }).flatMap((e) => (e.type === 'anchor' ? [e.act] : [])));
        r.input('a', a.takeOutbox());
        r.step();
        t += 1 / 60;
        a.applySnap(last('a'), t);
        b.applySnap(last('b'), t);
        b.interpolate(t);
        path.push([shown().x, shown().z]);
        seen.push(...b.takeEvents().flatMap((e) => (e.type === 'anchor' ? [e.act] : e.type === 'anchorHit' ? ['hit'] : [])));
      }
    };
    a.applySnap(last('a'), 0);
    yaw = a.st.player.yaw;
    go(1, { skill: true });
    go(5);
    expect(a.st.player.anchorHeld).toBe(true);
    expect(shown().anchor).toBeNull();
    go(1, { skill: true, pitch: -0.6 });
    go(140, { moveY: 1 });
    const away = [real().x, real().z];
    expect(shown().anchor).not.toBeNull();
    go(1, { skill: true });
    go(40);
    expect(mine).toEqual(['place', 'teleport']);
    expect([...new Set(seen)]).toEqual(['place', 'teleport']);
    expect(Math.hypot(real().x - away[0]!, real().z - away[1]!)).toBeGreaterThan(5);
    expect(a.st.player.x).toBeCloseTo(real().x, 2);
    expect(shown().x).toBeCloseTo(real().x, 1);
    // 옛 자리와 앵커 사이에 그려진 순간이 없다: 한 번에 건너뛴다
    const jumps = path.slice(1).map((p, i) => Math.hypot(p[0]! - path[i]![0]!, p[1]! - path[i]![1]!)).filter((d) => d > 1);
    expect(jumps.filter((d) => d < 100)).toHaveLength(1);
    // 서버에서 부서지면 두 화면 모두에서 사라지고, 주인은 기다리는 시간을 안다
    real().anchor = null;
    real().anchorCool = 30;
    go(4);
    expect([shown().anchor, a.st.player.anchor]).toEqual([null, null]);
    expect(a.st.player.anchorCool).toBeGreaterThan(29);
  });
});

describe('온라인 보호막·화염병(§P P-9·P-10)', () => {
  it('누른 화면에 바로 나타나고, 상대에게도 보이며, 막은 것과 불 피해가 전해진다', () => {
    const inbox: Record<string, ServerMsg[]> = { a: [], b: [] };
    const r = new MatchRoom('tdm', [{ key: 'a', name: '나', team: 'us' }, { key: 'b', name: '너', team: 'them' }], 3, (k, m) => void inbox[k]!.push(m), TWINROOF_MAP);
    r.select(9);
    r.pickAgent('a', 'pig', true);
    r.pickAgent('b', 'woo', true);
    r.step();
    const nets = Object.fromEntries(['a', 'b'].map((k) => [k, new NetMatch(TWINROOF_MAP, matchWorlds(TWINROOF_MAP), (inbox[k]!.find((m) => m.t === 'start') as { t: 'start'; m: MatchStartInfo }).m)])) as Record<'a' | 'b', NetMatch>;
    const real = (k: 'a' | 'b') => r.st.bots.find((x) => x.id === nets[k].myId)!.p;
    const seen: Record<'a' | 'b', MatchEvent[]> = { a: [], b: [] };
    const go = (n: number, inp: Partial<Record<'a' | 'b', object>> = {}): void => {
      for (let i = 0; i < n; i++) {
        for (const k of ['a', 'b'] as const) {
          seen[k].push(...nets[k].tick({ ...idle(), yaw: nets[k].st.player.yaw, ...inp[k] }));
          r.input(k, nets[k].takeOutbox());
        }
        r.step();
        for (const k of ['a', 'b'] as const) {
          // 새로 온 것만 한 번씩
          for (const m of inbox[k]!.splice(0)) if (m.t === 'snap') nets[k].applySnap(m.s, m.s.time);
          seen[k].push(...nets[k].takeEvents());
        }
      }
    };
    const count = (k: 'a' | 'b', f: (e: MatchEvent) => boolean) => seen[k].filter(f).length;
    go(2);
    r.st.phase = 'live';
    go(1, { a: { skill: true } });
    go(4);
    expect(nets.a.st.player.shieldLeft).toBeGreaterThan(9);
    expect(nets.b.st.bots[0]!.p.shieldLeft).toBeGreaterThan(0);
    for (const k of ['a', 'b'] as const) expect(count(k, (e) => e.type === 'shield' && e.act === 'on')).toBe(1);

    // b가 발밑에 던진다. 둘 다 불 속: a는 첫 불길을 막고 그다음부터 탄다, b는 회복한다
    real('b').health = 40;
    go(1, { b: { skill: true } });
    go(4);
    expect(nets.b.st.player.molotovHeld).toBe(true);
    go(1, { b: { skill: true, pitch: -1.4 } });
    go(40);
    expect(count('b', (e) => e.type === 'throw')).toBe(1);
    for (const k of ['a', 'b'] as const) expect([nets[k].st.fires.length, count(k, (e) => e.type === 'ignite')]).toEqual([1, 1]);
    expect(nets.b.st.fires[0]!.owner).toBe(0);
    const [x, y, z] = r.st.fires[0]!.pos;
    Object.assign(real('a'), { x, y, z, invulnerable: 0, armor: 0 });
    Object.assign(real('b'), { x, y, z });
    go(60);
    for (const k of ['a', 'b'] as const) expect(count(k, (e) => e.type === 'shield' && e.act === 'block')).toBe(1);
    expect(nets.a.st.player.shieldLeft).toBe(0);
    expect(real('a').health).toBeLessThan(100);
    expect(count('b', (e) => e.type === 'hit' && e.source === 'fire' && e.damage > 0)).toBeGreaterThan(1);
    expect(nets.b.st.player.health).toBeGreaterThan(45);
  });
});

describe('온라인 트랩(§P P-11)', () => {
  it('상대에게는 가까이에서만 전해지고, 걸림·뇌진탕·부서짐이 두 화면에 맞게 전해진다', () => {
    const inbox: Record<string, ServerMsg[]> = { a: [], b: [] };
    const r = new MatchRoom('tdm', [{ key: 'a', name: '나', team: 'us' }, { key: 'b', name: '너', team: 'them' }], 3, (k, m) => void inbox[k]!.push(m), TWINROOF_MAP);
    r.select(9);
    // 트랩 주인은 b: b의 화면에서는 팀이 뒤집힌다
    r.pickAgent('a', 'h', true);
    r.pickAgent('b', 'museong', true);
    r.step();
    const nets = Object.fromEntries(['a', 'b'].map((k) => [k, new NetMatch(TWINROOF_MAP, matchWorlds(TWINROOF_MAP), (inbox[k]!.find((m) => m.t === 'start') as { t: 'start'; m: MatchStartInfo }).m)])) as Record<'a' | 'b', NetMatch>;
    const real = (k: 'a' | 'b') => r.st.bots.find((x) => x.id === nets[k].myId)!.p;
    const seen: Record<'a' | 'b', string[]> = { a: [], b: [] };
    const go = (n: number, inp: Partial<Record<'a' | 'b', object>> = {}): void => {
      for (let i = 0; i < n; i++) {
        const note = (k: 'a' | 'b', es: MatchEvent[]) => void seen[k].push(...es.flatMap((e) => (e.type === 'trap' ? [`${e.act} ${e.id === 0 ? '내것' : '상대것'}${e.victim === 0 ? ' 내가' : ''}`] : [])));
        for (const k of ['a', 'b'] as const) {
          note(k, nets[k].tick({ ...idle(), yaw: nets[k].st.player.yaw, ...inp[k] }));
          r.input(k, nets[k].takeOutbox());
        }
        r.step();
        for (const k of ['a', 'b'] as const) {
          for (const m of inbox[k]!.splice(0)) if (m.t === 'snap') nets[k].applySnap(m.s, m.s.time);
          note(k, nets[k].takeEvents());
        }
      }
    };
    go(2);
    r.st.phase = 'live';
    // 양옆이 벽인 길
    Object.assign(real('b'), { x: 10.5, y: 0, z: -4.75 });
    Object.assign(real('a'), { x: 20, y: 0, z: -4.75, invulnerable: 0 });
    go(4);
    const aim = { yaw: 0, pitch: -0.35 };
    go(1, { b: { ...aim, skill: true } });
    go(4, { b: aim });
    expect(nets.b.st.player.trapHeld).toBe(true);
    go(1, { b: { ...aim, skill: true } });
    go(4);
    expect([real('b').traps.length, nets.b.st.player.traps.length, nets.b.st.player.trapsLeft]).toEqual([1, 1, 1]);
    // 멀리 있는 상대는 모른다. 가까이 오면 안다
    const foeTraps = () => nets.a.st.bots[0]!.p.traps.length;
    expect(foeTraps()).toBe(0);
    real('a').x = 13;
    go(4);
    expect(foeTraps()).toBe(1);
    expect(seen).toEqual({ a: [], b: ['place 내것'] });

    Object.assign(real('a'), { x: 10.5, z: -6 });
    go(4);
    expect(nets.a.st.player.snare).toMatchObject({ owner: nets.a.st.bots[0]!.id });
    expect(nets.b.st.bots[0]!.p.snare).toMatchObject({ owner: 0 });
    // 달려도 그 자리에서 못 움직이고, 예측과 서버가 같은 자리다
    go(40, { a: { yaw: -Math.PI / 2, moveY: 1 } });
    expect(real('a').x).toBeCloseTo(10.5, 2);
    expect(nets.a.st.player.x).toBeCloseTo(real('a').x, 2);
    go(60);
    expect(nets.a.st.player.concuss).toBeGreaterThan(2);
    expect(nets.b.st.bots[0]!.p.snare).toBeNull();
    expect(seen).toEqual({
      a: ['catch 상대것 내가', 'concuss 상대것 내가'],
      b: ['place 내것', 'catch 내것', 'concuss 내것'],
    });
  });
});

describe('온라인 궁극기(§P-1)', () => {
  function duo(agentA: AgentId, agentB: AgentId) {
    const inbox: Record<string, ServerMsg[]> = { a: [], b: [] };
    const r = new MatchRoom('tdm', [{ key: 'a', name: '나', team: 'us' }, { key: 'b', name: '너', team: 'them' }], 3, (k, m) => void inbox[k]!.push(m), TWINROOF_MAP);
    r.select(9);
    r.pickAgent('a', agentA, true);
    r.pickAgent('b', agentB, true);
    r.step();
    const nets = Object.fromEntries(['a', 'b'].map((k) => [k, new NetMatch(TWINROOF_MAP, matchWorlds(TWINROOF_MAP), (inbox[k]!.find((m) => m.t === 'start') as { t: 'start'; m: MatchStartInfo }).m)])) as Record<'a' | 'b', NetMatch>;
    const bot = (k: 'a' | 'b') => r.st.bots.find((x) => x.id === nets[k].myId)!;
    const seen: Record<'a' | 'b', MatchEvent[]> = { a: [], b: [] };
    const go = (n: number, inp: Partial<Record<'a' | 'b', object>> = {}): void => {
      for (let i = 0; i < n; i++) {
        for (const k of ['a', 'b'] as const) {
          seen[k].push(...nets[k].tick({ ...idle(), yaw: nets[k].st.player.yaw, ...inp[k] }));
          r.input(k, nets[k].takeOutbox());
        }
        r.step();
        for (const k of ['a', 'b'] as const) {
          for (const m of inbox[k]!.splice(0)) if (m.t === 'snap') nets[k].applySnap(m.s, m.s.time);
          seen[k].push(...nets[k].takeEvents());
        }
      }
    };
    go(2);
    r.st.phase = 'live';
    // 트인 길에 마주 선다
    Object.assign(bot('a').p, { x: 10.5, y: 0, z: -4.75, yaw: 0, invulnerable: 0 });
    Object.assign(bot('b').p, { x: 10.5, y: 0, z: -7, invulnerable: 0 });
    bot('a').wallet.ult = 100;
    go(4);
    return { r, nets, bot, seen, go };
  }

  it('불사: 표식이 상대에게도 보이고, 쓰러지면 제자리로 돌아오며 점수 없이 킬로그만 남는다', () => {
    const { r, nets, bot, seen, go } = duo('h', 'h');
    go(1, { a: { ult: true } });
    go(4);
    expect(nets.a.st.player.undying?.left).toBeGreaterThan(14);
    expect(nets.a.st.wallet.ult).toBe(0);
    expect(nets.b.st.bots[0]!.p.undying).toMatchObject({ x: bot('a').p.undying!.x, z: bot('a').p.undying!.z });
    expect(seen.a.filter((e) => e.type === 'ult')).toHaveLength(1);
    expect(seen.b.filter((e) => e.type === 'ult')).toHaveLength(1);

    const home = { x: bot('a').p.x, z: bot('a').p.z };
    Object.assign(bot('a').p, { x: 12, health: 0, alive: false });
    bot('a').killedBy = { by: bot('b').id, weapon: 'viper', head: false };
    go(6);
    expect(bot('a').p.alive).toBe(true);
    expect(nets.a.st.player.x).toBeCloseTo(home.x, 2);
    expect(nets.a.st.player.undying).toBeNull();
    expect(nets.b.st.bots[0]!.p.rebirth).toBeGreaterThan(0);
    expect([r.st.score.us, r.st.score.them]).toEqual([0, 0]);
    for (const [k, team] of [['a', 'us'], ['b', 'them']] as const) {
      const downs = seen[k].flatMap((e) => (e.type === 'undying' && e.act === 'down' ? [e.entry] : []));
      expect(downs).toHaveLength(1);
      expect(downs[0]).toMatchObject({ undying: true, victimTeam: team, weapon: 'viper' });
      // 킬로 세지 않으니 킬 이벤트(배너·소리)도 없다
      expect(seen[k].some((e) => e.type === 'kill')).toBe(false);
    }
  });

  it('결투: 두 사람이 같은 결투장에 가고, 예측과 서버가 같은 자리에 있으며, 끝나면 원래 자리로 돌아온다', () => {
    const { nets, bot, go } = duo('pig', 'h');
    const home = { a: { ...bot('a').p }, b: { ...bot('b').p } };
    go(1, { a: { ult: true } });
    go(4);
    expect(nets.a.st.player.riftHeld).toBe(true);
    go(1, { a: { fire: true } });
    go(30);
    for (const k of ['a', 'b'] as const) {
      expect(nets[k].st.player.duel).not.toBeNull();
      expect(nets[k].st.player.duel!.foe).toBe(nets[k].st.bots[0]!.id);
      expect(nets[k].st.bots[0]!.p.duel?.slot).toBe(nets[k].st.player.duel!.slot);
      expect(nets[k].st.duels).toHaveLength(1);
    }
    go(60, { a: { moveX: 1 }, b: { moveX: 1 } });
    for (const k of ['a', 'b'] as const) {
      expect(nets[k].st.player.x).toBeCloseTo(bot(k).p.x, 2);
      expect(nets[k].st.player.z).toBeCloseTo(bot(k).p.z, 2);
    }
    Object.assign(bot('b').p, { health: 0, alive: false });
    bot('b').killedBy = { by: bot('a').id, weapon: 'viper', head: false };
    go(120);
    expect(nets.a.st.player.duel).toBeNull();
    expect(nets.a.st.player.x).toBeCloseTo(home.a.x, 1);
    expect(nets.a.st.player.z).toBeCloseTo(home.a.z, 1);
  });

  it('위치 추출: 시체 표식은 MUSEONG에게만, 드러난 위치는 그 팀에게만 전해지고 업로드는 모두가 안다', () => {
    const { r, nets, bot, seen, go } = duo('museong', 'museong');
    r.st.corpses.push({ id: 900, victim: bot('b').id, team: bot('b').team, pos: [10.5, 0, -7], left: 10 });
    go(4);
    expect(nets.a.st.corpses).toHaveLength(1);
    // 자기 팀이 쓰러진 자리는 안 보인다
    expect(nets.b.st.corpses).toHaveLength(0);
    const p = nets.a.st.player;
    const pitch = -Math.atan2(1.6, Math.abs(p.z + 7));
    go(1, { a: { yaw: 0, pitch, ult: true } });
    go(4, { a: { yaw: 0, pitch } });
    expect(nets.a.st.scans).toHaveLength(1);
    expect(nets.b.st.scans[0]!.team).toBe('them');
    go(130);
    expect(seen.a.filter((e) => e.type === 'reveal')).toHaveLength(1);
    expect(seen.b.filter((e) => e.type === 'reveal')).toHaveLength(0);
    go(240);
    expect(seen.a.filter((e) => e.type === 'reveal')).toHaveLength(2);
  });
});
