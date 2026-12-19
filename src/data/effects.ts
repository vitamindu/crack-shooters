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
