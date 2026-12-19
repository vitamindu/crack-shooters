/** 연습(혼자) 모드 수치 */
export const PRACTICE = {
  /** 죽은 뒤 다시 시작까지(초) */
  respawnDelay: 2,
} as const;

export const DUMMY = {
  maxHealth: 100,
  /** 죽은 뒤 부활까지(초) */
  respawnDelay: 3,
  /** 움직이는 허수아비 속도(m/s) */
  moverSpeed: 2.0,
  /** 피해 숫자 표시 시간(초) */
  damageNumberTime: 0.9,
} as const;
