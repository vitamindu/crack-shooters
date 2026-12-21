/** 연습용 허수아비: 히트박스 판정, 움직임, 부활 */
import { HIT_SHAPE } from '../data/hitbox';
import { PLAYER_SHAPE } from '../data/movement';
import { DUMMY } from '../data/practice';
import type { HitZone } from '../data/weapons';
import type { DummySpawn } from './map';
import { rayAabb, raySphere } from './ray';

/** 히트박스를 가진 몸(허수아비·플레이어·봇): 발 위치, 바라보는 방향, 앉기 */
export interface Body {
  x: number;
  y: number;
  z: number;
  yaw: number;
  crouched: boolean;
  alive: boolean;
}

export interface Dummy {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  crouched: boolean;
  health: number;
  alive: boolean;
  respawnLeft: number;
  /** 죽은 뒤 부활까지(초). Infinity면 부활하지 않는다(폭파 모드) */
  respawnDelay: number;
  /** 움직이는 방향(+1/-1), 고정이면 0 */
  dir: number;
  spawn: DummySpawn;
}

export function createDummy(id: number, spawn: DummySpawn, respawnDelay: number = DUMMY.respawnDelay): Dummy {
  return {
    id,
    x: spawn.pos[0], y: spawn.pos[1], z: spawn.pos[2],
    yaw: spawn.yaw,
    crouched: spawn.crouched ?? false,
    health: DUMMY.maxHealth, alive: true, respawnLeft: 0, respawnDelay,
    dir: spawn.move ? 1 : 0,
    spawn,
  };
}

export function stepDummy(d: Dummy, dt: number): boolean {
  if (!d.alive) {
    d.respawnLeft -= dt;
    if (d.respawnLeft <= 0) {
      const fresh = createDummy(d.id, d.spawn, d.respawnDelay);
      Object.assign(d, fresh);
      return true;
    }
    return false;
  }
  const m = d.spawn.move;
  if (m) {
    const key = m.axis;
    let v = d[key] + d.dir * DUMMY.moverSpeed * dt;
    if (v > m.max) {
      v = m.max;
      d.dir = -1;
    } else if (v < m.min) {
      v = m.min;
      d.dir = 1;
    }
    d[key] = v;
  }
  return false;
}

/** 피해를 주고 죽었는지 돌려준다 */
export function damageDummy(d: Dummy, damage: number): boolean {
  if (!d.alive) return false;
  d.health = Math.max(0, d.health - damage);
  if (d.health === 0) {
    d.alive = false;
    d.respawnLeft = d.respawnDelay;
    return true;
  }
  return false;
}

/** 앉았을 때 히트박스 높이 비율 */
export function hitboxScaleY(crouched: boolean): number {
  return crouched ? PLAYER_SHAPE.crouchHeight / PLAYER_SHAPE.standHeight : 1;
}

/**
 * 발 위치·yaw·앉기로 정해지는 히트박스에 광선을 쏜다. 가장 가까운 부위를 돌려준다.
 * 광선을 몸 기준 좌표로 옮겨(회전·세로 축소) 판정한다.
 */
export function rayHitbox(
  fx: number, fy: number, fz: number, yaw: number, crouched: boolean,
  ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number,
): { t: number; zone: HitZone } | null {
  const sy = hitboxScaleY(crouched);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  // 월드 → 로컬: R(-yaw), y는 1/sy
  const px = ox - fx;
  const pz = oz - fz;
  const lox = px * c - pz * s;
  const loz = px * s + pz * c;
  const loy = (oy - fy) / sy;
  const ldx = dx * c - dz * s;
  const ldz = dx * s + dz * c;
  const ldy = dy / sy;
  let best: { t: number; zone: HitZone } | null = null;
  const hc = HIT_SHAPE.head.center;
  const th = raySphere(lox, loy, loz, ldx, ldy, ldz, hc[0], hc[1], hc[2], HIT_SHAPE.head.radius, maxT);
  if (th !== null) best = { t: th, zone: 'head' };
  for (const zone of ['body', 'leg'] as const) {
    const h = rayAabb(lox, loy, loz, ldx, ldy, ldz, HIT_SHAPE[zone], best ? best.t : maxT);
    if (h && (!best || h.tIn < best.t)) best = { t: h.tIn, zone };
  }
  return best;
}

export function rayHitDummy(
  d: Body, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number,
): { t: number; zone: HitZone } | null {
  if (!d.alive) return null;
  return rayHitbox(d.x, d.y, d.z, d.yaw, d.crouched, ox, oy, oz, dx, dy, dz, maxT);
}
