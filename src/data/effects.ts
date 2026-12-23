/** 화면 효과 수치(판정과 무관). 바꾸면 docs/00-spec.md §F-1도 같이 고친다. */

export const CAMERA_FX = {
  /** 계단에서 카메라 높이가 따라가는 시간 상수(초). 클수록 부드럽고 늦다 */
  stepSmoothTime: 0.1,
  /** 따라가는 중 허용하는 최대 높이 차(m) */
  stepMaxOffset: 0.9,
  /** 앉기·일어서기 눈높이 전환 시간 상수(초) */
  crouchSmoothTime: 0.07,
} as const;

export const DAMAGE_FX = {
  /** 피해를 받았을 때 빨간 테두리 불투명도 = base + damage × perDamage (최대 max) */
  baseOpacity: 0.35,
  perDamage: 0.006,
  maxOpacity: 0.8,
  /** 완전히 사라지기까지(초) */
  fadeTime: 0.8,
} as const;

export function damageFlashOpacity(damage: number): number {
  return Math.min(DAMAGE_FX.maxOpacity, DAMAGE_FX.baseOpacity + damage * DAMAGE_FX.perDamage);
}

/** 반동 화면 표시: 판정 값(발마다 계단식)을 이 시간 상수로 따라가 부드럽게 보인다. 탄 방향은 판정 값 그대로 */
export const RECOIL_FX = {
  smoothTime: 0.045,
} as const;

/** 내가 머리를 맞으면 화면이 홱 젖혀졌다 흔들리며 돌아온다(라디안, 초). 화면만 움직이고 조준·탄 방향은 그대로 */
export const HEAD_HIT_FX = {
  time: 0.38,
  pitch: 0.05,
  roll: 0.075,
  /** 흔들리는 빠르기(초당 라디안) */
  speed: 34,
} as const;

/** 맞은 지 t초 뒤의 화면 기울기. side: 맞은 쪽(오른쪽 1, 왼쪽 -1) */
export function headHitKick(t: number, side: number): { pitch: number; roll: number } {
  if (t < 0 || t >= HEAD_HIT_FX.time) return { pitch: 0, roll: 0 };
  const fade = (1 - t / HEAD_HIT_FX.time) ** 2;
  // 첫 화면부터 바로 젖혀져 있다(부드럽게 시작하면 맞은 느낌이 안 난다)
  return {
    pitch: HEAD_HIT_FX.pitch * fade * Math.cos(t * HEAD_HIT_FX.speed),
    roll: HEAD_HIT_FX.roll * side * fade * Math.cos(t * HEAD_HIT_FX.speed * 0.8),
  };
}
