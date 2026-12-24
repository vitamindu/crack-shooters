/** 플레이어 이동 시뮬레이션(고정 틱). 서버와 클라이언트가 같은 코드를 쓴다. */
import { AGENTS, type AgentDef, type Dash, type Regen } from '../data/agents';
import type { Anchor } from './anchor';
import type { Snare, Trap } from './trap';
import type { DuelSelf } from './ults';
import { CAMERA_FX } from '../data/effects';
import { MOVEMENT, PLAYER_SHAPE, PLAYER_STATS, fallDamage, jumpSpeed } from '../data/movement';
import { isFree, moveVertical, slideHorizontal, touchingLadder } from './collision';
import type { Spawn, World } from './map';

export interface PlayerInput {
  /** 조이스틱: 오른쪽 +, -1..1 */
  moveX: number;
  /** 조이스틱: 앞 +, -1..1 */
  moveY: number;
  /** 라디안. 0이면 -Z를 본다 */
  yaw: number;
  /** 라디안. 위가 + */
  pitch: number;
  /** 이번 틱에 점프 버튼이 눌렸는가(누른 순간 한 번) */
  jump: boolean;
  /** 앉고 싶은 상태(토글 결과) */
  crouch: boolean;
  /** 이번 틱에 능력 버튼이 눌렸는가(§P: 대쉬, 앵커 설치·이동, 보호막, 화염병) / 앵커 회수 버튼 */
  skill?: boolean;
  recall?: boolean;
  /** 이번 틱에 궁극기 버튼이 눌렸는가(§P-1) */
  ult?: boolean;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  crouched: boolean;
  grounded: boolean;
  onLadder: boolean;
  /** 사다리 다시 붙기까지 남은 시간(초) */
  ladderLock: number;
  /** 공중에 뜬 뒤 가장 높았던 발 높이(낙하 피해용) */
  peakY: number;
  health: number;
  alive: boolean;
  /** 이번 틱 이동 속도 단계(발소리용): 'idle' | 'walk' | 'run' | 'crouch' */
  gait: Gait;
  /** 남은 무적 시간(초, 데스매치 부활 직후). 이 동안 피해를 받지 않는다 */
  invulnerable: number;
  /** 방어구 수치(§E-2 E2-6). 피해를 먼저 받는다(낙하 피해는 제외) */
  armor: number;
  /**
   * 눈높이가 제자리(서기·앉기)에서 벗어나 있는 만큼(m). 자세 전환과 계단에서 부드럽게 0으로 돌아간다.
   * 화면과 총알이 같은 눈을 쓰게 여기(엔진)에 둔다: 화면만 늦게 따라가면 조준선보다 총알이 위로 나간다(v1.0.4)
   */
  eyeCrouch: number;
  eyeStep: number;
  /** 마지막 피해(방어구가 막은 것 포함) 뒤 지난 시간(초). 자동 재생용 */
  unhurt: number;
  /** 대쉬(§P): 남은 시간(초)과 속도(m/s), 쓸 수 있는가, 쓴 뒤 킬 수 */
  dashLeft: number;
  dashX: number;
  dashZ: number;
  dashReady: boolean;
  skillKills: number;
  /** 앵커(§P P-8): 세워 둔 앵커와, 설치·이동을 다시 할 수 있을 때까지 남은 시간(초) */
  anchor: Anchor | null;
  anchorCool: number;
  /** 앵커를 손에 들고 자리를 고르는 중 / 손가락을 튕겨 이동하기까지 남은 시간(초, 0이면 아님) */
  anchorHeld: boolean;
  anchorSnap: number;
  /** 라운드(부활)마다 한 번 쓰는 능력(보호막·화염병)을 썼는가 */
  skillUsed: boolean;
  /** 보호막(§P P-9): 남은 시간(초). 0보다 크면 다음 공격 한 번을 막는다 */
  shieldLeft: number;
  /** 화염병(§P P-10)을 손에 들고 있는가 */
  molotovHeld: boolean;
  /** 와이어 트랩(§P P-11): 쳐 둔 것, 남은 개수, 손에 들고 있는가 */
  traps: Trap[];
  trapsLeft: number;
  trapHeld: boolean;
  /** 상대 트랩에 묶임 / 뇌진탕 남은 시간(초) */
  snare: Snare | null;
  concuss: number;
  /** 불사(AGENT H 궁극기): 생명의 표식 자리, 남은 시간, 쓸 때의 방어구 */
  undying: { x: number; y: number; z: number; left: number; armor: number } | null;
  /** 표식에서 다시 짜 맞춰지는 중(초). 이 동안 못 움직이고 피해도 안 받는다 */
  rebirth: number;
  /** 파동을 쏠 준비(MR. PIG 궁극기) */
  riftHeld: boolean;
  /** 결투장에 있다 */
  duel: DuelSelf | null;
  /** 이번 라운드에 가장 많이 입었던 방어구(결투장 전용 방어구) */
  armorMax: number;
}

const TRAP = AGENTS.museong.trap!;

export type Gait = 'idle' | 'walk' | 'run' | 'crouch';

export type PlayerEvent =
  | { type: 'jump' }
  | { type: 'land'; drop: number; damage: number }
  /** 계단 오르내리기로 높이가 순간 바뀜(화면이 부드럽게 따라가도록 알린다) */
  | { type: 'step'; dy: number }
  | { type: 'death'; cause: DeathCause };

/** left: 온라인 경기에서 나감(탈주) */
export type DeathCause = 'fall' | 'grenade' | 'bomb' | 'shot' | 'left' | 'fire' | 'rift';

export function emptyInput(): PlayerInput {
  return { moveX: 0, moveY: 0, yaw: 0, pitch: 0, jump: false, crouch: false };
}

export function createPlayer(spawn: Spawn): PlayerState {
  return {
    x: spawn.pos[0], y: spawn.pos[1], z: spawn.pos[2],
    vx: 0, vy: 0, vz: 0,
    yaw: spawn.yaw, pitch: 0,
    crouched: false, grounded: true, onLadder: false, ladderLock: 0,
    peakY: spawn.pos[1],
    health: PLAYER_STATS.maxHealth, alive: true, gait: 'idle', invulnerable: 0, armor: 0,
    eyeCrouch: 0, eyeStep: 0, unhurt: 0,
    dashLeft: 0, dashX: 0, dashZ: 0, dashReady: true, skillKills: 0,
    anchor: null, anchorCool: 0, anchorHeld: false, anchorSnap: 0,
    skillUsed: false, shieldLeft: 0, molotovHeld: false,
    traps: [], trapsLeft: TRAP.count, trapHeld: false, snare: null, concuss: 0,
    undying: null, rebirth: 0, riftHeld: false, duel: null, armorMax: 0,
  };
}

export function playerHeight(s: PlayerState): number {
  return s.crouched ? PLAYER_SHAPE.crouchHeight : PLAYER_SHAPE.standHeight;
}

/** 지금 눈높이(발 기준). 카메라·총알·투척이 모두 이 값을 쓴다 */
export function eyeHeight(s: PlayerState): number {
  return (s.crouched ? PLAYER_SHAPE.crouchEyeHeight : PLAYER_SHAPE.standEyeHeight) + s.eyeCrouch + s.eyeStep;
}

/** 계단으로 발 높이가 dy만큼 순간 바뀌었다: 눈은 그 자리에서 부드럽게 따라간다 */
function stepEye(s: PlayerState, dy: number): void {
  const max = CAMERA_FX.stepMaxOffset;
  s.eyeStep = Math.max(-max, Math.min(max, s.eyeStep - dy));
}

const PITCH_LIMIT = (MOVEMENT.pitchLimitDeg * Math.PI) / 180;

export function clampPitch(p: number): number {
  return p > PITCH_LIMIT ? PITCH_LIMIT : p < -PITCH_LIMIT ? -PITCH_LIMIT : p;
}

/** 앉기·일어서기. 공중에서 앉으면 머리는 그대로, 발이 올라간다. */
function updateCrouch(world: World, s: PlayerState, want: boolean): void {
  const r = PLAYER_SHAPE.radius;
  const diff = PLAYER_SHAPE.standHeight - PLAYER_SHAPE.crouchHeight;
  if (want && !s.crouched) {
    if (!s.grounded && !s.onLadder && isFree(world.boxes, s.x, s.y + diff, s.z, r, PLAYER_SHAPE.crouchHeight)) {
      s.y += diff;
    }
    s.crouched = true;
  } else if (!want && s.crouched) {
    if (!s.grounded && !s.onLadder && isFree(world.boxes, s.x, s.y - diff, s.z, r, PLAYER_SHAPE.standHeight)) {
      s.y -= diff;
      s.crouched = false;
    } else if (isFree(world.boxes, s.x, s.y, s.z, r, PLAYER_SHAPE.standHeight)) {
      s.crouched = false;
    }
  }
}

function approach(vx: number, vz: number, tx: number, tz: number, maxDelta: number): [number, number] {
  const dx = tx - vx;
  const dz = tz - vz;
  const d = Math.hypot(dx, dz);
  if (d <= maxDelta || d === 0) return [tx, tz];
  const k = maxDelta / d;
  return [vx + dx * k, vz + dz * k];
}

/** 플레이어에게 피해를 준다(낙하 외: 수류탄 등). 죽으면 death 이벤트 */
export function damagePlayer(s: PlayerState, damage: number, cause: DeathCause): PlayerEvent[] {
  if (!s.alive || damage <= 0 || s.invulnerable > 0) return [];
  s.unhurt = 0;
  // 방어구가 먼저 받는다(다 깎이면 체력). 낙하는 방어구가 막지 않는다
  if (s.armor > 0 && cause !== 'fall') {
    const a = Math.min(s.armor, damage);
    s.armor -= a;
    damage -= a;
    if (damage <= 0) return [];
  }
  s.health = Math.max(0, s.health - damage);
  if (s.health > 0) return [];
  s.alive = false;
  s.vx = s.vy = s.vz = 0;
  return [{ type: 'death', cause }];
}

/** 체력 자동 재생 한 틱(§P). delay초 동안 피해가 없으면 interval초마다 1씩, 최대 체력까지. 방어구는 그대로 */
export function regenPlayer(s: PlayerState, regen: Regen | null, dt: number): void {
  if (!s.alive) return;
  const healed = (): number => (regen ? Math.max(0, Math.floor((s.unhurt - regen.delay) / regen.interval + 1e-6)) : 0);
  const before = healed();
  s.unhurt += dt;
  const gain = healed() - before;
  if (gain > 0) s.health = Math.min(PLAYER_STATS.maxHealth, s.health + gain);
}

/** 대쉬 시작(§P): 조이스틱을 미는 쪽으로, 안 밀면 보는 쪽으로. 못 쓰면 false */
export function startDash(s: PlayerState, input: PlayerInput, dash: Dash): boolean {
  if (!s.alive || !s.dashReady || s.dashLeft > 0 || s.onLadder) return false;
  let [mx, my] = [input.moveX, input.moveY];
  let mag = Math.hypot(mx, my);
  if (mag <= MOVEMENT.stickDeadzone) [mx, my, mag] = [0, 1, 1];
  const sin = Math.sin(input.yaw);
  const cos = Math.cos(input.yaw);
  s.dashX = ((-sin * my + cos * mx) / mag) * dash.speed;
  s.dashZ = ((-cos * my - sin * mx) / mag) * dash.speed;
  s.dashLeft = dash.time;
  s.dashReady = false;
  s.skillKills = 0;
  return true;
}

/** 킬 하나: 능력(대쉬·보호막·화염병)을 쓴 뒤 정한 만큼 킬하면 다시 쓸 수 있다. 앵커는 시간으로만 돌아온다 */
export function skillKill(s: PlayerState, agent: Pick<AgentDef, 'dash' | 'shield' | 'molotov'>): void {
  const need = (agent.dash ?? agent.shield ?? agent.molotov)?.kills;
  if (!need || !s.alive || (s.dashReady && !s.skillUsed)) return;
  s.skillKills++;
  if (s.skillKills < need) return;
  s.dashReady = true;
  s.skillUsed = false;
  s.skillKills = 0;
}

/** 줄에 묶였다: 묶인 자리에서 leash보다 멀어지면 당겨지고, 바깥으로 가던 속도는 없어진다 */
function leash(world: World, s: PlayerState, snare: Snare, h: number): void {
  const [dx, dz] = [s.x - snare.x, s.z - snare.z];
  const d = Math.hypot(dx, dz);
  if (d <= TRAP.leash) return;
  const [ux, uz] = [dx / d, dz / d];
  const back = d - TRAP.leash;
  [s.x, s.z] = slideHorizontal(world.boxes, s.x, s.y, s.z, PLAYER_SHAPE.radius, h, -ux * back, -uz * back);
  const out = s.vx * ux + s.vz * uz;
  if (out > 0) {
    s.vx -= ux * out;
    s.vz -= uz * out;
  }
}

/** 한 틱 진행. 상태를 직접 바꾸고 이벤트를 돌려준다. */
/** speedMul: 든 무기에 따른 이동 속도 배율(칼 1, 무거운 총일수록 작다, §F-1 F1-15) */
export function stepPlayer(world: World, s: PlayerState, input: PlayerInput, dt: number, speedMul = 1): PlayerEvent[] {
  const events: PlayerEvent[] = [];
  if (!s.alive) return events;

  const r = PLAYER_SHAPE.radius;
  s.yaw = input.yaw;
  s.pitch = clampPitch(input.pitch);
  if (s.anchorCool > 0) s.anchorCool = Math.max(0, s.anchorCool - dt);
  if (s.shieldLeft > 0) s.shieldLeft = Math.max(0, s.shieldLeft - dt);
  if (s.concuss > 0) s.concuss = Math.max(0, s.concuss - dt);
  if (s.snare) {
    s.snare.left -= dt;
    // 제때 못 풀었다: 줄은 풀리고 뇌진탕
    if (s.snare.left <= 1e-6) {
      s.snare = null;
      s.concuss = TRAP.concuss;
    }
  }
  if (s.concuss > 0) speedMul *= TRAP.move;
  /** 점프 초속: 묶이면 높이가 jump배(높이는 속도의 제곱에 비례) */
  const leap = jumpSpeed() * (s.snare ? Math.sqrt(TRAP.jump) : 1);
  if (s.ladderLock > 0) s.ladderLock = Math.max(0, s.ladderLock - dt);
  if (s.invulnerable > 0) s.invulnerable = Math.max(0, s.invulnerable - dt);

  // 자세나 발 높이가 순간 바뀌어도 눈은 그 자리에서 출발해 부드럽게 따라간다
  const eyeY = s.y + eyeHeight(s);
  updateCrouch(world, s, input.crouch);
  s.eyeCrouch += eyeY - (s.y + eyeHeight(s));
  s.eyeCrouch *= Math.exp(-dt / CAMERA_FX.crouchSmoothTime);
  s.eyeStep *= Math.exp(-dt / CAMERA_FX.stepSmoothTime);
  const h = playerHeight(s);

  // 조이스틱 → 월드 방향
  let mx = input.moveX;
  let my = input.moveY;
  let mag = Math.hypot(mx, my);
  if (mag > 1) {
    mx /= mag;
    my /= mag;
    mag = 1;
  }
  const moving = mag > MOVEMENT.stickDeadzone;
  const sin = Math.sin(s.yaw);
  const cos = Math.cos(s.yaw);
  // 앞 = (-sin, -cos), 오른쪽 = (cos, -sin)
  let wishX = 0;
  let wishZ = 0;
  if (moving) {
    wishX = (-sin * my + cos * mx) / mag;
    wishZ = (-cos * my - sin * mx) / mag;
  }

  // 사다리
  const dashing = s.dashLeft > 0;
  const ladder = dashing || s.ladderLock > 0 ? null : touchingLadder(world.ladders, s.x, s.y, s.z, r, h);
  s.onLadder = ladder !== null && !(s.grounded && my <= MOVEMENT.stickDeadzone);

  const wasGrounded = s.grounded;
  let speed = 0;
  const running = moving && !s.crouched && mag > MOVEMENT.walkThreshold;
  if (moving) {
    speed = (s.crouched ? MOVEMENT.crouchSpeed : running ? MOVEMENT.runSpeed : MOVEMENT.walkSpeed) * speedMul;
  }

  if (s.onLadder && ladder) {
    if (input.jump) {
      s.vx = ladder.normal[0] * MOVEMENT.ladderJumpOffSpeed;
      s.vz = ladder.normal[1] * MOVEMENT.ladderJumpOffSpeed;
      s.vy = leap * 0.5;
      s.onLadder = false;
      s.ladderLock = MOVEMENT.ladderRegrabDelay;
      events.push({ type: 'jump' });
    } else {
      const climb = moving ? my : 0;
      s.vy = climb * MOVEMENT.ladderClimbSpeed;
      s.vx = wishX * MOVEMENT.ladderMoveSpeed * (moving ? 1 : 0);
      s.vz = wishZ * MOVEMENT.ladderMoveSpeed * (moving ? 1 : 0);
    }
  } else if (dashing) {
    s.vx = s.dashX;
    s.vz = s.dashZ;
  } else {
    const accel = s.grounded ? MOVEMENT.groundAccel : MOVEMENT.airAccel;
    if (s.grounded || moving) {
      [s.vx, s.vz] = approach(s.vx, s.vz, wishX * speed, wishZ * speed, accel * dt);
    }
    if (s.grounded && input.jump) {
      s.vy = leap;
      s.grounded = false;
      events.push({ type: 'jump' });
    }
  }

  // 수직 이동(등가속 운동을 정확히 적분)
  let dy: number;
  if (s.onLadder) {
    dy = s.vy * dt;
  } else {
    const g = MOVEMENT.gravity;
    dy = (s.vy - 0.5 * g * dt) * dt;
    s.vy = Math.max(-MOVEMENT.maxFallSpeed, s.vy - g * dt);
  }
  const v = moveVertical(world.boxes, s.x, s.y, s.z, r, h, dy);
  s.y = v.y;
  if (v.hitCeiling && s.vy > 0) s.vy = 0;
  if (v.hitFloor && s.vy <= 0) {
    s.vy = 0;
    s.grounded = true;
  } else {
    s.grounded = false;
  }

  // 수평 이동 + 자동 계단
  const dx = s.vx * dt;
  const dz = s.vz * dt;
  if (dx !== 0 || dz !== 0) {
    const startX = s.x;
    const startZ = s.z;
    let [nx, nz] = slideHorizontal(world.boxes, s.x, s.y, s.z, r, h, dx, dz);
    const want2 = dx * dx + dz * dz;
    const got2 = (nx - startX) ** 2 + (nz - startZ) ** 2;
    let ny = s.y;
    if (s.grounded && got2 < want2 * 0.98) {
      const up = moveVertical(world.boxes, startX, s.y, startZ, r, h, MOVEMENT.stepHeight);
      const [sx, sz] = slideHorizontal(world.boxes, startX, up.y, startZ, r, h, dx, dz);
      const down = moveVertical(world.boxes, sx, up.y, sz, r, h, -(up.y - s.y) - 1e-4);
      const stepGot2 = (sx - startX) ** 2 + (sz - startZ) ** 2;
      if (down.hitFloor && stepGot2 > got2 + 1e-8) {
        nx = sx;
        nz = sz;
        ny = down.y;
        events.push({ type: 'step', dy: ny - s.y });
        stepEye(s, ny - s.y);
      }
    }
    s.x = nx;
    s.z = nz;
    s.y = ny;
    // 막힌 만큼 속도를 줄인다(벽에 붙어 미끄러짐)
    s.vx = (nx - startX) / dt;
    s.vz = (nz - startZ) / dt;
  }
  if (s.snare) leash(world, s, s.snare, h);

  if (dashing) {
    s.dashLeft -= dt;
    if (s.dashLeft < 1e-6) {
      // 끝나면 바로 뛰는 속도로(미끄러져 더 가지 않게)
      s.dashLeft = 0;
      const k = Math.min(1, (MOVEMENT.runSpeed * speedMul) / Math.max(1e-6, Math.hypot(s.vx, s.vz)));
      s.vx *= k;
      s.vz *= k;
    }
  }

  // 바닥 확인 / 계단 내려가기
  if (!s.onLadder && s.vy <= 0) {
    const probe = moveVertical(world.boxes, s.x, s.y, s.z, r, h, wasGrounded ? -MOVEMENT.stepHeight : -1e-4);
    if (probe.hitFloor) {
      if (wasGrounded && probe.y < s.y - 1e-4) {
        events.push({ type: 'step', dy: probe.y - s.y });
        stepEye(s, probe.y - s.y);
      }
      s.y = probe.y;
      s.grounded = true;
      s.vy = 0;
    } else {
      s.grounded = false;
    }
  }

  // 낙하 피해
  if (s.grounded || s.onLadder) {
    if (!wasGrounded && s.grounded) {
      const drop = s.peakY - s.y;
      const damage = fallDamage(drop);
      const taken = s.invulnerable > 0 ? 0 : damage;
      events.push({ type: 'land', drop, damage: taken });
      if (taken > 0) {
        s.unhurt = 0;
        s.health = Math.max(0, s.health - taken);
        if (s.health === 0) {
          s.alive = false;
          s.vx = s.vy = s.vz = 0;
          events.push({ type: 'death', cause: 'fall' });
        }
      }
    }
    s.peakY = s.y;
  } else if (s.y > s.peakY) {
    s.peakY = s.y;
  }

  s.gait = dashing && s.grounded ? 'run' : !moving || (!s.grounded && !s.onLadder) ? 'idle' : s.crouched ? 'crouch' : running ? 'run' : 'walk';
  return events;
}
