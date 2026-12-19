import { describe, expect, it } from 'vitest';
import { BOMB_MODE } from '../../../src/data/match';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import type { BotDifficulty } from '../../../src/data/bots';
import { canSee } from '../../../src/game/bots';
import { worldFromMap } from '../../../src/game/map';
import { createPlayer, emptyInput } from '../../../src/game/player';
import { NO_ITEM_INPUT, createMatch, matchWorlds, stepMatch, type MatchEvent, type MatchOptions, type MatchState } from '../../../src/game/match';
import { createSmoke } from '../../../src/game/throwables';
import { emptyCombatInput } from '../../../src/game/weapons';
import { DT } from './helpers';

const MAP = TWINROOF_MAP;
const WORLDS = matchWorlds(MAP);
const WORLD = worldFromMap(MAP);

/** 나를 서쪽 건물 안에 숨긴다(봇 시야가 벽에 막히고, 맞아도 죽지 않는다) */
function hide(st: MatchState): void {
  Object.assign(st.player, { x: -12, y: 0, z: 6, vx: 0, vy: 0, vz: 0, peakY: 0, grounded: true, invulnerable: 1e9 });
}

/** until이 참이 되거나 시간이 다 될 때까지 돌린다. 나는 아무것도 하지 않는다 */
function runUntil(st: MatchState, seconds: number, until: (e: MatchEvent) => boolean, each?: () => void): { t: number; ev: MatchEvent[] } {
  const ev: MatchEvent[] = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    each?.();
    const out = stepMatch(MAP, WORLDS, st, { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false, yaw: st.player.yaw, pitch: st.player.pitch }, DT);
    ev.push(...out);
    if (out.some(until)) return { t: (i + 1) * DT, ev };
  }
  return { t: Infinity, ev };
}

function create(mode: 'bomb' | 'tdm', side: 'attack' | 'defend', seed: number, opts: Partial<MatchOptions>): MatchState {
  return createMatch(MAP, mode, side, seed, opts);
}

describe('봇 시야 (K-1)', () => {
  const eye = [0, 1.62, 15] as const;
  it('앞에 열린 곳의 적은 보이고, 등 뒤나 벽 뒤는 안 보인다', () => {
    const t = createPlayer({ pos: [0, 0, 5], yaw: 0 });
    expect(canSee(WORLD, [], eye, 0, t, true)).toBe(true);
    expect(canSee(WORLD, [], eye, Math.PI, t, true)).toBe(false);
    expect(canSee(WORLD, [], eye, Math.PI, t, false)).toBe(true);
    // 서쪽 건물(x -16~-8) 너머
    const behind = createPlayer({ pos: [-20, 0, 6], yaw: 0 });
    expect(canSee(WORLD, [], [0, 1.62, 6], Math.PI / 2, behind, true)).toBe(false);
  });

  it('연막 너머는 안 보인다', () => {
    const t = createPlayer({ pos: [0, 0, 5], yaw: 0 });
    const smoke = createSmoke(1, 0, 1, 10);
    expect(canSee(WORLD, [smoke], eye, 0, t, true)).toBe(false);
  });
});

describe('봇 폭파 행동 (K-1)', () => {
  it('공격 봇이 지점까지 가서 폭탄을 설치한다', () => {
    for (const seed of [1, 2, 3]) {
      const st = create('bomb', 'defend', seed, { teamSize: 1 });
      const carrier = st.bomb.carrier;
      const r = runUntil(st, BOMB_MODE.buyTime + 50, (e) => e.type === 'planted', () => hide(st));
      expect(r.t, `seed ${seed}`).toBeLessThan(BOMB_MODE.buyTime + 50);
      expect(r.ev.find((e) => e.type === 'planted')).toMatchObject({ by: carrier });
    }
  });

  it('수비 봇이 설치된 폭탄으로 가서 해체한다', () => {
    for (const [x, z] of [[-26, -11], [25, -10]] as const) {
      const st = create('bomb', 'attack', 4, { teamSize: 1 });
      runUntil(st, BOMB_MODE.buyTime + 0.1, () => false, () => hide(st));
      Object.assign(st.bomb, { status: 'planted', carrier: null, pos: [x, 0, z], site: x < 0 ? 'A' : 'B', timer: BOMB_MODE.bombTimer });
      st.phase = 'planted';
      st.phaseLeft = BOMB_MODE.bombTimer;
      const r = runUntil(st, BOMB_MODE.bombTimer, (e) => e.type === 'defused', () => hide(st));
      expect(r.t, `${x},${z}`).toBeLessThan(BOMB_MODE.bombTimer);
    }
  });

  it('폭탄을 든 내가 죽으면 아군 봇이 주우러 간다', () => {
    const st = create('bomb', 'attack', 5, { teamSize: 3 });
    runUntil(st, BOMB_MODE.buyTime + 0.1, () => false);
    st.player.health = 1;
    Object.assign(st.player, { invulnerable: 0 });
    // 낙하 대신 직접 죽인다
    st.player.alive = false;
    const r = runUntil(st, 8, (e) => e.type === 'bombPickup');
    expect(r.t).toBeLessThan(8);
    expect(st.bots.find((b) => b.id === st.bomb.carrier)?.team).toBe('us');
  });
});

describe('봇 교전 (K-1)', () => {
  /** 열린 곳 20m 앞에 나를 세우고, 처음 맞을 때까지 걸린 시간 */
  function firstHit(difficulty: BotDifficulty, seed: number): number {
    const st = create('tdm', 'attack', seed, { teamSize: 1, difficulty });
    const bot = st.bots[0]!;
    const place = () => {
      Object.assign(bot.p, { x: 0, y: 0, z: 0, vx: 0, vz: 0 });
      Object.assign(st.player, { x: 0, y: 0, z: 20, vx: 0, vz: 0, health: 100, invulnerable: 0 });
    };
    place();
    bot.brain.yaw = 0; // 남쪽(+Z)은 등 뒤. 나를 보려면 돌아야 한다
    bot.brain.heard = [0, 0, 20];
    bot.brain.heardAge = 0;
    const r = runUntil(st, 10, (e) => e.type === 'playerHurt', () => {
      Object.assign(st.player, { x: 0, z: 20, vx: 0, vz: 0 });
    });
    return r.t;
  }

  it('보이는 적을 쏴서 맞힌다(피해 방향이 같이 온다)', () => {
    const st = create('tdm', 'attack', 1, { teamSize: 1 });
    const bot = st.bots[0]!;
    Object.assign(bot.p, { x: 0, y: 0, z: 0 });
    bot.brain.yaw = Math.PI;
    Object.assign(st.player, { x: 0, y: 0, z: 12 });
    const r = runUntil(st, 4, (e) => e.type === 'playerHurt', () => Object.assign(st.player, { x: 0, z: 12, vx: 0, vz: 0 }));
    expect(r.t).toBeLessThan(4);
    const hurt = r.ev.find((e) => e.type === 'playerHurt');
    expect(hurt).toMatchObject({ cause: 'shot' });
    expect(hurt && 'from' in hurt && hurt.from?.[2]).toBeCloseTo(0, 0);
  });

  it('어려움은 쉬움보다 빨리 맞힌다', () => {
    const seeds = [1, 2, 3, 4, 5];
    const avg = (d: BotDifficulty) => seeds.reduce((a, s) => a + Math.min(10, firstHit(d, s)), 0) / seeds.length;
    const easy = avg('easy');
    const hard = avg('hard');
    expect(hard).toBeLessThan(easy);
    expect(hard).toBeLessThan(2);
  });

  it('5대5 데스매치: 봇끼리 싸워 양 팀 모두 킬이 나고, 같은 시드면 결과가 같다', () => {
    const play = (seed: number) => {
      const st = create('tdm', 'attack', seed, { teamSize: 5 });
      runUntil(st, 60, () => false, () => hide(st));
      return { ...st.score };
    };
    const a = play(9);
    expect(a.us).toBeGreaterThan(0);
    expect(a.them).toBeGreaterThan(0);
    expect(play(9)).toEqual(a);
  });

  it('5대5 폭파: 라운드가 끝까지 진행된다(봇만으로)', () => {
    const st = create('bomb', 'attack', 2, { teamSize: 5 });
    st.player.alive = false; // 나는 처음부터 빠진다: 아군 봇이 폭탄을 주워 간다
    const r = runUntil(st, BOMB_MODE.buyTime + BOMB_MODE.roundTime + BOMB_MODE.bombTimer + 1, (e) => e.type === 'roundEnd');
    expect(r.t).toBeLessThan(Infinity);
    expect(r.ev.some((e) => e.type === 'kill')).toBe(true);
  });
});
