/** 투척물 수치. 바꾸면 docs/00-spec.md §E-1도 같이 고친다. */
export type ThrowableId = 'grenade' | 'smoke' | 'flash';

export const THROW = {
  /** 던지는 속도(m/s)와 위로 더하는 각도(도) */
  speed: 15,
  upAngle: 8,
  gravity: 14,
  /** 투척물 반지름(m) */
  radius: 0.07,
  /** 튕길 때 남는 속도 비율(수직) / 바닥 마찰(수평) */
  restitution: 0.45,
  friction: 0.75,
  /** 다시 던지기까지(초): 경기 / 연습 */
  cooldown: 0.5,
  practiceCooldown: 1.0,
  /** 궤적 미리보기 시간(초) */
  previewTime: 2.5,
} as const;

export const GRENADE = { name: '수류탄', fuse: 3, maxDamage: 100, radius: 5 } as const;
export const SMOKE = { name: '연막', fuse: 1.5, radius: 4, duration: 15 } as const;
export const FLASH = {
  name: '섬광',
  fuse: 1.5,
  /** 최대 실명 시간(초), 효과 거리(m) */
  maxDuration: 3,
  range: 25,
  /** 바라보는 각도별 배율: 정면(60° 안) / 옆(90°) / 뒤 */
  front: 1,
  side: 0.5,
  back: 0.15,
} as const;

export const THROWABLE_ORDER: readonly ThrowableId[] = ['grenade', 'smoke', 'flash'];
export const THROWABLE_NAME: Record<ThrowableId, string> = { grenade: GRENADE.name, smoke: SMOKE.name, flash: FLASH.name };
export const THROWABLE_COUNT: Record<ThrowableId, number> = { grenade: 1, smoke: 1, flash: 2 };
