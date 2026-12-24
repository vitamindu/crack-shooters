import { describe, expect, it } from 'vitest';
import { AGENTS } from '../../../src/data/agents';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { NO_ITEM_INPUT, createMatch, matchWorlds, stepMatch } from '../../../src/game/match';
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
