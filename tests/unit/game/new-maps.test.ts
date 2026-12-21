/** v0.10.0 새 맵: SUNSHRINE(폭파 2지점 + 데스매치), TIDEWORKS·CINDERFORGE(데스매치 전용) (§G-1-2) */
import { describe, expect, it } from 'vitest';
import { BOMB_MODE } from '../../../src/data/match';
import { CINDERFORGE_MAP } from '../../../src/data/maps/cinderforge';
import { MAP_INFO, MATCH_MAPS, isMatchMapId, mapAllowsMode, mapForMode, matchMapById } from '../../../src/data/maps/index';
import { SUNSHRINE_MAP } from '../../../src/data/maps/sunshrine';
import { TIDEWORKS_MAP } from '../../../src/data/maps/tideworks';
import type { MapData } from '../../../src/game/map';
import { emptyInput } from '../../../src/game/player';
import { NO_ITEM_INPUT, createMatch, matchWorlds, stepMatch, type MatchEvent, type MatchState } from '../../../src/game/match';
import { emptyCombatInput } from '../../../src/game/weapons';
import { DT } from './helpers';

/** 나를 바깥 덩어리 꼭대기에 올려 둔다(맞아도 죽지 않는다) */
function hide(st: MatchState, at: readonly [number, number, number]): void {
  Object.assign(st.player, { x: at[0], y: at[1], z: at[2], vx: 0, vy: 0, vz: 0, peakY: at[1], grounded: true, invulnerable: 1e9 });
}

function runUntil(map: MapData, st: MatchState, seconds: number, until: (e: MatchEvent) => boolean, each?: () => void): { t: number; ev: MatchEvent[] } {
  const worlds = matchWorlds(map);
  const ev: MatchEvent[] = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    each?.();
    const out = stepMatch(map, worlds, st, { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false, yaw: st.player.yaw, pitch: st.player.pitch }, DT);
    ev.push(...out);
    if (out.some(until)) return { t: (i + 1) * DT, ev };
  }
  return { t: Infinity, ev };
}

describe('맵 목록과 모드', () => {
  it('새 맵 셋이 목록에 있고 id로 찾는다', () => {
    for (const m of [SUNSHRINE_MAP, TIDEWORKS_MAP, CINDERFORGE_MAP]) {
      expect(MATCH_MAPS).toContain(m);
      expect(isMatchMapId(m.id)).toBe(true);
      expect(matchMapById(m.id)).toBe(m);
    }
    expect(Object.keys(MAP_INFO).sort()).toEqual(MATCH_MAPS.map((m) => m.id).sort());
  });

  it('데스매치 전용 맵은 폭파 모드에서 못 고르고, 기본 맵으로 바뀐다', () => {
    expect(mapAllowsMode('tideworks', 'bomb')).toBe(false);
    expect(mapAllowsMode('cinderforge', 'bomb')).toBe(false);
    expect(mapAllowsMode('tideworks', 'tdm')).toBe(true);
    expect(mapAllowsMode('sunshrine', 'bomb')).toBe(true);
    expect(mapAllowsMode('없음', 'tdm')).toBe(false);
    expect(mapForMode('cinderforge', 'bomb')).toBe('twinroof');
    expect(mapForMode('cinderforge', 'tdm')).toBe('cinderforge');
    expect(mapForMode('sunshrine', 'bomb')).toBe('sunshrine');
  });

  it('폭파를 할 수 있는 맵에는 지점이 있고, 데스매치 전용 맵에는 없다', () => {
    for (const m of MATCH_MAPS) {
      const sites = m.match!.sites.length;
      if (mapAllowsMode(m.id, 'bomb')) expect(sites, m.id).toBeGreaterThanOrEqual(2);
      else expect(sites, m.id).toBe(0);
    }
  });
});

describe('SUNSHRINE 폭파', () => {
  const MAP = SUNSHRINE_MAP;
  const HIDE = [-30, 8, -27] as const;

  it('공격 봇이 A·B 두 지점 모두에 설치한다', () => {
    const sites = new Set<string>();
    for (const seed of [1, 7, 8, 10]) {
      const st = createMatch(MAP, 'bomb', 'defend', seed, { teamSize: 1 });
      const target = st.targetSite;
      const r = runUntil(MAP, st, BOMB_MODE.buyTime + 80, (e) => e.type === 'planted', () => hide(st, HIDE));
      expect(r.t, `seed ${seed} → ${target}`).toBeLessThan(BOMB_MODE.buyTime + 80);
      sites.add(target);
    }
    expect([...sites].sort()).toEqual(['A', 'B']);
  });

  it('수비 봇이 어느 지점이든 설치된 폭탄으로 가서 해체한다', () => {
    for (const site of MAP.match!.sites) {
      const st = createMatch(MAP, 'bomb', 'attack', 4, { teamSize: 1 });
      runUntil(MAP, st, BOMB_MODE.buyTime + 0.1, () => false, () => hide(st, HIDE));
      Object.assign(st.bomb, { status: 'planted', carrier: null, pos: site.plant, site: site.id, timer: BOMB_MODE.bombTimer });
      st.phase = 'planted';
      st.phaseLeft = BOMB_MODE.bombTimer;
      const r = runUntil(MAP, st, BOMB_MODE.bombTimer, (e) => e.type === 'defused', () => hide(st, HIDE));
      expect(r.t, site.id).toBeLessThan(BOMB_MODE.bombTimer);
    }
  });
});

describe.each([
  { map: SUNSHRINE_MAP, at: [-30, 8, -27] as const },
  { map: TIDEWORKS_MAP, at: [-30, 6, 20] as const },
  { map: CINDERFORGE_MAP, at: [-30, 6, 20] as const },
])('$map.id 데스매치', ({ map, at }) => {
  it('5대5: 양 팀 모두 킬이 난다', () => {
    const st = createMatch(map, 'tdm', 'attack', 5, { teamSize: 5 });
    runUntil(map, st, 90, () => false, () => hide(st, at));
    expect(st.score.us).toBeGreaterThan(0);
    expect(st.score.them).toBeGreaterThan(0);
  });
});
