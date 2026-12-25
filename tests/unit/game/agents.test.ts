import { describe, expect, it } from 'vitest';
import { AGENTS } from '../../../src/data/agents';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { NO_ITEM_INPUT, createMatch, dashInput, matchWorlds, startRound, stepMatch, type MatchEvent, type MatchInput } from '../../../src/game/match';
import { createPlayer, damagePlayer, emptyInput, eyeHeight, regenPlayer, skillKill, stepPlayer, type PlayerState } from '../../../src/game/player';
import { createLoadout, emptyCombatInput, stepWeapons } from '../../../src/game/weapons';
import { anchorShotDamage, anchorSpot, hurtAnchor } from '../../../src/game/anchor';
import { isFree } from '../../../src/game/collision';
import { firstBlock } from '../../../src/game/ray';
import { flameSpots, inFire } from '../../../src/game/skills';
import { launch, previewPath } from '../../../src/game/throwables';
import type { Vec3 } from '../../../src/game/map';
import { dodgeOf, touchesWire, trapSpot, useTrap } from '../../../src/game/trap';
import { DT } from './helpers';

const REGEN = AGENTS.h.regen;
const hurtBy = (damage: number, armor = 0): PlayerState => {
  const p = createPlayer({ pos: [0, 0, 0], yaw: 0 });
  p.armor = armor;
  damagePlayer(p, damage, 'shot');
  return p;
};
const wait = (p: PlayerState, sec: number, regen = REGEN): void => {
  for (let i = 0; i < Math.round(sec * 60); i++) regenPlayer(p, regen, 1 / 60);
};

describe('AGENT H: 체력 자동 재생', () => {
  it('10초 동안은 그대로, 그 뒤 0.3초에 1씩 오른다', () => {
    const p = hurtBy(50);
    wait(p, 10);
    expect(p.health).toBe(50);
    wait(p, 0.32);
    expect(p.health).toBe(51);
    wait(p, 3);
    expect(p.health).toBe(61);
  });

  it('다시 맞으면 10초를 처음부터 센다(방어구가 다 막아도)', () => {
    const p = hurtBy(50);
    wait(p, 13.1);
    expect(p.health).toBe(60);
    p.armor = 20;
    damagePlayer(p, 10, 'shot');
    expect(p.health).toBe(60);
    wait(p, 10);
    expect(p.health).toBe(60);
    wait(p, 0.32);
    expect(p.health).toBe(61);
  });

  it('최대 체력까지만 오르고 방어구는 회복하지 않는다', () => {
    const p = hurtBy(60, 50);
    expect([p.health, p.armor]).toEqual([90, 0]);
    wait(p, 30);
    expect([p.health, p.armor]).toEqual([100, 0]);
  });

  it('죽은 사람과 대원은 회복하지 않는다', () => {
    const dead = hurtBy(100);
    wait(dead, 30);
    expect(dead.health).toBe(0);
    const soldier = hurtBy(50);
    wait(soldier, 30, AGENTS.soldier.regen);
    expect(soldier.health).toBe(50);
  });

  it('경기에서는 AGENT H를 고른 사람만 회복한다(온라인 선수도 같다)', () => {
    const worlds = matchWorlds(TWINROOF_MAP);
    const roster = [{ team: 'us', name: '가' }, { team: 'them', name: '나' }] as const;
    const st = createMatch(TWINROOF_MAP, 'tdm', 'attack', 1, { online: true, roster, ai: false, agents: { 1: 'h' } });
    const [h, soldier] = st.bots;
    expect([h!.agent, soldier!.agent]).toEqual(['h', 'soldier']);
    for (const b of st.bots) {
      b.p.armor = 0;
      damagePlayer(b.p, 50, 'shot');
    }
    const input = { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false };
    for (let i = 0; i < Math.round(13.1 / DT); i++) stepMatch(TWINROOF_MAP, worlds, st, input, DT);
    expect(h!.p.health).toBe(60);
    expect(soldier!.p.health).toBe(50);
    expect(h!.p.armor).toBe(0);
  });
});

describe('GANGDU: 대쉬', () => {
  const NONE = { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false };
  const worlds = matchWorlds(TWINROOF_MAP);
  const make = (mode: 'tdm' | 'bomb' = 'tdm', agent: 'gangdu' | 'h' = 'gangdu') => {
    const st = createMatch(TWINROOF_MAP, mode, 'attack', 3, { teamSize: 5, ai: false, agents: { 0: agent } });
    const go = (inp: Partial<typeof NONE & { skill: boolean; recall: boolean }>, n = 1) => {
      const out = [];
      for (let i = 0; i < n; i++) out.push(...stepMatch(TWINROOF_MAP, worlds, st, { ...NONE, yaw: st.player.yaw, ...inp }, DT));
      return out;
    };
    return { st, go };
  };
  /** 앞으로 간 거리를 재려고 탁 트인 스폰에서 */
  const dist = (a: PlayerState, x: number, z: number) => Math.hypot(a.x - x, a.z - z);

  it('0.3초 동안 7.5m쯤 가고, 끝나면 뛰는 속도로 돌아온다. 한 번만 쓸 수 있다', () => {
    const { st, go } = make();
    const { x, z } = st.player;
    expect(go({ skill: true }).filter((e) => e.type === 'dash')).toHaveLength(1);
    go({}, 17);
    expect(st.player.dashLeft).toBe(0);
    expect(dist(st.player, x, z)).toBeGreaterThan(7);
    expect(dist(st.player, x, z)).toBeLessThan(8);
    expect(Math.hypot(st.player.vx, st.player.vz)).toBeLessThan(5.6);
    expect(go({ skill: true }).filter((e) => e.type === 'dash')).toHaveLength(0);
    expect(st.player.dashReady).toBe(false);
  });

  it('조이스틱을 미는 쪽으로 간다', () => {
    const { st, go } = make();
    const yaw = st.player.yaw;
    go({ skill: true, moveX: -0.5 });
    expect(st.player.dashX).toBeCloseTo(-Math.cos(yaw) * 25);
    expect(st.player.dashZ).toBeCloseTo(Math.sin(yaw) * 25);
  });

  it('대쉬 중에는 쏘기·점프·장전·무기 바꾸기를 못 하고, 하던 장전은 끊긴다', () => {
    const { st, go } = make();
    st.loadout.secondary!.mag = 3;
    go({ reload: true });
    expect(st.loadout.secondary!.reloading).toBe(true);
    go({ skill: true, fire: true });
    expect(st.loadout.secondary!.reloading).toBe(false);
    const evs = go({ fire: true, jump: true, reload: true, selectSlot: 'melee' }, 13);
    expect(evs.filter((e) => ['shot', 'jump', 'reloadStart', 'switch'].includes(e.type))).toEqual([]);
    expect(st.loadout.current).toBe('secondary');
    go({}, 5);
    expect(go({ fire: true }, 3).some((e) => e.type === 'shot')).toBe(true);
  });

  it('쓴 뒤 2킬이면 다시 쓸 수 있다. 쓰기 전 킬은 세지 않는다', () => {
    const { st, go } = make();
    const foes = st.bots.filter((b) => b.team === 'them');
    const kill = (i: number) => {
      const b = foes[i]!;
      b.p.alive = false;
      b.killedBy = { by: 0, weapon: 'spark', head: false };
      go({});
    };
    kill(0);
    go({ skill: true });
    kill(1);
    expect([st.player.dashReady, st.player.skillKills]).toEqual([false, 1]);
    kill(2);
    expect([st.player.dashReady, st.player.skillKills]).toEqual([true, 0]);
  });

  it('폭파 구매 단계에는 못 쓰고, 라운드가 바뀌면 다시 찬다. 다른 요원은 못 쓴다', () => {
    const { st, go } = make('bomb');
    expect(go({ skill: true }).some((e) => e.type === 'dash')).toBe(false);
    st.phaseLeft = 0;
    go({});
    expect(go({ skill: true }).some((e) => e.type === 'dash')).toBe(true);
    startRound(TWINROOF_MAP, st, 2);
    expect([st.player.dashReady, st.player.dashLeft]).toEqual([true, 0]);
    expect(make('tdm', 'h').go({ skill: true }).some((e) => e.type === 'dash')).toBe(false);
  });
});

describe('LEE: 앵커', () => {
  const NONE = { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false };
  const worlds = matchWorlds(TWINROOF_MAP);
  const make = (agent: 'lee' | 'h' = 'lee', mode: 'tdm' | 'bomb' = 'tdm') => {
    const st = createMatch(TWINROOF_MAP, mode, 'attack', 3, { teamSize: 5, ai: false, agents: { 0: agent } });
    const go = (inp: Partial<typeof NONE & { skill: boolean; recall: boolean }>, n = 1) => {
      const out = [];
      for (let i = 0; i < n; i++) out.push(...stepMatch(TWINROOF_MAP, worlds, st, { ...NONE, yaw: st.player.yaw, pitch: st.player.pitch, ...inp }, DT));
      return out;
    };
    return { st, go };
  };
  /** 상대 LEE의 앵커를 내 앞 d미터에 세우고, 나는 몸통 높이로 겨눈다. 사이에 봇이 없게 모두 치운다 */
  const facing = (d: number, team: 'us' | 'them' = 'them') => {
    const m = make('h');
    const p = m.st.player;
    for (const b of m.st.bots) b.p.x += 500;
    const owner = m.st.bots.find((b) => b.team === team)!;
    owner.agent = 'lee';
    const pos: [number, number, number] = [p.x - Math.sin(p.yaw) * d, p.y, p.z - Math.cos(p.yaw) * d];
    owner.p.anchor = { pos, hp: AGENTS.lee.anchor!.hp };
    p.pitch = -Math.atan2(eyeHeight(p) - 0.4, d);
    return { ...m, owner };
  };

  const acts = (evs: { type: string }[]) => evs.filter((e) => e.type === 'anchor');
  /** 들고, 발밑을 보고 설치한다 */
  const place = (go: ReturnType<typeof make>['go']) => {
    go({ skill: true });
    return acts(go({ skill: true, pitch: -1.4 }));
  };

  it('한 번 누르면 들기만 하고, 한 번 더 누르면 미리 보이던 자리에 설치한다', () => {
    const { st, go } = make();
    const p = st.player;
    expect(acts(go({ skill: true }))).toEqual([]);
    expect([p.anchorHeld, p.anchor]).toEqual([true, null]);
    // 들고 있는 동안은 시간이 지나도 그대로, 걸어 다닐 수 있다
    go({ moveY: 0.4 }, 60);
    expect(p.anchorHeld).toBe(true);
    const spot = anchorSpot(worlds.world, { ...p, pitch: -0.5 }, 4)!;
    const d = Math.hypot(spot[0] - p.x, spot[2] - p.z);
    expect(d).toBeGreaterThan(1.5);
    expect(d).toBeLessThan(4);
    const [ev] = acts(go({ skill: true, pitch: -0.5 }));
    expect(ev).toMatchObject({ act: 'place', id: 0, pos: spot });
    expect([p.anchorHeld, p.anchor!.pos]).toEqual([false, spot]);
  });

  it('들고 있을 때 쏘거나 장전하거나 무기를 바꾸거나 회수를 누르면 도로 넣는다', () => {
    for (const inp of [{ fire: true }, { reload: true }, { selectSlot: 'melee' as const }, { recall: true }]) {
      const { st, go } = make();
      go({}, 60);
      go({ skill: true });
      // 도로 넣는 누름으로 바로 총이 나가지는 않는다
      expect(go(inp).some((e) => e.type === 'shot' || e.type === 'anchor')).toBe(false);
      expect([st.player.anchorHeld, st.player.anchor]).toEqual([false, null]);
    }
  });

  it('벽이나 장벽 너머에는 놓지 못한다', () => {
    const { st } = make('lee', 'bomb');
    const p = st.player;
    for (let k = 0; k < 24; k++) {
      const s = anchorSpot(worlds.buy.attack, { ...p, yaw: (k * Math.PI) / 12, pitch: -0.2 }, 4);
      if (!s) continue;
      const d = Math.hypot(s[0] - p.x, s[2] - p.z);
      expect(isFree(worlds.buy.attack.boxes, s[0], s[1], s[2], 0.35, 1.8)).toBe(true);
      if (d > 0.01) expect(firstBlock(worlds.buy.attack.boxes, p.x, s[1] + 1, p.z, (s[0] - p.x) / d, 0, (s[2] - p.z) / d, d, false)).toBe(d);
    }
  });

  it('손가락을 튕기는 0.15초 뒤에 이동하고, 0.3초 동안 못 쏘고, 20초 동안 다시 못 쓴다', () => {
    const { st, go } = make();
    const [ev] = place(go) as unknown as { pos: number[] }[];
    // 설치하자마자 또 눌러도 이동하지 않는다
    go({ skill: true });
    expect(st.player.anchorSnap).toBe(0);
    go({ moveY: 1 }, 90);
    expect(Math.hypot(st.player.x - ev!.pos[0]!, st.player.z - ev!.pos[2]!)).toBeGreaterThan(5);
    expect(acts(go({ skill: true }))).toEqual([]);
    expect(acts(go({ fire: true }, 8))).toEqual([]);
    expect(acts(go({}, 1))[0]).toMatchObject({ act: 'teleport', pos: ev!.pos });
    expect([st.player.x, st.player.z]).toEqual([ev!.pos[0], ev!.pos[2]]);
    expect(st.player.anchor).not.toBeNull();
    expect(go({ fire: true }, 16).some((e) => e.type === 'shot')).toBe(false);
    go({});
    expect(go({ fire: true }, 4).some((e) => e.type === 'shot')).toBe(true);
    go({}, 60 * 19);
    expect(acts(go({ skill: true }, 1).concat(go({}, 12)))).toEqual([]);
    go({}, 60);
    go({ skill: true });
    expect(acts(go({}, 12))).toHaveLength(1);
  });

  it('튕기는 사이에 앵커가 부서지면 이동하지 못한다', () => {
    const { st, go } = make();
    place(go);
    go({ moveY: 1 }, 90);
    go({ skill: true });
    hurtAnchor(st.player, AGENTS.lee.anchor!, 1);
    const at = [st.player.x, st.player.z];
    expect(acts(go({}, 15))).toEqual([]);
    expect(Math.hypot(st.player.x - at[0]!, st.player.z - at[1]!)).toBeLessThan(1.5);
  });

  it('15m보다 멀면 이동하지 못한다. 회수하면 다시 설치할 수 있다', () => {
    const { st, go } = make();
    place(go);
    go({}, 70);
    const near = st.player.anchor!;
    st.player.anchor = { ...near, pos: [near.pos[0] + 15.8, near.pos[1], near.pos[2]] };
    expect(acts([...go({ skill: true }), ...go({}, 15)])).toEqual([]);
    expect(acts(go({ recall: true }))[0]).toMatchObject({ act: 'recall' });
    expect(st.player.anchor).toBeNull();
    expect(place(go)[0]).toMatchObject({ act: 'place' });
  });

  it('떨어지다 이동해도 낙하 피해가 없다', () => {
    const { st, go } = make();
    place(go);
    go({}, 70);
    st.player.y += 12;
    st.player.grounded = false;
    st.player.peakY = st.player.y;
    go({}, 20);
    go({ skill: true });
    expect(acts(go({}, 12))).toHaveLength(1);
    go({}, 20);
    expect(st.player.health).toBe(100);
  });

  it('상대는 총과 칼과 수류탄 한 방으로 부술 수 있고, 부서지면 20초 동안 다시 설치하지 못한다', () => {
    const broke = (m: ReturnType<typeof facing>, evs: { type: string }[]) => {
      expect(evs.filter((e) => e.type === 'anchorHit')).toEqual([expect.objectContaining({ id: m.owner.id, by: 0, broken: true })]);
      expect(m.owner.p.anchor).toBeNull();
      expect(m.owner.p.anchorCool).toBeGreaterThan(17);
      expect(m.owner.p.anchorCool).toBeLessThanOrEqual(20);
    };
    const shot = facing(4);
    shot.go({}, 60);
    broke(shot, shot.go({ fire: true }));

    const knife = facing(1);
    knife.go({ selectSlot: 'melee' });
    broke(knife, knife.go({ fire: true }, 90));

    const nade = facing(3);
    const [x, y, z] = nade.owner.p.anchor!.pos;
    nade.st.projectiles.push({ ...launch(99, 'grenade', x + 0.5, y + 0.5, z, 0, 0, 0, 0), vx: 0, vy: 0, vz: 0, fuse: 0.01, owner: 0 });
    broke(nade, nade.go({}, 2));
  });

  it('아군과 주인은 부수지 못하고, 벽 뒤 앵커는 맞지 않는다', () => {
    const ally = facing(4, 'us');
    expect(ally.go({ fire: true }, 120).some((e) => e.type === 'anchorHit')).toBe(false);
    expect(ally.owner.p.anchor).not.toBeNull();
    const pellet = { end: [0, 1, -3] as [number, number, number], normal: null, holes: [] };
    const a = { pos: [0, 0.6, -5] as [number, number, number], hp: 1 };
    expect(anchorShotDamage(a, 'viper', [0, 1, 0], [pellet])).toBe(0);
    const through = { ...pellet, end: [0, 1, -9] as [number, number, number] };
    const clean = anchorShotDamage(a, 'viper', [0, 1, 0], [through]);
    expect(clean).toBeGreaterThan(20);
    expect(anchorShotDamage(a, 'viper', [0, 1, 0], [{ ...through, holes: [{ point: [0, 1, -2], normal: [0, 0, 1] }] }])).toBeLessThan(clean);
  });

  it('죽거나 라운드가 바뀌면 사라진다. 다른 요원은 설치하지 못한다', () => {
    const { st, go } = make();
    place(go);
    go({}, 70);
    st.player.alive = false;
    go({});
    expect(st.player.anchor).toBeNull();
    const b = make('lee', 'bomb');
    place(b.go);
    expect(b.st.player.anchor).not.toBeNull();
    b.go({ recall: true });
    b.go({}, 70);
    b.go({ skill: true });
    startRound(TWINROOF_MAP, b.st, 2);
    expect([b.st.player.anchor, b.st.player.anchorCool, b.st.player.anchorHeld]).toEqual([null, 0, false]);
    const h = make('h');
    h.go({ skill: true });
    expect(h.st.player.anchorHeld).toBe(false);
  });
});

describe('MR. PIG·DR. WOO: 라운드마다 한 번 쓰는 능력', () => {
  const map = TWINROOF_MAP;
  const worlds = matchWorlds(map);
  const setup = (agent: 'pig' | 'woo', d = 4) => {
    const st = createMatch(map, 'tdm', 'attack', 3, { teamSize: 1, ai: false, agents: { 0: agent } });
    const foe = st.bots[0]!;
    st.phase = 'live';
    st.phaseLeft = 400;
    st.player.invulnerable = foe.p.invulnerable = 0;
    const p = st.player;
    // 내 앞 d(m)에 상대를 세운다
    [foe.p.x, foe.p.y, foe.p.z] = [p.x - Math.sin(p.yaw) * d, p.y, p.z - Math.cos(p.yaw) * d];
    foe.p.yaw = p.yaw + Math.PI;
    const go = (inp: Partial<MatchInput> = {}, n = 1): MatchEvent[] => {
      const out: MatchEvent[] = [];
      for (let i = 0; i < n; i++) {
        const base: MatchInput = { ...emptyInput(), ...emptyCombatInput(), bombHeld: false, ...NO_ITEM_INPUT, yaw: p.yaw, pitch: p.pitch };
        out.push(...stepMatch(map, worlds, st, { ...base, ...inp }, DT));
      }
      return out;
    };
    return { st, p, foe, go };
  };

  it('10초 동안 공격 한 번을 통째로 막고, 그다음 공격은 맞는다. 라운드마다 한 번', () => {
    const { st, p, foe, go } = setup('pig');
    foe.agent = 'pig';
    expect(go({ skill: true }).filter((e) => e.type === 'shield')).toEqual([expect.objectContaining({ id: 0, act: 'on' })]);
    expect(p.shieldLeft).toBeGreaterThan(9.9);
    // 상대도 두르고 있다: 쏴도 첫 발은 무효
    foe.p.shieldLeft = 5;
    go({}, 60);
    p.pitch = -0.05;
    const before = foe.p.health + foe.p.armor;
    const first = go({ fire: true });
    expect(first.filter((e) => e.type === 'shield')).toEqual([expect.objectContaining({ id: foe.id, act: 'block' })]);
    expect(first.find((e) => e.type === 'hit')).toMatchObject({ damage: 0 });
    expect([foe.p.health + foe.p.armor, foe.p.shieldLeft]).toEqual([before, 0]);
    go({}, 40);
    go({ fire: true });
    expect(foe.p.health + foe.p.armor).toBeLessThan(before);
    // 다시는 못 켠다. 10초면 저절로 사라진다
    go({}, 60 * 10);
    expect(p.shieldLeft).toBe(0);
    expect(go({ skill: true }).some((e) => e.type === 'shield')).toBe(false);
    expect(st.player.skillUsed).toBe(true);
  });

  it('보호막도 화염병도 쓴 뒤 2킬하면 다시 쓸 수 있다. 쓰기 전 킬은 치지 않는다', () => {
    for (const agent of ['pig', 'woo'] as const) {
      const { p, foe, go } = setup(agent, 3);
      const kill = (): void => {
        Object.assign(foe.p, { health: 1, armor: 0, invulnerable: 0, alive: true });
        foe.seenAlive = true;
        go({ fire: true, pitch: -0.05 });
        expect(foe.p.alive).toBe(false);
        go({}, 40);
      };
      go({}, 60);
      kill();
      expect(p.skillKills).toBe(0);
      go({ skill: true });
      if (agent === 'woo') go({ skill: true, pitch: 1 });
      expect(p.skillUsed).toBe(true);
      go({}, 40);
      kill();
      expect([p.skillUsed, p.skillKills]).toEqual([true, 1]);
      kill();
      expect([p.skillUsed, p.skillKills]).toEqual([false, 0]);
      go({ skill: true });
      expect(agent === 'pig' ? p.shieldLeft > 9.9 : p.molotovHeld).toBe(true);
    }
  });

  it('LEE의 앵커는 킬해도 기다리는 시간이 그대로다', () => {
    const p = createPlayer({ pos: [0, 0, 0], yaw: 0 });
    p.anchorCool = 15;
    for (let i = 0; i < 3; i++) skillKill(p, AGENTS.lee);
    expect([p.anchorCool, p.skillKills]).toEqual([15, 0]);
  });

  it('폭파 구매 단계에는 못 켜고, 새 라운드에는 다시 쓸 수 있다. 낙하 피해는 막지 않는다', () => {
    const st = createMatch(map, 'bomb', 'attack', 3, { teamSize: 1, ai: false, agents: { 0: 'pig' } });
    const base: MatchInput = { ...emptyInput(), ...emptyCombatInput(), bombHeld: false, ...NO_ITEM_INPUT };
    stepMatch(map, worlds, st, { ...base, skill: true }, DT);
    expect(st.player.skillUsed).toBe(false);
    st.phase = 'live';
    st.phaseLeft = 90;
    stepMatch(map, worlds, st, { ...base, skill: true }, DT);
    expect(st.player.shieldLeft).toBeGreaterThan(9);
    damagePlayer(st.player, 10, 'fall');
    expect(st.player.health).toBe(90);
    startRound(map, st, 2);
    expect([st.player.skillUsed, st.player.shieldLeft]).toEqual([false, 0]);
  });

  describe('DR. WOO: 화염병', () => {
    it('들었다가 다시 누르면 던지고, 닿은 자리에 5초 동안 불이 붙는다', () => {
      const { st, p, foe, go } = setup('woo', 3);
      go({ skill: true });
      expect(p.molotovHeld).toBe(true);
      go({}, 30);
      expect(st.projectiles).toEqual([]);
      const thrown = go({ skill: true, pitch: -0.6 });
      expect(thrown.find((e) => e.type === 'throw')).toMatchObject({ kind: 'molotov' });
      expect([p.molotovHeld, p.skillUsed]).toEqual([false, true]);
      const evs = go({}, 60);
      expect(evs.filter((e) => e.type === 'ignite')).toHaveLength(1);
      expect(evs.some((e) => e.type === 'bounce')).toBe(false);
      expect(st.fires).toHaveLength(1);
      expect(st.fires[0]!.pos[1]).toBeCloseTo(p.y, 1);
      // 불 한가운데 선 상대: 0.25초마다 5
      [foe.p.x, , foe.p.z] = st.fires[0]!.pos;
      const before = foe.p.health + foe.p.armor;
      const burn = go({}, 60);
      expect(before - foe.p.health - foe.p.armor).toBe(20);
      expect(burn.filter((e) => e.type === 'hit')).toHaveLength(4);
      go({}, 60 * 5);
      expect(st.fires).toEqual([]);
      go({ skill: true });
      expect(p.molotovHeld).toBe(false);
    });

    it('내 불은 나를 회복시키고(최대 100), 아군은 그대로다. 태워 죽이면 내 킬이다', () => {
      const { st, p, foe, go } = setup('woo', 3);
      const fire = { id: 9, pos: [p.x, p.y, p.z] as [number, number, number], left: 5, tick: 0, owner: 0 };
      st.fires.push(fire);
      p.health = 50;
      p.armor = 0;
      go({}, 60);
      expect([p.health, p.armor]).toEqual([65, 0]);
      go({}, 60 * 4);
      expect(p.health).toBeLessThanOrEqual(100);
      // 불길은 반지름 1.8m: 3m 앞의 상대는 멀쩡하다
      expect(foe.p.health).toBe(100);
      [foe.p.x, foe.p.z, foe.p.health, foe.p.armor] = [p.x, p.z, 5, 0];
      st.fires.push({ ...fire, id: 10, left: 5, tick: 0 });
      const kill = go().find((e) => e.type === 'kill');
      expect(kill).toMatchObject({ victimId: foe.id, entry: { weapon: 'fire', killerTeam: 'us' } });

      const team = createMatch(map, 'tdm', 'attack', 3, { teamSize: 2, ai: false });
      const ally = team.bots.find((b) => b.team === 'us')!;
      team.phase = 'live';
      ally.p.invulnerable = 0;
      team.fires.push({ ...fire, pos: [ally.p.x, ally.p.y, ally.p.z], left: 5, tick: 0 });
      const sum = ally.p.health + ally.p.armor;
      for (let i = 0; i < 60; i++) stepMatch(map, worlds, team, { ...emptyInput(), ...emptyCombatInput(), bombHeld: false, ...NO_ITEM_INPUT }, DT);
      expect(ally.p.health + ally.p.armor).toBe(sum);
    });

    it('들고 있을 때 쏘거나 회수를 누르면 도로 넣고, 쓴 것으로 치지 않는다', () => {
      const { st, p, go } = setup('woo', 3);
      go({}, 60);
      for (const inp of [{ fire: true }, { recall: true }, { reload: true }]) {
        go({ skill: true });
        expect(p.molotovHeld).toBe(true);
        expect(go(inp).some((e) => e.type === 'shot')).toBe(false);
        expect([p.molotovHeld, p.skillUsed]).toEqual([false, false]);
        go({}, 5);
      }
      expect(st.projectiles).toEqual([]);
    });

    it('벽 너머와 다른 층은 타지 않고, 미리보기는 닿는 곳에서 끝난다', () => {
      const wall = { boxes: [{ min: [-20, -1, -20], max: [20, 0, 20] }, { min: [1, 0, -5], max: [1.3, 3, 5] }], ladders: [] } as unknown as typeof worlds.world;
      expect(inFire(wall, [0, 0, 0], 2.6, 0.7, 0, 0)).toBe(true);
      expect(inFire(wall, [0, 0, 0], 2.6, 1.8, 0, 0)).toBe(false);
      expect(inFire(wall, [0, 0, 0], 2.6, -1, 3, 0)).toBe(false);
      expect(flameSpots(wall, [0, 0, 0], 2.6, 26).every(([x]) => x < 1)).toBe(true);
      const path = previewPath(wall.boxes, launch(0, 'molotov', 0, 1.6, 0, 0, 0, 0, 0), DT);
      expect(path.at(-1)![1]).toBeLessThan(0.4);
    });

    it('불 속의 상대는 이동 속도가 0.6배가 되고, 던진 사람과 아군은 그대로다', () => {
      const speed = (owner: number, inside: boolean): number => {
        const { st, p, go } = setup('woo', 3);
        st.fires.push({ id: 9, pos: [p.x + (inside ? 0 : 9), p.y, p.z], left: 5, tick: 9, owner });
        go({ moveY: 1 }, 12);
        return Math.hypot(p.vx, p.vz);
      };
      const full = speed(0, false);
      expect(speed(0, true)).toBeCloseTo(full, 3);
      expect(speed(1, false)).toBeCloseTo(full, 3);
      expect(speed(1, true)).toBeCloseTo(full * 0.6, 3);
    });

    it('봇은 상대의 불에서 걸어 나온다', () => {
      const st = createMatch(map, 'tdm', 'attack', 3, { teamSize: 1 });
      st.phase = 'live';
      st.phaseLeft = 400;
      const foe = st.bots[0]!;
      foe.p.invulnerable = 0;
      const at: [number, number, number] = [foe.p.x + 0.3, foe.p.y, foe.p.z];
      st.fires.push({ id: 9, pos: at, left: 5, tick: 0, owner: 0 });
      for (let i = 0; i < 60; i++) stepMatch(map, worlds, st, { ...emptyInput(), ...emptyCombatInput(), bombHeld: false, ...NO_ITEM_INPUT }, DT);
      expect(Math.hypot(foe.p.x - at[0], foe.p.z - at[2])).toBeGreaterThan(1.7);
    });
  });
});

describe('MUSEONG: 와이어 트랩 (§P P-11)', () => {
  const def = AGENTS.museong.trap!;
  /** 폭 6m(x -3~3) 복도 */
  const box = (min: Vec3, max: Vec3) => ({ min, max, mat: 'concrete' as const });
  const hall = { boxes: [box([-10, -1, -20], [10, 0, 20]), box([-4, 0, -20], [-3, 4, 20]), box([3, 0, -20], [4, 4, 20])], ladders: [] };
  const man = (x: number, z: number, yaw = 0, pitch = 0) => ({ ...createPlayer({ pos: [x, 0, z], yaw }), pitch });

  it('보는 벽에서 맞은편 벽까지 치고, 줄 높이는 조준한 곳 그대로다', () => {
    const low = trapSpot(hall, man(1, 0, -Math.PI / 2, -0.45), def)!;
    expect(low.a[0]).toBeCloseTo(2.96);
    expect(low.b[0]).toBeCloseTo(-2.96);
    expect(low.a[1]).toBeCloseTo(1.62 - 2 * Math.tan(0.45), 3);
    expect(low.b[1]).toBe(low.a[1]);
    expect(trapSpot(hall, man(1, 0, -Math.PI / 2, 0), def)!.a[1]).toBeCloseTo(1.62, 3);
    expect(trapSpot(hall, man(1, 0, -Math.PI / 2, -0.3), def)!.a[1]).toBeCloseTo(1.62 - 2 * Math.tan(0.3), 3);
    // 너무 낮거나 높으면 범위 끝에
    expect(trapSpot(hall, man(1, 0, -Math.PI / 2, -0.68), def)!.a[1]).toBeCloseTo(def.low);
    expect(trapSpot(hall, man(1, 0, -Math.PI / 2, 0.8), def)!.a[1]).toBeCloseTo(def.high);
    // 바닥을 보거나, 벽이 멀거나, 맞은편이 너무 멀면 못 친다
    expect(trapSpot(hall, man(1, 0, -Math.PI / 2, -1.5), def)).toBeNull();
    expect(trapSpot(hall, man(-2.5, 0, -Math.PI / 2, 0), def)).toBeNull();
    expect(trapSpot(hall, man(1, 0, -Math.PI / 2, 0), { ...def, span: 5 })).toBeNull();
  });

  it('낮은 줄은 점프로, 높은 줄은 숙여서 피한다', () => {
    const [LOW, HIGH] = [0.5, 1.45];
    const wire = (y: number) => ({ a: [-3, y, 0] as Vec3, b: [3, y, 0] as Vec3 });
    const p = man(0, 0.1);
    expect([touchesWire(wire(LOW), p), touchesWire(wire(HIGH), p)]).toEqual([true, true]);
    p.crouched = true;
    expect([touchesWire(wire(LOW), p), touchesWire(wire(HIGH), p)]).toEqual([true, false]);
    expect(touchesWire(wire(LOW), { ...man(0, 0.1), y: 0.8 })).toBe(false);
    expect(touchesWire(wire(LOW), man(0, 0.6))).toBe(false);
    // 실제 점프가 낮은 줄보다 높이 뜬다
    const j = man(0, 3);
    let top = 0;
    for (let i = 0; i < 60; i++) {
      stepPlayer(hall, j, { ...emptyInput(), jump: i === 0 }, DT);
      top = Math.max(top, j.y);
    }
    expect(top).toBeGreaterThan(LOW + 0.3);
    // 그 사이 높이(1.0~1.3m)도 점프하면서 앉으면 넘는다
    const c = man(0, 3);
    let feet = 0;
    for (let i = 0; i < 60; i++) {
      stepPlayer(hall, c, { ...emptyInput(), jump: i === 0, crouch: i > 5 }, DT);
      feet = Math.max(feet, c.y);
    }
    expect(feet).toBeGreaterThan(1.4);
    expect([0.5, 1.1, 1.45, 2].map(dodgeOf).map((t) => t.slice(0, 3))).toEqual(['점프로', '점프하', '숙여서', '서서 ']);
  });

  /** 상대 봇 하나와 트랩을 친 나. 봇은 줄 위에 서 있다 */
  function caught() {
    const st = createMatch(TWINROOF_MAP, 'tdm', 'attack', 5, { teamSize: 1, difficulty: 'normal', ai: false, agents: { 0: 'museong' } });
    const worlds = matchWorlds(TWINROOF_MAP);
    const foe = st.bots.find((b) => b.team === 'them')!;
    const p = foe.p;
    p.invulnerable = 0;
    st.player.traps = [{ id: 0, a: [p.x - 2, p.y + 0.5, p.z], b: [p.x + 2, p.y + 0.5, p.z], cool: 0 }];
    const go = (n = 1) => Array.from({ length: n }, () => stepMatch(TWINROOF_MAP, worlds, st, { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false }, DT)).flat().filter((e) => e.type === 'trap');
    return { st, p, foe, go };
  }

  it('걸리면 묶이고, 1.5초 안에 못 풀면 뇌진탕 3초. 작동 5초 뒤에 다시 켜진다', () => {
    const { st, p, foe, go } = caught();
    expect(go()).toMatchObject([{ act: 'catch', id: 0, victim: foe.id }]);
    expect(p.snare).not.toBeNull();
    expect(go(85)).toEqual([]);
    expect(go(8)).toMatchObject([{ act: 'concuss', victim: foe.id }]);
    expect(p.snare).toBeNull();
    expect(p.concuss).toBeGreaterThan(2.8);
    // 뇌진탕이 끝나도 트랩이 다시 켜지기 전에는 안 걸린다
    expect(go(185)).toEqual([]);
    expect(p.concuss).toBe(0);
    expect(st.player.traps[0]!.cool).toBeGreaterThan(0);
    expect(go(40)).toMatchObject([{ act: 'catch' }]);
  });

  it('트랩이 부서지거나 주인이 죽으면 풀려나고, 무적이면 안 걸린다', () => {
    const a = caught();
    a.go();
    a.st.player.traps = [];
    a.go();
    expect([a.p.snare, a.p.concuss]).toEqual([null, 0]);
    const b = caught();
    b.go();
    b.st.player.alive = false;
    b.go(2);
    expect([b.p.snare, b.p.concuss, b.st.player.traps.length]).toEqual([null, 0, 0]);
    const c = caught();
    c.p.invulnerable = 9;
    expect(c.go(5)).toEqual([]);
  });

  it('상대가 한쪽 장치만 쏴도 부서진다. 주인이 쏘면 멀쩡하다', () => {
    for (const mine of [false, true]) {
      const { st, foe, go } = caught();
      const me = st.player;
      me.invulnerable = 0;
      const [tx, ty, tz] = [me.x - Math.sin(me.yaw) * 2, me.y + 1.62, me.z - Math.cos(me.yaw) * 2];
      const trap = { id: 0, a: [tx, ty, tz] as Vec3, b: [tx, ty + 3, tz] as Vec3, cool: 9 };
      (mine ? me : foe.p).traps = [trap];
      if (!mine) me.traps = [];
      const worlds = matchWorlds(TWINROOF_MAP);
      const inp = { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false, yaw: me.yaw };
      go(30);
      const ev = stepMatch(TWINROOF_MAP, worlds, st, { ...inp, fire: true }, DT);
      expect(ev.some((e) => e.type === 'shot')).toBe(true);
      expect(ev.filter((e) => e.type === 'trap')).toHaveLength(mine ? 0 : 1);
      expect((mine ? me : foe.p).traps).toHaveLength(mine ? 1 : 0);
    }
  });

  it('묶이면 걷기·점프·대쉬가 전혀 안 되고(보기와 앉기는 된다), 뇌진탕이면 이동 0.3배', () => {
    const p = man(0, 0);
    // 뛰어 들어오다 대쉬 중에 걸렸다
    Object.assign(p, { vz: -5.5, dashLeft: 0.2, dashX: 0, dashZ: -25 });
    p.snare = { a: [-3, 0.5, 0], b: [3, 0.5, 0], left: 99, owner: 1, trap: 0 };
    let top = 0;
    for (let i = 0; i < 90; i++) {
      stepPlayer(hall, p, { ...emptyInput(), moveX: 0.5, moveY: 1, yaw: i / 90, crouch: i > 60, jump: i === 30 }, DT);
      top = Math.max(top, p.y);
    }
    expect([p.x, p.z, top, p.dashLeft]).toEqual([0, 0, 0, 0]);
    expect(p.yaw).toBeGreaterThan(0.9);
    expect(p.crouched).toBe(true);
    // 묶여 있으면 대쉬를 시작하지도 못한다(쓴 것으로 치지 않는다)
    p.dashReady = true;
    expect(dashInput(p, createLoadout('viper', 'spark', false), AGENTS.gangdu.dash, { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false, skill: true }, true).started).toBe(false);
    expect(p.dashReady).toBe(true);
    const q = man(0, 10);
    q.concuss = 3;
    for (let i = 0; i < 30; i++) stepPlayer(hall, q, { ...emptyInput(), moveY: 1 }, DT);
    expect(Math.hypot(q.vx, q.vz)).toBeCloseTo(5.5 * 0.3, 2);
  });

  it('뇌진탕이면 연사가 0.2배', () => {
    const shots = (concuss: number): number => {
      const l = createLoadout('viper', 'spark', false);
      const p = man(0, 0);
      p.concuss = concuss;
      let n = 0;
      for (let i = 0; i < 120; i++) n += stepWeapons(l, p, { ...emptyCombatInput(), fire: true }, DT).filter((a) => a.type === 'fire').length;
      return n;
    };
    const ratio = shots(9) / shots(0);
    expect(ratio).toBeGreaterThan(0.15);
    expect(ratio).toBeLessThan(0.26);
  });

  it('버튼 두 번으로 치고, 두 개를 다 쓰면 더 못 든다. 킬로 돌아오지 않는다', () => {
    const p = man(1, 0, -Math.PI / 2, 0);
    const l = createLoadout('viper', 'spark', false);
    const press = (skill: boolean, recall = false) => useTrap(hall, hall, p, l, def, { ...emptyInput(), ...emptyCombatInput(), bombHeld: false, yaw: p.yaw, pitch: p.pitch, skill, recall }, DT);
    expect(press(true)).toBeNull();
    expect(p.trapHeld).toBe(true);
    press(false, true);
    expect([p.trapHeld, p.trapsLeft]).toEqual([false, 2]);
    press(true);
    expect(press(true)).not.toBeNull();
    press(true);
    expect(press(true)).not.toBeNull();
    expect(p.traps.map((t) => t.id)).toEqual([1, 0]);
    press(true);
    expect([p.trapHeld, p.trapsLeft]).toEqual([false, 0]);
    skillKill(p, AGENTS.museong);
    skillKill(p, AGENTS.museong);
    expect(p.trapsLeft).toBe(0);
  });
});
