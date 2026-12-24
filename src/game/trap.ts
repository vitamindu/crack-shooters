/**
 * MUSEONG의 와이어 트랩(§P P-11): 마주 보는 두 벽 사이에 줄을 친다. 상대가 줄에 닿으면 묶이고, 제때 못 부수면 뇌진탕에 걸린다.
 * 트랩은 주인의 PlayerState에, 묶임과 뇌진탕은 걸린 사람의 PlayerState에 들어 있어서 스냅샷과 화면 예측이 그대로 쓴다.
 */
import type { TrapSkill } from '../data/agents';
import { MOVEMENT, PLAYER_SHAPE } from '../data/movement';
import { freeHands, putsAway } from './anchor';
import type { Aabb, Vec3, World } from './map';
import { clampPitch, eyeHeight, playerHeight, type PlayerInput, type PlayerState } from './player';
import { dirFromAngles, firstBlock, rayAabb } from './ray';
import type { CombatInput, Loadout } from './weapons';

/** 벽에 붙은 장치의 맞는 상자: 반폭(m). 화면 모델과 같다 */
export const TRAP_DEVICE = 0.15;
/** 줄에 닿는 몸의 반지름(m) */
const BODY = 0.3;
/** 이보다 가까운 두 벽에는 못 친다(사람이 못 지나간다) */
const MIN_SPAN = 0.9;
/** 줄 끝을 벽에서 띄우는 거리(m) */
const OFF = 0.04;

export interface Wire {
  a: Vec3;
  b: Vec3;
}

export interface Trap extends Wire {
  /** 주인 안에서의 번호 */
  id: number;
  /** 다시 켜지기까지 남은 시간(초). 0이면 켜져 있다 */
  cool: number;
}

/** 줄에 묶임: (x, z)에서 멀리 못 가고, left초 안에 못 풀면 뇌진탕 */
export interface Snare extends Wire {
  x: number;
  z: number;
  left: number;
  owner: number;
  trap: number;
}

/** 광선이 처음 닿는 옆면(벽). 천장·바닥에 먼저 닿으면 null */
function wallHit(world: World, o: Vec3, d: Vec3, max: number): { pos: Vec3; normal: Vec3; t: number } | null {
  let best: { t: number; normal: Vec3 } | null = null;
  for (const b of world.boxes) {
    const h = rayAabb(...o, ...d, b, best?.t ?? max);
    if (h && h.tIn < (best?.t ?? max)) best = { t: h.tIn, normal: h.normal };
  }
  if (!best || best.normal[1] !== 0 || (best.normal[0] === 0 && best.normal[2] === 0)) return null;
  const { t, normal } = best;
  return { t, normal, pos: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] };
}

/**
 * 줄이 놓일 자리: 보는 벽(reach 안)에서 맞은편 벽(span 안)까지 곧게. 높이는 조준한 곳 그대로(바닥에서 low~high).
 * 안 되면 null. 화면의 미리보기도 이 함수를 쓴다
 */
export function trapSpot(world: World, p: PlayerState, def: TrapSkill): Wire | null {
  const eye: Vec3 = [p.x, p.y + eyeHeight(p), p.z];
  const aim = wallHit(world, eye, dirFromAngles(p.yaw, p.pitch), def.reach);
  if (!aim) return null;
  const n = aim.normal;
  const [x, z] = [aim.pos[0] + n[0] * OFF, aim.pos[2] + n[2] * OFF];
  const floor = aim.pos[1] - firstBlock(world.boxes, x, aim.pos[1], z, 0, -1, 0, 10, false);
  const y = floor + Math.max(def.low, Math.min(def.high, aim.pos[1] - floor));
  const a: Vec3 = [x, y, z];
  // 범위에 맞춰 옮긴 높이에도 벽이 있어야 한다(낮은 상자 위는 안 된다)
  if (!wallHit(world, a, [-n[0], 0, -n[2]], OFF * 2)) return null;
  const far = wallHit(world, a, n, def.span);
  if (!far || far.t < MIN_SPAN) return null;
  return { a, b: [far.pos[0] - n[0] * OFF, y, far.pos[2] - n[2] * OFF] };
}

/** 구매 단계에는 장벽(sight에만 있다)에 붙이거나 장벽을 지나 칠 수 없다 */
export function trapPlace(world: World, sight: World, p: PlayerState, def: TrapSkill): Wire | null {
  const w = trapSpot(sight, p, def);
  if (!w || sight === world) return w;
  return JSON.stringify(trapSpot(world, p, def)) === JSON.stringify(w) ? w : null;
}

/** 능력 버튼: 트랩을 손에 들고, 한 번 더 누르면 보이던 자리에 친다. 친 트랩을 돌려준다. 서버와 화면 예측이 같이 쓴다 */
export function useTrap(world: World, sight: World, p: PlayerState, l: Loadout, def: TrapSkill | undefined, inp: CombatInput & PlayerInput & { bombHeld: boolean }, dt: number): Trap | null {
  if (!def || !p.alive) return null;
  if (!p.trapHeld) {
    if (!inp.skill || p.trapsLeft <= 0) return null;
    p.trapHeld = true;
    freeHands(l);
    l.equipLeft = Math.max(l.equipLeft, 2 * dt);
    return null;
  }
  if (putsAway(l, inp)) {
    p.trapHeld = false;
    l.equipLeft = Math.max(l.equipLeft, def.settle);
    return null;
  }
  l.equipLeft = Math.max(l.equipLeft, 2 * dt);
  if (!inp.skill) return null;
  p.yaw = inp.yaw;
  p.pitch = clampPitch(inp.pitch);
  const wire = trapPlace(world, sight, p, def);
  if (!wire) return null;
  p.trapHeld = false;
  p.trapsLeft--;
  l.equipLeft = Math.max(l.equipLeft, def.settle);
  const trap: Trap = { ...wire, id: p.trapsLeft, cool: 0 };
  p.traps.push(trap);
  return trap;
}

/** (x, z)에서 줄까지의 수평 거리(m) */
export function wireDistance(w: Wire, x: number, z: number): number {
  const [ax, , az] = w.a;
  const [dx, dz] = [w.b[0] - ax, w.b[2] - az];
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / Math.max(1e-9, dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * k, z - az - dz * k);
}

/** 바닥에서 h(m) 높이의 줄을 피하는 법(화면 안내용) */
export function dodgeOf(h: number): string {
  if (h > PLAYER_SHAPE.standHeight) return '서서 지나가도 안 걸림';
  if (h > PLAYER_SHAPE.crouchHeight) return '숙여서 피할 수 있음';
  return h < MOVEMENT.jumpHeight - 0.1 ? '점프로 피할 수 있음' : '점프하면서 앉아야 피할 수 있음';
}

/** 몸이 줄에 닿았나: 발이 줄보다 높거나(점프) 머리가 줄보다 낮으면(숙이기) 안 닿는다 */
export function touchesWire(w: Wire, p: PlayerState): boolean {
  const h = w.a[1] - p.y;
  return h >= 0 && h <= playerHeight(p) && wireDistance(w, p.x, p.z) < BODY;
}

export function snareBy(p: PlayerState, t: Trap, owner: number, def: TrapSkill): void {
  t.cool = def.rearm;
  p.snare = { a: t.a, b: t.b, x: p.x, z: p.z, left: def.hold, owner, trap: t.id };
}

/** 양쪽 벽의 장치 상자 */
export function trapDevices(w: Wire): [Aabb, Aabb] {
  const box = ([x, y, z]: Vec3): Aabb => ({ min: [x - TRAP_DEVICE, y - TRAP_DEVICE, z - TRAP_DEVICE], max: [x + TRAP_DEVICE, y + TRAP_DEVICE, z + TRAP_DEVICE] });
  return [box(w.a), box(w.b)];
}
