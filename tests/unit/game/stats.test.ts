/** 점수판 기록·MVP(§J-5) */
import { describe, expect, it } from 'vitest';
import { BOMB_MODE, STATS } from '../../../src/data/match';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { emptyInput } from '../../../src/game/player';
import { NO_ITEM_INPUT, createMatch, matchWorlds, stepMatch, type MatchEvent, type MatchState } from '../../../src/game/match';
import { addFighter, emptyBook, mvpOf, noteDamage, noteDeath, notePlant, ranked, statsScore } from '../../../src/game/stats';
import { emptyCombatInput } from '../../../src/game/weapons';
import { DT } from './helpers';

describe('기록 계산', () => {
  const book = () => {
    const b = emptyBook();
    addFighter(b, 1, '가', 'us');
    addFighter(b, 2, '나', 'us');
    addFighter(b, 3, '다', 'them');
    addFighter(b, 4, '라', 'them');
    return b;
  };

  it('킬·데스·어시스트: 같은 목숨에 피해를 준 다른 상대 팀원이 어시스트', () => {
    const b = book();
    noteDamage(b, 1, 3, 40);
    noteDamage(b, 2, 3, 60);
    noteDamage(b, 4, 3, 30); // 같은 팀이 준 피해는 어시스트가 아니다
    noteDeath(b, 3, 2, true);
    expect(b.byId[2]).toMatchObject({ kills: 1, headKills: 1, damage: 60 });
    expect(b.byId[1]).toMatchObject({ kills: 0, assists: 1, damage: 40 });
    expect(b.byId[4]!.assists).toBe(0);
    expect(b.byId[3]!.deaths).toBe(1);
    // 다음 목숨에는 지난 피해가 남지 않는다
    noteDeath(b, 3, 2, false);
    expect(b.byId[1]!.assists).toBe(1);
  });

  it('낙하로 죽으면 데스만, 탈주는 데스 없이 나감 표시', () => {
    const b = book();
    noteDeath(b, 1, null, false);
    noteDeath(b, 2, null, false, true);
    expect(b.byId[1]).toMatchObject({ deaths: 1, left: false });
    expect(b.byId[2]).toMatchObject({ deaths: 0, left: true });
  });

  it('점수와 MVP: 이긴 팀에서 가장 높은 사람, 나간 사람 제외', () => {
    const b = book();
    noteDamage(b, 3, 1, 100);
    noteDeath(b, 1, 3, false);
    notePlant(b, 2);
    expect(statsScore(b.byId[3]!)).toBe(STATS.killScore + 100);
    expect(statsScore(b.byId[2]!)).toBe(STATS.plantScore);
    const list = Object.values(b.byId);
    expect(ranked(list)[0]!.id).toBe(3);
    expect(mvpOf(list, 'us')).toBe(2);
    expect(mvpOf(list, 'draw')).toBe(3);
    noteDeath(b, 3, null, false, true);
    expect(mvpOf(list, 'them')).toBe(4);
  });
});

function run(st: MatchState, seconds: number, until?: (e: MatchEvent) => boolean): MatchEvent[] {
  const worlds = matchWorlds(TWINROOF_MAP);
  const ev: MatchEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    Object.assign(st.player, { x: -12, y: 0, z: 6, vx: 0, vy: 0, vz: 0, peakY: 0, grounded: true, invulnerable: 1e9 });
    const out = stepMatch(TWINROOF_MAP, worlds, st, { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false, yaw: 0, pitch: 0 }, DT);
    ev.push(...out);
    if (until && out.some(until)) break;
  }
  return ev;
}

describe('경기 안 기록', () => {
  it('봇 데스매치: 킬 수가 점수판 킬 합과 같고, 피해·어시스트가 쌓인다', () => {
    const st = createMatch(TWINROOF_MAP, 'tdm', 'attack', 9, { teamSize: 5 });
    expect(Object.keys(st.stats.byId)).toHaveLength(10);
    const ev = run(st, 60);
    const list = Object.values(st.stats.byId);
    const kills = ev.filter((e) => e.type === 'kill' && e.entry.killerTeam !== null && e.entry.killerTeam !== e.entry.victimTeam).length;
    expect(list.reduce((n, s) => n + s.kills, 0)).toBe(kills);
    expect(list.reduce((n, s) => n + s.deaths, 0)).toBe(ev.filter((e) => e.type === 'kill').length);
    expect(list.reduce((n, s) => n + s.damage, 0)).toBeGreaterThan(kills * 50);
    // 팀 킬 합 = 데스매치 점수
    expect(list.filter((s) => s.team === 'us').reduce((n, s) => n + s.kills, 0)).toBe(st.score.us);
  });

  it('폭파: 설치한 봇의 설치 수가 오른다', () => {
    const st = createMatch(TWINROOF_MAP, 'bomb', 'defend', 1, { teamSize: 1 });
    const carrier = st.bomb.carrier!;
    run(st, BOMB_MODE.buyTime + 50, (e) => e.type === 'planted');
    expect(st.stats.byId[carrier]!.plants).toBe(1);
  });
});
