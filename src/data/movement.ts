/** 이동·충돌 수치. 바꾸면 docs/00-spec.md §F-1도 같이 고친다. */

export const SIM = {
  /** 고정 시뮬레이션 주기(Hz) */
  tickRate: 60,
} as const;

export const PLAYER_SHAPE = {
  /** 충돌 원기둥 반지름(m) */
  radius: 0.4,
  standHeight: 1.8,
  crouchHeight: 1.3,
  /** 발에서 눈까지(m) */
  standEyeHeight: 1.62,
  crouchEyeHeight: 1.12,
} as const;

export const PLAYER_STATS = {
  maxHealth: 100,
} as const;

export const MOVEMENT = {
  runSpeed: 5.5,
  walkSpeed: 2.9,
  crouchSpeed: 1.9,
  /** 조이스틱을 이 비율보다 많이 밀면 달리기(v1.0.2: 0.6 → 0.45, 뛰기가 기본) */
  walkThreshold: 0.45,
  /** 이 비율 이하는 입력 없음 */
  stickDeadzone: 0.12,
  /** 땅 가감속(m/s²): 5.5 / 55 = 0.1초에 최고 속도 */
  groundAccel: 55,
  /** 공중 가속(m/s²): 약한 공중 제어 */
  airAccel: 10,
  gravity: 20,
  /** 점프 높이(m). 점프 초속은 jumpSpeed()로 계산 */
  jumpHeight: 1.0,
  maxFallSpeed: 50,
  /** 자동으로 오르는 턱 높이(m) */
  stepHeight: 0.45,
  ladderClimbSpeed: 3.0,
  /** 사다리에 붙어 있을 때 수평 이동 속도 */
  ladderMoveSpeed: 1.5,
  /** 사다리에서 점프로 떨어질 때 바깥으로 미는 속도 */
  ladderJumpOffSpeed: 3.0,
  /** 사다리에서 떨어진 뒤 다시 붙기까지(초) */
  ladderRegrabDelay: 0.3,
  /** 위아래 시점 한계(도) */
  pitchLimitDeg: 89,
} as const;

export const FALL_DAMAGE = {
  /** 이 높이(m)까지 떨어지면 피해 없음 */
  safeHeight: 3.5,
  /** 넘는 1m당 피해 */
  damagePerMeter: 12,
} as const;

export function jumpSpeed(): number {
  return Math.sqrt(2 * MOVEMENT.gravity * MOVEMENT.jumpHeight);
}

export function fallDamage(drop: number): number {
  if (drop <= FALL_DAMAGE.safeHeight) return 0;
  return Math.round((drop - FALL_DAMAGE.safeHeight) * FALL_DAMAGE.damagePerMeter);
}
