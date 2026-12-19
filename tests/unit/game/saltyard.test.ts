/** 3지점 맵 SALTYARD에서 봇 폭파 행동(§G-1-2 G2-4) */
import { describe, expect, it } from 'vitest';
import { BOMB_MODE } from '../../../src/data/match';
import { SALTYARD_MAP } from '../../../src/data/maps/saltyard';
import { MATCH_MAPS, matchMapById } from '../../../src/data/maps/index';
import { emptyInput } from '../../../src/game/player';
import { NO_ITEM_INPUT, createMatch, matchWorlds, stepMatch, type MatchEvent, type MatchState } from '../../../src/game/match';
import { emptyCombatInput } from '../../../src/game/weapons';
import { DT } from './helpers';

const MAP = SALTYARD_MAP;
const WORLDS = matchWorlds(MAP);

/** 나를 서쪽 창고 안에 숨긴다(봇 시야가 벽에 막히고, 맞아도 죽지 않는다) */
function hide(st: MatchState): void {
  Object.assign(st.player, { x: -19, y: 0, z: 6, vx: 0, vy: 0, vz: 0, peakY: 0, grounded: true, invulnerable: 1e9 });
}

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

describe('SALTYARD 3지점', () => {
  it('맵 목록에 있고 id로 찾는다', () => {
    expect(MATCH_MAPS.map((m) => m.id)).toContain('saltyard');
    expect(matchMapById('saltyard')).toBe(SALTYARD_MAP);
    expect(matchMapById('없음').id).toBe('twinroof');
    expect(MAP.match!.sites.map((s) => s.id)).toEqual(['A', 'B', 'C']);
  });

  it('공격 봇이 라운드마다 세 지점 중 하나로 가서 설치한다(세 지점 모두 나온다)', () => {
    const sites = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const st = createMatch(MAP, 'bomb', 'defend', seed, { teamSize: 1 });
      const target = st.targetSite;
      const r = runUntil(st, BOMB_MODE.buyTime + 60, (e) => e.type === 'planted', () => hide(st));
      expect(r.t, `seed ${seed} → ${target}`).toBeLessThan(BOMB_MODE.buyTime + 60);
      const planted = r.ev.find((e) => e.type === 'planted');
      expect(planted && 'site' in planted ? planted.site : null).toBe(target);
      sites.add(target);
    }
    expect([...sites].sort()).toEqual(['A', 'B', 'C']);
  });

  it('수비 봇이 어느 지점이든 설치된 폭탄으로 가서 해체한다', () => {
    for (const site of MAP.match!.sites) {
      const st = createMatch(MAP, 'bomb', 'attack', 4, { teamSize: 1 });
      runUntil(st, BOMB_MODE.buyTime + 0.1, () => false, () => hide(st));
      Object.assign(st.bomb, { status: 'planted', carrier: null, pos: site.plant, site: site.id, timer: BOMB_MODE.bombTimer });
      st.phase = 'planted';
      st.phaseLeft = BOMB_MODE.bombTimer;
      const r = runUntil(st, BOMB_MODE.bombTimer, (e) => e.type === 'defused', () => hide(st));
      expect(r.t, site.id).toBeLessThan(BOMB_MODE.bombTimer);
    }
  });

  it('5대5 폭파: 봇만으로 라운드가 끝까지 진행된다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 3, { teamSize: 5 });
    st.player.alive = false;
    const r = runUntil(st, BOMB_MODE.buyTime + BOMB_MODE.roundTime + BOMB_MODE.bombTimer + 1, (e) => e.type === 'roundEnd');
    expect(r.t).toBeLessThan(Infinity);
    expect(r.ev.some((e) => e.type === 'kill')).toBe(true);
  });

  it('5대5 데스매치: 넓은 맵에서도 양 팀 모두 킬이 난다', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 5, { teamSize: 5 });
    runUntil(st, 90, () => false, () => hide(st));
    expect(st.score.us).toBeGreaterThan(0);
    expect(st.score.them).toBeGreaterThan(0);
  });
});
