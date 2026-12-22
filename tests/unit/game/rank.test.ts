import { describe, expect, it } from 'vitest';
import { CRACKER_AT, applyRank, performance, rankDelta, rankOf } from '../../../src/game/rank';
import type { FighterStats } from '../../../src/game/stats';

const f = (id: number, kills: number, damage: number, left = false): FighterStats => ({
  id, name: `p${id}`, team: id % 2 ? 'us' : 'them', kills, deaths: 0, assists: 0, damage, headKills: 0, plants: 0, defuses: 0, left,
});

describe('랭크 티어(O-11)', () => {
  it('0점은 브론즈 1, 100점마다 한 단계, 300점마다 다음 티어', () => {
    expect(rankOf(0).name).toBe('브론즈 1');
    expect(rankOf(99)).toMatchObject({ name: '브론즈 1', into: 99 });
    expect(rankOf(100).name).toBe('브론즈 2');
    expect(rankOf(299).name).toBe('브론즈 3');
    expect(rankOf(300).name).toBe('실버 1');
    expect(rankOf(2099).name).toBe('불멸 3');
  });
  it('크래커는 2100점부터, 단계 없이 계속 쌓인다', () => {
    expect(CRACKER_AT).toBe(2100);
    expect(rankOf(2100)).toMatchObject({ name: '크래커', level: null, into: 0 });
    expect(rankOf(3456)).toMatchObject({ name: '크래커', into: 1356 });
  });
});

describe('랭크 점수(O-12·O-13)', () => {
  it('승리 45~105, 패배 -100~-40, 무승부 -15~30', () => {
    expect([0, 0.5, 1].map((p) => rankDelta('win', p, false))).toEqual([45, 75, 105]);
    expect([0, 0.5, 1].map((p) => rankDelta('loss', p, false))).toEqual([-100, -70, -40]);
    expect([0, 1].map((p) => rankDelta('draw', p, false))).toEqual([-15, 30]);
  });
  it('탈주자 -120, 우리 팀에 탈주자가 있으면 져도 0점·이기면 그대로', () => {
    expect(rankDelta('leave', 1, false)).toBe(-120);
    expect(rankDelta('loss', 0, true)).toBe(0);
    expect(rankDelta('draw', 0, true)).toBe(0);
    expect(rankDelta('win', 0.5, true)).toBe(75);
  });
  it('0점 밑으로 내려가지 않는다', () => {
    expect(applyRank(30, -120)).toBe(0);
    expect(applyRank(250, 75)).toBe(325);
  });
  it('활약: 평균이면 0.5, 두 배면 1, 0이면 0. 나간 사람은 평균에서 뺀다', () => {
    expect(performance([f(1, 5, 500), f(2, 5, 500)], 1)).toBeCloseTo(0.5);
    expect(performance([f(1, 10, 1000), f(2, 0, 0)], 1)).toBe(1);
    expect(performance([f(1, 10, 1000), f(2, 0, 0)], 2)).toBe(0);
    expect(performance([f(1, 5, 500), f(2, 5, 500), f(3, 0, 0, true)], 1)).toBeCloseTo(0.5);
    expect(performance([f(1, 0, 0), f(2, 0, 0)], 1)).toBe(0.5);
  });
});
