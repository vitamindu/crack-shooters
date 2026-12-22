/**
 * 랭크(§O O-11~O-13): 티어와 점수 수치. 점수 하나(0부터)가 티어·단계를 정한다.
 */
export const RANK = {
  /** 한 단계의 점수 */
  perLevel: 100,
  /** 티어마다 단계 수(크래커는 단계 없음) */
  levels: 3,
  /** 이기면 min~max, 그 안의 자리는 활약이 정한다(지면·비기면도 같다) */
  win: { min: 45, max: 105 },
  loss: { min: -100, max: -40 },
  draw: { min: -15, max: 30 },
  /** 탈주자가 잃는 점수 */
  leave: -120,
} as const;

export interface TierInfo {
  id: string;
  name: string;
  /** 엠블럼 색(밝은 쪽·어두운 쪽) */
  light: string;
  dark: string;
}

/** 낮은 티어부터. 마지막(크래커)은 단계 없이 계속 쌓인다 */
export const TIERS: readonly TierInfo[] = [
  { id: 'bronze', name: '브론즈', light: '#d99a6a', dark: '#7a4526' },
  { id: 'silver', name: '실버', light: '#dbe3ec', dark: '#7b8796' },
  { id: 'gold', name: '골드', light: '#ffdc7a', dark: '#b27a16' },
  { id: 'platinum', name: '플레티넘', light: '#8ff0e0', dark: '#1f8b86' },
  { id: 'diamond', name: '다이아몬드', light: '#a9c8ff', dark: '#3a5fd0' },
  { id: 'ascendant', name: '초월자', light: '#9df5a8', dark: '#1f8a48' },
  { id: 'immortal', name: '불멸', light: '#ff8f9c', dark: '#a01c3c' },
  { id: 'cracker', name: '크래커', light: '#fff0b0', dark: '#e0451f' },
];
