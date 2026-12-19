/**
 * 폭파 모드 점수·진영·연장 규칙(docs/00-spec.md D2, D-1, §D-2 D2-5·D2-6). 순수 함수만.
 * 팀은 'us'(나) / 'them'(상대). 라운드 번호는 1부터.
 */
import { BOMB_MODE, OVERTIME } from '../data/match';
import type { Side } from './map';

export type Team = 'us' | 'them';

export interface Score {
  us: number;
  them: number;
}

export function otherSide(s: Side): Side {
  return s === 'attack' ? 'defend' : 'attack';
}

/** 정규 라운드가 끝났는데 동점인가(연장 여부) */
export function isOvertimeRound(round: number): boolean {
  return round > BOMB_MODE.regulationRounds;
}

/**
 * round번째 라운드에서 우리 팀 진영.
 * 정규: 1~6 시작 진영, 7~12 반대. 연장: 3라운드 묶음마다 교대하고 첫 묶음은 시작 진영(정규 후반과 반대).
 */
export function sideFor(round: number, start: Side): Side {
  if (!isOvertimeRound(round)) return round <= BOMB_MODE.halfRounds ? start : otherSide(start);
  const block = Math.floor((round - BOMB_MODE.regulationRounds - 1) / OVERTIME.swapEvery);
  return block % 2 === 0 ? start : otherSide(start);
}

/** 연장 점수(정규 6:6 뒤부터 센 승수) */
export function overtimeScore(score: Score): Score {
  const base = BOMB_MODE.halfRounds;
  return { us: score.us - base, them: score.them - base };
}

/** 지금 점수로 경기가 끝났으면 이긴 팀, 아니면 null */
export function matchWinner(score: Score, roundsPlayed: number): Team | null {
  if (roundsPlayed <= BOMB_MODE.regulationRounds) {
    if (score.us >= BOMB_MODE.winRounds) return 'us';
    if (score.them >= BOMB_MODE.winRounds) return 'them';
    return null;
  }
  const ot = overtimeScore(score);
  if (ot.us >= OVERTIME.minWins && ot.us - ot.them >= OVERTIME.lead) return 'us';
  if (ot.them >= OVERTIME.minWins && ot.them - ot.us >= OVERTIME.lead) return 'them';
  return null;
}
