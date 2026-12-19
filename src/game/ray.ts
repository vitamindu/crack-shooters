/** 광선 판정 도구. 방향 벡터는 정규화되어 있다고 가정한다. */
import type { Aabb } from './map';

export interface RayHit {
  /** 들어간 거리 */
  tIn: number;
  /** 나온 거리 */
  tOut: number;
  /** 들어간 면의 법선 */
  normal: [number, number, number];
}

/** 광선 vs 축 정렬 박스(슬랩). 출발점이 안에 있으면 tIn = 0 */
export function rayAabb(
  ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, b: Aabb, maxT: number,
): RayHit | null {
  let tIn = 0;
  let tOut = maxT;
  let axis = -1;
  let sign = 0;
  const o = [ox, oy, oz];
  const d = [dx, dy, dz];
  for (let i = 0; i < 3; i++) {
    const oi = o[i]!;
    const di = d[i]!;
    const lo = b.min[i]!;
    const hi = b.max[i]!;
    if (Math.abs(di) < 1e-12) {
      if (oi < lo || oi > hi) return null;
      continue;
    }
    let t1 = (lo - oi) / di;
    let t2 = (hi - oi) / di;
    let s = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      s = 1;
    }
    if (t1 > tIn) {
      tIn = t1;
      axis = i;
      sign = s;
    }
    if (t2 < tOut) tOut = t2;
    if (tIn > tOut) return null;
  }
  const normal: [number, number, number] = [0, 0, 0];
  if (axis >= 0) normal[axis] = sign;
  return { tIn, tOut, normal };
}

/** 광선 vs 구 */
export function raySphere(
  ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  cx: number, cy: number, cz: number, r: number, maxT: number,
): number | null {
  const lx = ox - cx;
  const ly = oy - cy;
  const lz = oz - cz;
  const b = lx * dx + ly * dy + lz * dz;
  const a = dx * dx + dy * dy + dz * dz;
  const c = lx * lx + ly * ly + lz * lz - r * r;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  let t = (-b - sq) / a;
  if (t < 0) t = (-b + sq) / a;
  if (t < 0 || t > maxT) return null;
  return t;
}

/** yaw·pitch(라디안) → 단위 방향. yaw 0 = -Z, pitch + = 위 */
export function dirFromAngles(yaw: number, pitch: number): [number, number, number] {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}

/** 첫 번째로 막는 박스까지 거리(없으면 maxT). skipThin이면 얇은 벽은 무시 */
export function firstBlock(
  boxes: readonly Aabb[], ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  maxT: number, skipThin: boolean,
): number {
  let best = maxT;
  for (const b of boxes) {
    if (skipThin && b.thin) continue;
    const h = rayAabb(ox, oy, oz, dx, dy, dz, b, best);
    if (h && h.tIn < best) best = h.tIn;
  }
  return best;
}
