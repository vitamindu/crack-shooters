/**
 * 떨어진 무기(docs/00-spec.md §E-2-1): 죽을 때·버릴 때 바닥에 놓이고, 다가가면 줍는다.
 * 칸이 비어 있으면 자동으로, 차 있으면 "줍기"(사람) 또는 더 비싼 무기일 때(봇) 바꿔 든다.
 */
import { DROPS, WEAPON_PRICE, type BuyableWeapon } from '../data/economy';
import { WEAPONS } from '../data/weapons';
import type { Bot, Fighter } from './bots';
import type { Vec3, World } from './map';
import type { PlayerState } from './player';
import { firstBlock } from './ray';
import { putWeapon, slotWeapon, type WeaponState } from './weapons';

export interface Drop {
  id: number;
  weapon: WeaponState;
  pos: Vec3;
  /** 버린 사람(잠깐 다시 줍지 않는다) */
  owner: number | null;
  lockLeft: number;
  /** 사라지기까지(초, 무한이면 Infinity) */
  life: number;
}

export interface DropHost {
  drops: Drop[];
  nextId: number;
}

/** 발 아래 바닥 높이(없으면 그대로) */
export function floorBelow(world: World, x: number, y: number, z: number): number {
  const t = firstBlock(world.boxes, x, y + 0.5, z, 0, -1, 0, 30, false);
  return t >= 30 ? y : y + 0.5 - t;
}

/** 앞쪽 바닥(벽에 막히면 벽 앞) */
export function aheadPos(world: World, p: PlayerState): Vec3 {
  const dx = -Math.sin(p.yaw);
  const dz = -Math.cos(p.yaw);
  const y0 = p.y + 0.8;
  const t = firstBlock(world.boxes, p.x, y0, p.z, dx, 0, dz, DROPS.ahead + 0.3, false);
  const d = Math.max(0, Math.min(DROPS.ahead, t - 0.3));
  const x = p.x + dx * d;
  const z = p.z + dz * d;
  return [x, floorBelow(world, x, p.y, z), z];
}

export function addDrop(h: DropHost, weapon: WeaponState, pos: Vec3, owner: number | null, life = Infinity): Drop {
  weapon.reloading = false;
  weapon.reloadLeft = 0;
  const d: Drop = { id: h.nextId++, weapon, pos, owner, lockLeft: owner === null ? 0 : DROPS.relock, life };
  h.drops.push(d);
  return d;
}

function price(w: WeaponState | null): number {
  return w ? WEAPON_PRICE[w.id as BuyableWeapon] ?? 0 : -1;
}

/** f가 지금 주울 수 있는 가장 가까운 무기(잠긴 것 제외) */
export function nearDrop(h: DropHost, f: Fighter): Drop | null {
  let best: Drop | null = null;
  let bestD = Infinity;
  for (const d of h.drops) {
    if (d.owner === f.id && d.lockLeft > 0) continue;
    const dist = Math.hypot(d.pos[0] - f.p.x, d.pos[2] - f.p.z);
    if (dist > DROPS.range || Math.abs(d.pos[1] - f.p.y) > DROPS.rangeY || dist >= bestD) continue;
    best = d;
    bestD = dist;
  }
  return best;
}

/** 칸이 차 있어 "줍기" 버튼이 필요한 무기(화면용) */
export function swapCandidate(h: DropHost, f: Fighter): Drop | null {
  if (!f.p.alive) return null;
  const d = nearDrop(h, f);
  if (!d) return null;
  return slotWeapon(f.loadout, WEAPONS[d.weapon.id].slot) ? d : null;
}

export type DropEvent = { type: 'pickup'; id: number; dropId: number; weapon: WeaponState['id'] };

/**
 * 한 틱: 잠금·수명을 줄이고, 살아 있는 선수가 줍는다.
 * wantsSwap: 그 선수가 이번 틱에 "줍기"를 눌렀는가(봇은 더 비싸면 저절로).
 */
export function stepDrops(h: DropHost, all: readonly Fighter[], wantsSwap: (f: Fighter) => boolean, dt: number): DropEvent[] {
  const out: DropEvent[] = [];
  for (const d of h.drops) {
    d.lockLeft = Math.max(0, d.lockLeft - dt);
    d.life -= dt;
  }
  h.drops = h.drops.filter((d) => d.life > 0);
  for (const f of all) {
    if (!f.p.alive) continue;
    const d = nearDrop(h, f);
    if (!d) continue;
    const slot = WEAPONS[d.weapon.id].slot;
    const cur = slotWeapon(f.loadout, slot);
    const isBot = 'brain' in f && !(f as Bot).remote;
    const take = cur === null || wantsSwap(f) || (isBot && price(d.weapon) > price(cur));
    if (!take) continue;
    h.drops.splice(h.drops.indexOf(d), 1);
    const old = putWeapon(f.loadout, d.weapon);
    if (old) addDrop(h, old, [f.p.x, d.pos[1], f.p.z], f.id, d.life);
    out.push({ type: 'pickup', id: f.id, dropId: d.id, weapon: d.weapon.id });
  }
  return out;
}
