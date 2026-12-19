/**
 * 플레이어(세로 원기둥) vs 축 정렬 박스 충돌.
 * 원기둥: 발 위치 (x, y, z), 반지름 r, 높이 h. 수직 이동과 수평 이동을 나눠 처리한다.
 */
import type { Aabb, Ladder } from './map';

const EPS = 1e-6;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** 박스와 [y, y+h] 구간이 겹치는가(맞닿음은 겹침 아님) */
export function overlapsVertically(b: Aabb, y: number, h: number): boolean {
  return b.max[1] > y + EPS && b.min[1] < y + h - EPS;
}

/** 원(x, z, r)과 박스 바닥면 사각형이 겹치는가(맞닿음은 겹침 아님) */
export function overlapsCircle(b: Aabb, x: number, z: number, r: number): boolean {
  const dx = x - clamp(x, b.min[0], b.max[0]);
  const dz = z - clamp(z, b.min[2], b.max[2]);
  return dx * dx + dz * dz < r * r - EPS;
}

/** 이 자리에 원기둥이 들어갈 수 있는가 */
export function isFree(boxes: readonly Aabb[], x: number, y: number, z: number, r: number, h: number): boolean {
  for (const b of boxes) {
    if (overlapsVertically(b, y, h) && overlapsCircle(b, x, z, r)) return false;
  }
  return true;
}

export interface VerticalResult {
  y: number;
  hitFloor: boolean;
  hitCeiling: boolean;
}

/** 수직으로 dy만큼 이동. 가로지르는 바닥·천장에서 멈춘다(빠르게 떨어져도 뚫지 않음). */
export function moveVertical(
  boxes: readonly Aabb[], x: number, y: number, z: number, r: number, h: number, dy: number,
): VerticalResult {
  let target = y + dy;
  let hitFloor = false;
  let hitCeiling = false;
  for (const b of boxes) {
    if (!overlapsCircle(b, x, z, r)) continue;
    if (dy <= 0) {
      const top = b.max[1];
      if (top <= y + EPS && top >= target - EPS) {
        if (!hitFloor || top > target) target = top;
        hitFloor = true;
      }
    } else {
      const limit = b.min[1] - h;
      if (b.min[1] >= y + h - EPS && limit <= target + EPS) {
        if (!hitCeiling || limit < target) target = limit;
        hitCeiling = true;
      }
    }
  }
  return { y: target, hitFloor, hitCeiling };
}

/** 겹친 박스에서 수평으로 밀어낸다. 반환: 밀려난 위치 */
function pushOut(boxes: readonly Aabb[], x: number, y: number, z: number, r: number, h: number): [number, number] {
  for (let iter = 0; iter < 4; iter++) {
    let any = false;
    for (const b of boxes) {
      if (!overlapsVertically(b, y, h)) continue;
      const qx = clamp(x, b.min[0], b.max[0]);
      const qz = clamp(z, b.min[2], b.max[2]);
      const dx = x - qx;
      const dz = z - qz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r - EPS) continue;
      any = true;
      if (d2 > 1e-12) {
        const d = Math.sqrt(d2);
        const k = (r - d) / d;
        x += dx * k;
        z += dz * k;
      } else {
        // 중심이 박스 안: 가장 가까운 면으로 뺀다
        const left = x - b.min[0];
        const right = b.max[0] - x;
        const back = z - b.min[2];
        const front = b.max[2] - z;
        const m = Math.min(left, right, back, front);
        if (m === left) x = b.min[0] - r;
        else if (m === right) x = b.max[0] + r;
        else if (m === back) z = b.min[2] - r;
        else z = b.max[2] + r;
      }
    }
    if (!any) break;
  }
  return [x, z];
}

/** 수평 이동(벽을 따라 미끄러짐). 얇은 벽을 뚫지 않게 0.1m 단위로 나눠 움직인다. */
export function slideHorizontal(
  boxes: readonly Aabb[], x: number, y: number, z: number, r: number, h: number, dx: number, dz: number,
): [number, number] {
  const dist = Math.hypot(dx, dz);
  const n = Math.max(1, Math.ceil(dist / 0.1));
  const sx = dx / n;
  const sz = dz / n;
  for (let i = 0; i < n; i++) {
    [x, z] = pushOut(boxes, x + sx, y, z + sz, r, h);
  }
  return [x, z];
}

/** 원기둥이 닿아 있는 사다리(없으면 null) */
export function touchingLadder(
  ladders: readonly Ladder[], x: number, y: number, z: number, r: number, h: number,
): Ladder | null {
  for (const l of ladders) {
    if (overlapsVertically(l, y, h) && overlapsCircle(l, x, z, r)) return l;
  }
  return null;
}
