/** 날아가는 것(DR. WOO의 화염병, MUSEONG의 물감포 포탄)의 수치. 바꾸면 docs/00-spec.md §P도 같이 고친다. */
export type ProjectileId = 'molotov' | 'rocket';

export const THROW = {
  /** 던지는 속도(m/s)와 위로 더하는 각도(도) */
  speed: 15,
  upAngle: 8,
  gravity: 14,
  /** 반지름(m) */
  radius: 0.07,
  /** 튕길 때 남는 속도 비율(수직) / 바닥 마찰(수평) */
  restitution: 0.45,
  friction: 0.75,
  /** 궤적 미리보기 시간(초) */
  previewTime: 2.5,
} as const;

/** fuse: 아무 데도 안 닿았을 때 깨지는 시간(보통은 닿자마자) */
export const MOLOTOV = { name: '화염병', fuse: 4 } as const;
