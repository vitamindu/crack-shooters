/** 히트박스(발 기준, 서 있을 때). 앉으면 높이를 crouchHeight/standHeight 비율로 줄인다. 모델도 이 값으로 그린다. */
export const HITBOX = {
  head: { center: [0, 1.58, 0] as const, radius: 0.14 },
  body: { min: [-0.24, 0.9, -0.15] as const, max: [0.24, 1.44, 0.15] as const },
  leg: { min: [-0.2, 0, -0.13] as const, max: [0.2, 0.9, 0.13] as const },
} as const;
