/** 히트박스(발 기준, 서 있을 때). 앉으면 높이를 crouchHeight/standHeight 비율로 줄인다. 모델도 이 값으로 그린다. */
export const HITBOX = {
  head: { center: [0, 1.58, 0] as const, radius: 0.14 },
  body: { min: [-0.24, 0.9, -0.15] as const, max: [0.24, 1.44, 0.15] as const },
  leg: { min: [-0.2, 0, -0.13] as const, max: [0.2, 0.9, 0.13] as const },
} as const;

/** 맞히기 쉽게 판정만 넓히는 여유(m). 몸·다리는 좌우·앞뒤로, 머리는 반지름에 더한다. 모델 크기는 HITBOX 그대로 */
export const HIT_PAD = { side: 0.04, head: 0.02 } as const;

type Box = { readonly min: readonly [number, number, number]; readonly max: readonly [number, number, number] };
const pad = (b: Box): Box => ({
  min: [b.min[0] - HIT_PAD.side, b.min[1], b.min[2] - HIT_PAD.side],
  max: [b.max[0] + HIT_PAD.side, b.max[1], b.max[2] + HIT_PAD.side],
});

/** 총·칼 판정에 쓰는 히트박스(HITBOX + HIT_PAD) */
export const HIT_SHAPE = {
  head: { center: HITBOX.head.center, radius: HITBOX.head.radius + HIT_PAD.head },
  body: pad(HITBOX.body),
  leg: pad(HITBOX.leg),
} as const;
