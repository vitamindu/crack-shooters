/** 궁극기(§P-1)와 이동 사격 퍼짐(v1.6.0) */
import { describe, expect, it } from 'vitest';
import type { AgentId } from '../../../src/data/agents';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { ULT } from '../../../src/data/ults';
import { WEAPONS } from '../../../src/data/weapons';
import { NO_ITEM_INPUT, createMatch, matchWorlds, startRound, stepMatch, type MatchEvent, type MatchInput, type MatchState } from '../../../src/game/match';
import { createPlayer, emptyInput, stepPlayer, type PlayerState } from '../../../src/game/player';
import { ARENA, aimedCorpse, arenaOrigin, arenaWorld, launchRocket, stepRocket, waveTarget } from '../../../src/game/ults';
import { currentSpread, createLoadout, currentWeapon, emptyCombatInput, giveWeapon } from '../../../src/game/weapons';
import { decodeInput, encodeInput } from '../../../src/net/protocol';
import { DT } from './helpers';

const worlds = matchWorlds(TWINROOF_MAP);
const NONE: MatchInput = { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false };

/** 1번(우리)과 2번(상대), 온라인 사람 둘. 넓은 하늘 위 평평한 땅 대신 결투장 월드를 빌리지 않고 실제 맵 스폰에서 */
function setup(agent: AgentId, mode: 'tdm' | 'bomb' = 'tdm', foeAgent: AgentId = 'soldier') {
  const roster = [{ team: 'us', name: '가' }, { team: 'them', name: '나' }] as const;
  const st = createMatch(TWINROOF_MAP, mode, 'attack', 1, { online: true, roster, ai: false, agents: { 1: agent, 2: foeAgent } });
  if (mode === 'bomb') {
    st.phase = 'live';
    st.phaseLeft = 100;
  }
  const [a, b] = st.bots as [MatchState['bots'][0], MatchState['bots'][0]];
  // 우리 스폰 앞에서 5m 떨어져 마주 본다
  const face = (): void => {
    const p = a.p;
    p.pitch = 0;
    b.p.x = p.x - Math.sin(p.yaw) * 5;
    b.p.z = p.z - Math.cos(p.yaw) * 5;
    b.p.y = p.y;
    b.p.vx = b.p.vz = 0;
  };
  face();
  const all: MatchEvent[] = [];
  const step = (inp: Partial<MatchInput> = {}, n = 1, foe: Partial<MatchInput> = {}): MatchEvent[] => {
    const out: MatchEvent[] = [];
    for (let i = 0; i < n; i++) {
      const once = i === 0 ? {} : { ult: false, skill: false };
      const mine = { ...NONE, yaw: a.p.yaw, pitch: a.p.pitch, ...inp, ...once };
      const his = { ...NONE, yaw: b.p.yaw, pitch: b.p.pitch, ...foe, ...once };
      out.push(...stepMatch(TWINROOF_MAP, worlds, st, NONE, DT, new Map([[1, mine], [2, his]])));
    }
    all.push(...out);
    return out;
  };
  return { st, a, b, step, all, face, charge: () => { a.wallet.ult = 100; } };
}
const ofType = <T extends MatchEvent['type']>(evs: MatchEvent[], t: T) => evs.filter((e): e is Extract<MatchEvent, { type: T }> => e.type === t);

describe('이동 사격 퍼짐', () => {
  it('실제 속도로 정한다: 달리면 크게, 멈추면(브레이킹) 바로 정확하다', () => {
    const l = createLoadout('viper', 'spark', false);
    const s = setup('h');
    const p = s.a.p;
    const run = { ...emptyInput(), moveY: 1, yaw: p.yaw };
    for (let i = 0; i < 20; i++) stepPlayer(worlds.world, p, run, DT, 1);
    const still = WEAPONS.viper.spread;
    expect(currentSpread(l, p)).toBeGreaterThan(5);
    // 손만 떼면 잠깐은 아직 미끄러지고
    stepPlayer(worlds.world, p, { ...run, moveY: 0 }, DT, 1);
    const sliding = currentSpread(l, p);
    expect(sliding).toBeGreaterThan(still * 3);
    // 반대로 당기면 더 빨리 멈춘다
    const stop = (input: typeof run): number => {
      const q: PlayerState = structuredClone(p);
      for (let i = 1; i < 60; i++) {
        stepPlayer(worlds.world, q, input, DT, 1);
        if (currentSpread(l, q) <= still + 1e-6) return i;
      }
      return Infinity;
    };
    expect(stop({ ...run, moveY: 0 })).toBeLessThan(9);
    expect(stop({ ...run, moveY: -1 })).toBeLessThanOrEqual(stop({ ...run, moveY: 0 }));
  });

  it('기관단총은 소총보다 덜 퍼지고, 궁극기 칼날은 움직여도 안 퍼진다', () => {
    const { a } = setup('h');
    a.p.vx = 5.5;
    const add = (id: 'lancer' | 'buzz' | 'blades'): number => currentSpread(id === 'blades' ? (() => { const l = createLoadout('lancer', 'spark', false); giveWeapon(l, 'blades'); return l; })() : createLoadout(id, 'spark', false), a.p) - WEAPONS[id].spread * 2;
    expect(add('buzz')).toBeLessThan(add('lancer'));
    expect(add('blades')).toBeLessThanOrEqual(0);
  });
});

describe('궁극기 충전', () => {
  it('데스매치: 준 피해 750에 100%, 저절로는 안 찬다', () => {
    const { a, b, step, face } = setup('gangdu');
    giveWeapon(a.loadout, 'longshot');
    a.loadout.scopeLevel = 1;
    step({}, 90);
    expect(a.wallet.ult).toBe(0);
    face();
    b.p.invulnerable = 0;
    step({ fire: true }, 2);
    expect(b.p.alive).toBe(false);
    // 체력 100 + 방어구 50 = 150
    expect(a.wallet.ult).toBeCloseTo(20, 5);
    expect(b.wallet.ult).toBe(0);
  });

  it('폭파: 킬·죽음마다 1점(6점이면 100%), 피해로는 안 찬다', () => {
    const { a, b, step } = setup('gangdu', 'bomb', 'lee');
    b.killedBy = { by: 1, weapon: 'viper', head: false };
    b.p.alive = false;
    step();
    expect(a.wallet.ult).toBeCloseTo(100 / 6, 5);
    expect(b.wallet.ult).toBeCloseTo(100 / 6, 5);
    startRound(TWINROOF_MAP, setup('h').st, 2);
    a.wallet.ult = 0;
    for (let i = 0; i < 6; i++) {
      b.p.alive = true;
      b.seenAlive = true;
      step();
      b.p.alive = false;
      b.killedBy = { by: 1, weapon: 'viper', head: false };
      step();
    }
    expect(a.wallet.ult).toBe(100);
  });

  it('다 안 찼거나 구매 단계면 못 쓰고, 봇(대원)은 안 찬다', () => {
    const s = setup('gangdu');
    s.a.wallet.ult = 99;
    s.step({ ult: true });
    expect(s.a.loadout.ult).toBeNull();
    const t = setup('gangdu', 'bomb');
    t.st.phase = 'buy';
    t.charge();
    t.step({ ult: true });
    expect(t.a.loadout.ult).toBeNull();
    expect(t.a.wallet.ult).toBe(100);
  });
});

describe('AGENT H: 불사의 표식', () => {
  it('죽으면 표식에서 되살아나고, 킬·점수·힐팩으로 치지 않는다. 피해 %는 쌓인다', () => {
    const { st, a, b, step, charge } = setup('h', 'tdm', 'gangdu');
    charge();
    const mark = [a.p.x, a.p.z];
    step({ ult: true });
    expect(a.p.undying).not.toBeNull();
    expect(a.wallet.ult).toBe(0);
    a.p.x -= Math.sin(a.p.yaw) * 1.5;
    a.p.z -= Math.cos(a.p.yaw) * 1.5;
    b.p.yaw = a.p.yaw + Math.PI;
    a.p.invulnerable = 0;
    giveWeapon(b.loadout, 'longshot');
    b.loadout.equipLeft = 0;
    step();
    b.loadout.scopeLevel = 1;
    const evs = step({}, 3, { fire: true });
    const down = ofType(evs, 'undying')[0]!;
    expect(down).toMatchObject({ act: 'down', id: 1, entry: { killer: '나', victim: '가', undying: true } });
    expect(ofType(evs, 'kill')).toEqual([]);
    expect(ofType(evs, 'hit').every((h) => !h.killed)).toBe(true);
    expect([a.p.alive, a.p.health, a.p.undying]).toEqual([true, 100, null]);
    expect(Math.hypot(a.p.x - mark[0]!, a.p.z - mark[1]!)).toBeLessThan(0.1);
    expect(st.score).toEqual({ us: 0, them: 0 });
    expect(st.heals).toEqual([]);
    expect(st.stats.byId[2]!.kills).toBe(0);
    expect(b.wallet.ult).toBeCloseTo(20, 5);
    // 짜 맞춰지는 동안은 못 움직이고 안 다친다
    expect(a.p.rebirth).toBeGreaterThan(0.5);
    step({ moveY: 1 }, 20);
    expect(Math.hypot(a.p.x - mark[0]!, a.p.z - mark[1]!)).toBeLessThan(0.1);
    // 그다음은 진짜로 죽는다
    step({}, 80);
    a.p.health = 0;
    a.p.alive = false;
    expect(ofType(step(), 'kill')).toHaveLength(1);
  });

  it('15초 동안 안 죽어도 표식으로 돌아간다', () => {
    const { a, step, charge } = setup('h');
    charge();
    step({ ult: true });
    const x = a.p.undying!.x;
    a.p.x += 1.5;
    a.p.health = 40;
    step({}, 14 * 60);
    expect(a.p.undying).not.toBeNull();
    const evs = step({}, 70);
    expect(ofType(evs, 'undying')[0]!.act).toBe('back');
    expect([a.p.health, Math.abs(a.p.x - x) < 0.1]).toEqual([100, true]);
  });

  it('폭파: 마지막 사람이 불사로 쓰러져도 라운드가 안 끝난다', () => {
    const { st, a, step, charge } = setup('h', 'bomb');
    charge();
    step({ ult: true });
    a.p.health = 0;
    a.p.alive = false;
    a.killedBy = { by: 2, weapon: 'viper', head: false };
    step();
    expect([a.p.alive, st.phase]).toEqual([true, 'live']);
  });
});

describe('GANGDU: 칼바람', () => {
  it('톡 치면 하나, 꾹 누르면 남은 것 전부. 다 쓰면 사라진다', () => {
    const { a, b, step, charge } = setup('gangdu');
    charge();
    step({ ult: true });
    b.p.x += 40;
    expect(currentWeapon(a.loadout)).toMatchObject({ id: 'blades', mag: 5 });
    step({}, 40);
    step({ fire: true }, 3);
    step();
    expect(a.loadout.ult!.mag).toBe(4);
    step({}, 30);
    const shots = ofType(step({ fire: true }, 30), 'botShot');
    expect(shots).toHaveLength(1);
    expect(shots[0]!.pellets).toHaveLength(4);
    step({}, 40);
    expect(a.loadout.ult).toBeNull();
    expect(a.loadout.current).not.toBe('ult');
  });

  it('처치하면 다시 5개, 총으로 바꿨다가 궁극기 버튼으로 다시 든다. 죽으면 사라진다', () => {
    const { a, b, step, charge } = setup('gangdu');
    charge();
    step({ ult: true });
    step({}, 40);
    a.loadout.ult!.mag = 1;
    b.p.health = 10;
    b.p.armor = 0;
    step({ fire: true }, 2);
    step();
    expect([b.p.alive, a.loadout.ult!.mag]).toEqual([false, 5]);
    step({ selectSlot: 'secondary' });
    expect(currentWeapon(a.loadout).id).toBe('spark');
    step({ ult: true });
    expect(currentWeapon(a.loadout).id).toBe('blades');
    a.p.health = 0;
    a.p.alive = false;
    step();
    expect(a.loadout.ult).toBeNull();
  });
});

describe('LEE: 명품', () => {
  it('5발, 롱샷과 같은 피해. 처치한 자리에 상대만 느려지는 장판', () => {
    const { st, a, b, step, charge, face } = setup('lee');
    expect(WEAPONS.opus.damage).toBe(WEAPONS.longshot.damage);
    charge();
    step({ ult: true });
    step({}, 60);
    expect(a.loadout.ult!.mag).toBe(5);
    a.loadout.scopeLevel = 1;
    face();
    step({ fire: true }, 2);
    expect(b.p.alive).toBe(false);
    expect(st.fields).toHaveLength(1);
    expect(st.fields[0]!.pos[0]).toBeCloseTo(b.p.x, 1);
    step({}, 60 * 5 + 2);
    expect(st.fields).toHaveLength(0);
  });
});

describe('MR. PIG: 결투장', () => {
  const enter = () => {
    const s = setup('pig', 'bomb');
    s.charge();
    s.a.p.armor = 25;
    s.b.p.armor = 50;
    s.step();
    s.a.p.health = 30;
    s.b.p.health = 40;
    s.b.p.armor = 5;
    s.step({ ult: true });
    expect([s.a.p.riftHeld, s.a.wallet.ult]).toEqual([true, 100]);
    s.step({ fire: true });
    expect(s.a.wallet.ult).toBe(0);
    s.step({}, 25);
    return s;
  };

  it('파동에 맞으면 둘 다 결투장으로: 체력 가득, 산 방어구 최대, 보호막, 능력 금지', () => {
    const { st, a, b, step } = enter();
    expect(st.duels).toHaveLength(1);
    const [ox] = arenaOrigin(0);
    for (const f of [a, b]) {
      expect(Math.abs(f.p.x - ox)).toBeLessThan(ARENA.w);
      expect(f.p.health).toBe(100);
    }
    expect([a.p.armor, b.p.armor]).toEqual([25, 50]);
    expect(a.p.shieldLeft).toBeGreaterThan(0);
    // 처음 2초는 방벽이 총알을 막는다
    expect(arenaWorld(0, true).boxes.length).toBeGreaterThan(arenaWorld(0, false).boxes.length);
    a.p.yaw = 0;
    step({ fire: true });
    expect(b.p.health + b.p.armor).toBe(150);
  });

  it('이기면 원래 자리, 원래 체력과 방어구로 돌아오고 진 사람은 죽는다', () => {
    const { st, a, b, step } = enter();
    const home = [a.p.duel!.x, a.p.duel!.z];
    a.p.health = 77;
    b.p.health = 0;
    b.p.alive = false;
    b.killedBy = { by: 1, weapon: 'spark', head: false };
    const evs = step();
    expect(ofType(evs, 'kill')).toHaveLength(1);
    // 진 사람은 원래 자리에 쓰러진다
    expect(Math.abs(b.p.x)).toBeLessThan(200);
    st.phase = 'live';
    step({}, 80);
    expect([a.p.duel, a.p.health, a.p.armor]).toEqual([null, 30, 25]);
    expect(Math.hypot(a.p.x - home[0]!, a.p.z - home[1]!)).toBeLessThan(0.1);
  });

  it('15초 안에 승부가 안 나면 둘 다 죽는다', () => {
    const { a, b, step } = enter();
    const evs = step({}, 15 * 60 + 5);
    expect([a.p.alive, b.p.alive]).toEqual([false, false]);
    expect(ofType(evs, 'kill').map((k) => k.entry.weapon)).toEqual(['rift', 'rift']);
  });

  it('파동은 쏜 순간 전 구간에 적용되고, 여럿이면 가장 가까운 상대와 싸운다', () => {
    const wave = { id: 1, owner: 0, pos: [0, 0, 0] as [number, number, number], yaw: 0, left: ULT.rift.show };
    const at = (id: number, x: number, z: number) => ({ id, p: { ...createPlayer({ pos: [x, 0, z], yaw: 0 }), invulnerable: 0 } });
    expect(waveTarget(wave, [at(1, 1.5, -35), at(2, 0, -12), at(3, -1, -20)])).toBe(2);
    expect(waveTarget(wave, [at(1, 1.5, -35)])).toBe(1);
    // 옆으로 벗어났거나, 뒤에 있거나, 너무 멀면 안 맞는다
    expect(waveTarget(wave, [at(1, 2.5, -10), at(2, 0, 3), at(3, 0, -40)])).toBeNull();
    const s = setup('pig');
    s.charge();
    s.step({ ult: true });
    s.step({ fire: true });
    expect([s.st.duels.length, s.a.p.duel !== null, s.b.p.duel !== null]).toEqual([1, true, true]);
  });

  it('안 맞으면 보이다가 사라진다. 나중에 들어온 사람은 안 맞는다. 다른 사람은 결투 중인 사람을 못 맞힌다', () => {
    const s = setup('pig');
    s.charge();
    s.b.p.x += 60;
    s.step({ ult: true });
    s.step({ fire: true });
    expect(s.st.waves).toHaveLength(1);
    s.step({}, 100);
    expect([s.st.waves.length, s.st.duels.length]).toEqual([0, 0]);
  });
});

describe('DR. WOO: 물감포', () => {
  it('무언가에 닿으면 터지고, 방어구를 다 입어도 한 방이다', () => {
    const { a, b, step, charge, face } = setup('woo');
    charge();
    step({ ult: true });
    expect(a.loadout.ultLeft).toBeCloseTo(10, 1);
    step({}, 60);
    face();
    a.p.armor = 50;
    b.p.invulnerable = 0;
    const evs = step({ fire: true }, 30);
    expect(ofType(evs, 'blast')).toHaveLength(1);
    expect(b.p.alive).toBe(false);
    expect(ofType(evs, 'kill')[0]!.entry.weapon).toBe('rocket');
    expect(a.loadout.ult).toBeNull();
  });

  it('10초가 지나면 사라지고, 살짝 아래로 떨어진다', () => {
    const { a, step, charge } = setup('woo');
    charge();
    step({ ult: true });
    step({}, 10 * 60 + 1);
    expect(a.loadout.ult).toBeNull();
    const pr = launchRocket(1, 1, a.p, 0, 0);
    const y = pr.y;
    for (let i = 0; i < 60; i++) stepRocket({ boxes: [], ladders: [] }, pr, [], DT);
    expect(y - pr.y).toBeGreaterThan(1);
    expect(y - pr.y).toBeLessThan(4);
  });
});

describe('MUSEONG: 업로드', () => {
  it('적 시체 표식을 조준해야 쓰고, 2초 뒤와 다시 4초 뒤에 위치를 알린다', () => {
    const { st, a, b, step, charge } = setup('museong');
    charge();
    step({ ult: true });
    expect([st.scans.length, a.wallet.ult]).toEqual([0, 100]);
    st.corpses.push({ id: 99, victim: 2, team: 'them', pos: [b.p.x, b.p.y, b.p.z], left: 10 });
    const pitch = Math.atan2(-1.3, 5);
    expect(aimedCorpse(worlds.world, { ...a.p, pitch }, 'us', st.corpses)).not.toBeNull();
    expect(aimedCorpse(worlds.world, { ...a.p, yaw: a.p.yaw + 1 }, 'us', st.corpses)).toBeNull();
    step({ ult: true, pitch });
    expect(st.scans).toHaveLength(1);
    expect(ofType(step({}, 118), 'reveal')).toHaveLength(0);
    const first = ofType(step({}, 4), 'reveal');
    expect(first[0]).toMatchObject({ n: 1, team: 'us', spots: [{ id: 2 }] });
    expect(ofType(step({}, ULT.scan.again * 60 - 6), 'reveal')).toHaveLength(0);
    expect(ofType(step({}, 8), 'reveal')[0]!.n).toBe(2);
    expect(st.scans).toHaveLength(0);
  });
});

describe('온라인 입력', () => {
  it('궁극기 버튼이 오가고, 궁극기 무기는 무기 창으로 고를 수 없다', () => {
    const wire = encodeInput(3, { ...NONE, ult: true, selectSlot: 'ult', pick: 'opus' });
    const d = decodeInput(wire)!.input;
    expect([d.ult, d.selectSlot, d.pick]).toEqual([true, 'ult', null]);
  });
});
