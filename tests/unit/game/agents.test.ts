import { describe, expect, it } from 'vitest';
import { AGENTS } from '../../../src/data/agents';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { NO_ITEM_INPUT, createMatch, matchWorlds, startRound, stepMatch } from '../../../src/game/match';
import { createPlayer, damagePlayer, emptyInput, regenPlayer, type PlayerState } from '../../../src/game/player';
import { emptyCombatInput } from '../../../src/game/weapons';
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
    const go = (inp: Partial<typeof NONE & { dash: boolean }>, n = 1) => {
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
    expect(go({ dash: true }).filter((e) => e.type === 'dash')).toHaveLength(1);
    go({}, 14);
    expect(st.player.dashLeft).toBe(0);
    expect(dist(st.player, x, z)).toBeGreaterThan(4.5);
    expect(dist(st.player, x, z)).toBeLessThan(5.5);
    expect(Math.hypot(st.player.vx, st.player.vz)).toBeLessThan(5.6);
    expect(go({ dash: true }).filter((e) => e.type === 'dash')).toHaveLength(0);
    expect(st.player.dashReady).toBe(false);
  });

  it('조이스틱을 미는 쪽으로 간다', () => {
    const { st, go } = make();
    const yaw = st.player.yaw;
    go({ dash: true, moveX: -0.5 });
    expect(st.player.dashX).toBeCloseTo(-Math.cos(yaw) * 20);
    expect(st.player.dashZ).toBeCloseTo(Math.sin(yaw) * 20);
  });

  it('대쉬 중에는 쏘기·점프·장전·무기 바꾸기를 못 하고, 하던 장전은 끊긴다', () => {
    const { st, go } = make();
    st.loadout.secondary!.mag = 3;
    go({ reload: true });
    expect(st.loadout.secondary!.reloading).toBe(true);
    go({ dash: true, fire: true });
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
    go({ dash: true });
    kill(1);
    expect([st.player.dashReady, st.player.dashKills]).toEqual([false, 1]);
    kill(2);
    expect([st.player.dashReady, st.player.dashKills]).toEqual([true, 0]);
  });

  it('폭파 구매 단계에는 못 쓰고, 라운드가 바뀌면 다시 찬다. 다른 요원은 못 쓴다', () => {
    const { st, go } = make('bomb');
    expect(go({ dash: true }).some((e) => e.type === 'dash')).toBe(false);
    st.phaseLeft = 0;
    go({});
    expect(go({ dash: true }).some((e) => e.type === 'dash')).toBe(true);
    startRound(TWINROOF_MAP, st, 2);
    expect([st.player.dashReady, st.player.dashLeft]).toEqual([true, 0]);
    expect(make('tdm', 'h').go({ dash: true }).some((e) => e.type === 'dash')).toBe(false);
  });
});
