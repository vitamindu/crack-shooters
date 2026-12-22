/**
 * 랭크 계산(§O O-11~O-13). 순수 함수만(서버·화면 공용).
 */
import { RANK, TIERS, type TierInfo } from '../data/rank';
import { statsScore, type FighterStats } from './stats';

export interface RankView {
  tier: TierInfo;
  /** TIERS에서의 자리(0부터) */
  index: number;
  /** 1~3단계. 크래커는 null */
  level: number | null;
  /** 이 단계에서 쌓은 점수(크래커는 크래커에 오른 뒤 쌓은 점수) */
  into: number;
  /** '골드 2', '크래커' */
  name: string;
}

/** 크래커가 시작되는 점수(2100) */
export const CRACKER_AT = (TIERS.length - 1) * RANK.levels * RANK.perLevel;

export function rankOf(points: number): RankView {
  const p = Math.max(0, Math.floor(points));
  if (p >= CRACKER_AT) {
    const index = TIERS.length - 1;
    const tier = TIERS[index]!;
    return { tier, index, level: null, into: p - CRACKER_AT, name: tier.name };
  }
  const step = Math.floor(p / RANK.perLevel);
  const index = Math.floor(step / RANK.levels);
  const level = (step % RANK.levels) + 1;
  const tier = TIERS[index]!;
  return { tier, index, level, into: p % RANK.perLevel, name: `${tier.name} ${level}` };
}

/**
 * 활약(0~1): 내 점수와 준 피해가 경기 평균의 몇 배인지. 평균이면 0.5, 두 배 이상이면 1, 아무것도 못 하면 0.
 * 평균은 끝까지 남은 사람만으로 낸다(나간 사람의 낮은 기록이 평균을 끌어내리지 않게).
 */
export function performance(list: readonly FighterStats[], id: number): number {
  const me = list.find((s) => s.id === id);
  if (!me) return 0.5;
  const pool = list.filter((s) => !s.left || s.id === id);
  const ratio = (of: (s: FighterStats) => number): number => {
    const avg = pool.reduce((a, s) => a + of(s), 0) / pool.length;
    return avg > 0 ? of(me) / avg : 1;
  };
  return Math.max(0, Math.min(1, (ratio(statsScore) + ratio((s) => s.damage)) / 4));
}

export type RankResult = 'win' | 'loss' | 'draw' | 'leave';

/** 한 판의 점수 변화. teamLeaver: 우리 팀에 탈주자가 있었다(남은 사람은 잃지 않는다) */
export function rankDelta(result: RankResult, perf: number, teamLeaver: boolean): number {
  if (result === 'leave') return RANK.leave;
  const r = RANK[result];
  const d = Math.round(r.min + (r.max - r.min) * Math.max(0, Math.min(1, perf)));
  return teamLeaver ? Math.max(0, d) : d;
}

/** 점수를 더한다. 0점 밑으로 내려가지 않는다 */
export function applyRank(points: number, delta: number): number {
  return Math.max(0, Math.round(points) + delta);
}
