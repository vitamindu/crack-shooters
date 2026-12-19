/** 3단계 경기 규칙 수치(docs/00-spec.md §D, §D-2). 바꾸면 문서도 같이 고친다. */

export const BOMB_MODE = {
  /** 정규 라운드 수(먼저 winRounds승). 6:6이면 연장 */
  regulationRounds: 12,
  winRounds: 7,
  /** 이 라운드 수 뒤 진영 교대 */
  halfRounds: 6,
  buyTime: 10,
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
  /** 혼자 수비할 때 임시 자동 설치 시각(본 라운드 시작 후 초, D2-8) */
  soloAutoPlantAt: 20,
} as const;

export const OVERTIME = {
  /** 연장 승리: 연장 승수 minWins 이상 + lead점 차 이상 */
  minWins: 3,
  lead: 2,
  /** 연장에서 진영 교대 간격(라운드) */
  swapEvery: 3,
  /** 연장 시작 돈(경제는 6단계, 지금은 자리만) */
  money: 10000,
} as const;

export const TDM = {
  killTarget: 50,
  timeLimit: 480,
  respawnDelay: 3,
  invulnerable: 2,
  enemyRespawnDelay: 3,
} as const;

export const TEAM_SIZE = 5;

/** 시작 돈(6단계 경제 전까지 자리만) */
export const START_MONEY = 800;
