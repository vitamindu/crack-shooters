/** 투척물: 날아가기·튕기기·터지기(수류탄 피해, 연막, 섬광) */
import { FLASH, GRENADE, MOLOTOV, SMOKE, THROW, type ProjectileId } from '../data/throwables';
import type { Aabb } from './map';
import { dirFromAngles, firstBlock } from './ray';

export interface Projectile {
  id: number;
  kind: ProjectileId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
  /** 던진 사람(경기: 0이 나, 봇은 봇 id) */
  owner: number;
}

export interface Smoke {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  left: number;
}

export function fuseOf(kind: ProjectileId): number {
  if (kind === 'molotov') return MOLOTOV.fuse;
  if (kind === 'rocket') return Infinity;
  return kind === 'grenade' ? GRENADE.fuse : kind === 'smoke' ? SMOKE.fuse : FLASH.fuse;
}

/** 던지기: 눈 위치와 시점에서 출발 */
export function launch(
  id: number, kind: ProjectileId, ex: number, ey: number, ez: number, yaw: number, pitch: number,
  carryVx: number, carryVz: number,
): Projectile {
  const up = (THROW.upAngle * Math.PI) / 180;
  const [dx, dy, dz] = dirFromAngles(yaw, Math.min(Math.PI / 2 - 0.01, pitch + up));
  return {
    id, kind,
    x: ex + dx * 0.3, y: ey + dy * 0.3, z: ez + dz * 0.3,
    vx: dx * THROW.speed + carryVx, vy: dy * THROW.speed, vz: dz * THROW.speed + carryVz,
    fuse: fuseOf(kind),
    owner: 0,
  };
}

function overlaps(boxes: readonly Aabb[], x: number, y: number, z: number, r: number): boolean {
  for (const b of boxes) {
    if (x + r > b.min[0] && x - r < b.max[0] && y + r > b.min[1] && y - r < b.max[1] && z + r > b.min[2] && z - r < b.max[2]) return true;
  }
  return false;
}

/** 한 틱 이동. 세게 튕기면 true(소리용) */
export function moveProjectile(boxes: readonly Aabb[], p: Projectile, dt: number): boolean {
  const r = THROW.radius;
  let bounced = false;
  const speed = Math.hypot(p.vx, p.vy, p.vz);
  const n = Math.max(1, Math.ceil((speed * dt) / 0.05));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    p.vy -= THROW.gravity * h;
    const nx = p.x + p.vx * h;
    if (overlaps(boxes, nx, p.y, p.z, r)) {
      if (Math.abs(p.vx) > 2) bounced = true;
      p.vx = -p.vx * THROW.restitution;
    } else p.x = nx;
    const nz = p.z + p.vz * h;
    if (overlaps(boxes, p.x, p.y, nz, r)) {
      if (Math.abs(p.vz) > 2) bounced = true;
      p.vz = -p.vz * THROW.restitution;
    } else p.z = nz;
    const ny = p.y + p.vy * h;
    if (overlaps(boxes, p.x, ny, p.z, r)) {
      if (Math.abs(p.vy) > 2) bounced = true;
      if (p.vy < 0) {
        p.vx *= THROW.friction;
        p.vz *= THROW.friction;
      }
      p.vy = Math.abs(p.vy) < 1 ? 0 : -p.vy * THROW.restitution;
    } else p.y = ny;
  }
  return bounced;
}

/** 궤적 미리보기(같은 물리). 점 목록 */
export function previewPath(boxes: readonly Aabb[], start: Projectile, dt: number): [number, number, number][] {
  const p = { ...start };
  const pts: [number, number, number][] = [[p.x, p.y, p.z]];
  const steps = Math.ceil(THROW.previewTime / dt);
  for (let i = 0; i < steps; i++) {
    const hit = moveProjectile(boxes, p, dt);
    // 화염병은 닿자마자 깨진다
    const end = hit && p.kind === 'molotov';
    if (end || i % 2 === 1) pts.push([p.x, p.y, p.z]);
    if (end) break;
  }
  return pts;
}

/** 폭발 피해: 거리에 비례해 줄고, 두꺼운 벽 뒤는 0 */
export function explosionDamage(
  boxes: readonly Aabb[], gx: number, gy: number, gz: number, tx: number, ty: number, tz: number, maxDamage: number, radius: number,
): number {
  const dx = tx - gx;
  const dy = ty - gy;
  const dz = tz - gz;
  const dist = Math.hypot(dx, dy, dz);
  if (dist >= radius) return 0;
  if (dist > 1e-6 && firstBlock(boxes, gx, gy, gz, dx / dist, dy / dist, dz / dist, dist, true) < dist) return 0;
  return Math.round(maxDamage * (1 - dist / radius));
}

export function grenadeDamage(boxes: readonly Aabb[], gx: number, gy: number, gz: number, tx: number, ty: number, tz: number): number {
  return explosionDamage(boxes, gx, gy, gz, tx, ty, tz, GRENADE.maxDamage, GRENADE.radius);
}

/** 섬광에 눈이 먼 시간(초). 시야 방향(단위 벡터)과 섬광의 각도·거리·가림을 본다 */
export function flashDuration(
  boxes: readonly Aabb[], fx: number, fy: number, fz: number,
  ex: number, ey: number, ez: number, viewX: number, viewY: number, viewZ: number,
): number {
  const dx = fx - ex;
  const dy = fy - ey;
  const dz = fz - ez;
  const dist = Math.hypot(dx, dy, dz);
  if (dist >= FLASH.range) return 0;
  if (dist > 1e-6 && firstBlock(boxes, ex, ey, ez, dx / dist, dy / dist, dz / dist, dist, false) < dist - 0.05) return 0;
  const cos = dist > 1e-6 ? (dx * viewX + dy * viewY + dz * viewZ) / dist : 1;
  const angle = cos >= 0.5 ? FLASH.front : cos >= 0 ? FLASH.side : FLASH.back;
  const near = 1 - (dist / FLASH.range) * 0.5;
  return FLASH.maxDuration * angle * near;
}

export function createSmoke(id: number, x: number, y: number, z: number): Smoke {
  return { id, x, y, z, radius: SMOKE.radius, left: SMOKE.duration };
}
