/** 경기 규칙 수치(docs/00-spec.md §D, §D-2). 바꾸면 문서도 같이 고친다. */

export const BOMB_MODE = {
  /** 정규 라운드 수(먼저 winRounds승). 6:6이면 연장 */
  regulationRounds: 12,
  winRounds: 7,
  /** 이 라운드 수 뒤 진영 교대 */
  halfRounds: 6,
  /** 구매 단계(초, §E-2 E2-8) */
  buyTime: 15,
  roundTime: 105,
  endTime: 5,
  plantTime: 3,
  defuseTime: 5,
  bombTimer: 40,
  /** 해체 가능 거리(m, 수평) */
  defuseRange: 1.5,
  /** 떨어진 폭탄 줍는 거리(m) */
  pickupRange: 1.0,
  bombDamage: 500,
  bombRadius: 12,
} as const;

export const OVERTIME = {
  /** 연장 승리: 연장 승수 minWins 이상 + lead점 차 이상 */
  minWins: 3,
  lead: 2,
  /** 연장에서 진영 교대 간격(라운드) */
  swapEvery: 3,
} as const;

export const TDM = {
  killTarget: 50,
  timeLimit: 480,
  respawnDelay: 3,
  /** 태어난 뒤 무적(초). 내가 먼저 쏘거나 칼질·투척을 하면 바로 풀린다(스폰킬 방지) */
  invulnerable: 3,
  /** 태어날 때 자동으로 입는 방어구 */
  armor: 50,
  /** 킬하면 죽은 자리에 떨어지는 힐팩: 사라지기까지(초), 줍는 거리(수평 m·높이 차 m). 먹으면 체력과 방어구(armor)가 가득 찬다 */
  healLife: 7.5,
  healRange: 1.2,
  healRangeY: 1.5,
} as const;

/** 한 팀 최대 인원(B2). 메뉴에서 1·3·5대로 고른다 */
export const TEAM_SIZE = 5;
export const TEAM_SIZES: readonly number[] = [1, 3, 5];

/** 점수판 점수와 MVP(§J-5 J5-2) */
export const STATS = {
  killScore: 200,
  assistScore: 50,
  /** 준 피해 1당 */
  damageScore: 1,
  plantScore: 100,
  defuseScore: 100,
} as const;
