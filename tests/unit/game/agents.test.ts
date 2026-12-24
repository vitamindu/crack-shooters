import { describe, expect, it } from 'vitest';
import { AGENTS } from '../../../src/data/agents';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { NO_ITEM_INPUT, createMatch, matchWorlds, startRound, stepMatch } from '../../../src/game/match';
import { createPlayer, damagePlayer, emptyInput, regenPlayer, type PlayerState } from '../../../src/game/player';
import { emptyCombatInput } from '../../../src/game/weapons';
import { anchorShotDamage } from '../../../src/game/anchor';
import { launch } from '../../../src/game/throwables';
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

  it('0.25초 동안 5m쯤 가고, 끝나면 뛰는 속도로 돌아온다. 한 번만 쓸 수 있다', () => {
    const { st, go } = make();
    const { x, z } = st.player;
    expect(go({ skill: true }).filter((e) => e.type === 'dash')).toHaveLength(1);
    go({}, 14);
    expect(st.player.dashLeft).toBe(0);
    expect(dist(st.player, x, z)).toBeGreaterThan(4.5);
    expect(dist(st.player, x, z)).toBeLessThan(5.5);
    expect(Math.hypot(st.player.vx, st.player.vz)).toBeLessThan(5.6);
    expect(go({ skill: true }).filter((e) => e.type === 'dash')).toHaveLength(0);
    expect(st.player.dashReady).toBe(false);
  });

  it('조이스틱을 미는 쪽으로 간다', () => {
    const { st, go } = make();
    const yaw = st.player.yaw;
    go({ skill: true, moveX: -0.5 });
    expect(st.player.dashX).toBeCloseTo(-Math.cos(yaw) * 20);
    expect(st.player.dashZ).toBeCloseTo(Math.sin(yaw) * 20);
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
    expect([st.player.dashReady, st.player.dashKills]).toEqual([false, 1]);
    kill(2);
    expect([st.player.dashReady, st.player.dashKills]).toEqual([true, 0]);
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
    p.pitch = -Math.atan2(1.6 - 0.4, d);
    return { ...m, owner };
  };

  it('설치하고 걸어 나갔다가 눌러서 돌아온다. 앵커는 남고 20초 동안 다시 못 쓴다', () => {
    const { st, go } = make();
    const home = [st.player.x, st.player.y, st.player.z];
    expect(go({ skill: true }).find((e) => e.type === 'anchor')).toMatchObject({ act: 'place', id: 0 });
    // 두 번 눌러도 바로 이동하지 않는다
    expect(go({ skill: true }).some((e) => e.type === 'anchor')).toBe(false);
    go({ moveY: 1 }, 90);
    expect(Math.hypot(st.player.x - home[0]!, st.player.z - home[2]!)).toBeGreaterThan(5);
    expect(go({ skill: true }).find((e) => e.type === 'anchor')).toMatchObject({ act: 'teleport', pos: home });
    expect([st.player.x, st.player.z]).toEqual([home[0], home[2]]);
    expect(st.player.anchor).not.toBeNull();
    // 나타난 직후에는 못 쏜다
    expect(go({ fire: true }, 25).some((e) => e.type === 'shot')).toBe(false);
    go({}, 60 * 19);
    expect(go({ skill: true }).some((e) => e.type === 'anchor')).toBe(false);
    go({}, 60);
    expect(go({ skill: true }).some((e) => e.type === 'anchor')).toBe(true);
  });

  it('15m보다 멀면 이동하지 못한다. 회수하면 다시 설치할 수 있다', () => {
    const { st, go } = make();
    go({ skill: true });
    go({}, 70);
    const far = st.player.anchor!;
    st.player.anchor = { ...far, pos: [far.pos[0] + 15.5, far.pos[1], far.pos[2]] };
    expect(go({ skill: true }).some((e) => e.type === 'anchor')).toBe(false);
    expect(go({ recall: true }).find((e) => e.type === 'anchor')).toMatchObject({ act: 'recall' });
    expect(st.player.anchor).toBeNull();
    expect(go({ skill: true }).find((e) => e.type === 'anchor')).toMatchObject({ act: 'place' });
  });

  it('공중에서는 설치하지 못하고, 떨어지다 이동해도 낙하 피해가 없다', () => {
    const { st, go } = make();
    go({ jump: true });
    go({}, 5);
    expect(go({ skill: true }).some((e) => e.type === 'anchor')).toBe(false);
    go({}, 90);
    go({ skill: true });
    go({}, 70);
    st.player.y += 12;
    st.player.grounded = false;
    st.player.peakY = st.player.y;
    go({}, 20);
    expect(go({ skill: true }).some((e) => e.type === 'anchor')).toBe(true);
    go({}, 20);
    expect(st.player.health).toBe(100);
  });

  it('상대는 총과 칼과 수류탄으로 부술 수 있고, 부서지면 30초 동안 다시 설치하지 못한다', () => {
    const shot = facing(6);
    const hits = [];
    for (let i = 0; i < 10 && shot.owner.p.anchor; i++) hits.push(...shot.go({ fire: true }), ...shot.go({}, 20));
    const an = hits.filter((e) => e.type === 'anchorHit');
    expect(an.at(-1)).toMatchObject({ id: shot.owner.id, by: 0, broken: true });
    expect(an.length).toBeGreaterThan(1);
    expect(shot.owner.p.anchorCool).toBeGreaterThan(28);

    const knife = facing(1);
    knife.go({ selectSlot: 'melee' });
    const cuts = knife.go({ fire: true }, 90);
    expect(cuts.some((e) => e.type === 'anchorHit')).toBe(true);

    const nade = facing(3);
    const [x, y, z] = nade.owner.p.anchor!.pos;
    nade.st.projectiles.push({ ...launch(99, 'grenade', x + 0.5, y + 0.5, z, 0, 0, 0, 0), vx: 0, vy: 0, vz: 0, fuse: 0.01, owner: 0 });
    expect(nade.go({}, 2).some((e) => e.type === 'anchorHit' && e.broken)).toBe(true);
  });

  it('아군과 주인은 부수지 못하고, 벽 뒤 앵커는 맞지 않는다', () => {
    const ally = facing(6, 'us');
    expect(ally.go({ fire: true }, 120).some((e) => e.type === 'anchorHit')).toBe(false);
    expect(ally.owner.p.anchor!.hp).toBe(80);
    const pellet = { end: [0, 1, -3] as [number, number, number], normal: null, holes: [] };
    const a = { pos: [0, 0.6, -5] as [number, number, number], hp: 80 };
    expect(anchorShotDamage(a, 'viper', [0, 1, 0], [pellet])).toBe(0);
    const through = { ...pellet, end: [0, 1, -9] as [number, number, number] };
    const clean = anchorShotDamage(a, 'viper', [0, 1, 0], [through]);
    expect(clean).toBeGreaterThan(20);
    expect(anchorShotDamage(a, 'viper', [0, 1, 0], [{ ...through, holes: [{ point: [0, 1, -2], normal: [0, 0, 1] }] }])).toBeLessThan(clean);
  });

  it('죽거나 라운드가 바뀌면 사라진다. 다른 요원은 설치하지 못한다', () => {
    const { st, go } = make();
    go({ skill: true });
    st.player.alive = false;
    go({});
    expect(st.player.anchor).toBeNull();
    const b = make('lee', 'bomb');
    b.go({ skill: true });
    expect(b.st.player.anchor).not.toBeNull();
    startRound(TWINROOF_MAP, b.st, 2);
    expect([b.st.player.anchor, b.st.player.anchorCool]).toEqual([null, 0]);
    expect(make('h').go({ skill: true }).some((e) => e.type === 'anchor')).toBe(false);
  });
});
