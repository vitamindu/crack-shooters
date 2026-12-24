/**
 * LEE의 앵커(§P P-8): 발밑에 세워 두고 가까이에 있으면 그 자리로 순간이동한다. 상대만 부술 수 있다.
 * 앵커는 주인의 PlayerState에 들어 있어서 스냅샷과 화면 예측이 그대로 쓴다.
 */
import type { AnchorSkill } from '../data/agents';
import { PLAYER_SHAPE } from '../data/movement';
import { WEAPONS, damageAt, penetrationOf, type WeaponId } from '../data/weapons';
import { isFree } from './collision';
import type { Aabb, Vec3, World } from './map';
import type { PlayerInput, PlayerState } from './player';
import { firstBlock, rayAabb } from './ray';
import type { Pellet } from './practice';
import type { Loadout } from './weapons';

/** 맞는 상자(발밑 기준): 반폭과 높이(m). 화면 모델과 같다 */
export const ANCHOR_SHAPE = { half: 0.24, height: 0.8 } as const;

export interface Anchor {
  pos: Vec3;
  hp: number;
}

/** place 설치, teleport 이동, recall 회수 */
export type AnchorAct = 'place' | 'teleport' | 'recall';

export function anchorDistance(p: PlayerState): number {
  return p.anchor ? Math.hypot(p.anchor.pos[0] - p.x, p.anchor.pos[1] - p.y, p.anchor.pos[2] - p.z) : Infinity;
}

/**
 * 능력 버튼: 앵커가 없으면 발밑에 설치, 있으면 사거리 안일 때 이동. 회수 버튼: 멀리서도 거둔다(기다리는 시간은 그대로).
 * 서버와 화면 예측이 같이 쓴다. 한 일을 돌려준다(못 하면 null)
 */
export function useAnchor(world: World, p: PlayerState, l: Loadout, def: AnchorSkill | null, inp: PlayerInput): { act: AnchorAct; from: Vec3; pos: Vec3 } | null {
  if (!def || !p.alive) return null;
  const from: Vec3 = [p.x, p.y, p.z];
  if (inp.recall && p.anchor) {
    const pos = p.anchor.pos;
    p.anchor = null;
    return { act: 'recall', from, pos };
  }
  if (!inp.skill || p.anchorCool > 0) return null;
  if (!p.anchor) {
    // 나중에 서서 나타나도 끼지 않는 자리에만
    if (!p.grounded || p.onLadder || !isFree(world.boxes, p.x, p.y, p.z, PLAYER_SHAPE.radius, PLAYER_SHAPE.standHeight)) return null;
    p.anchor = { pos: from, hp: def.hp };
    p.anchorCool = def.arm;
    return { act: 'place', from, pos: from };
  }
  if (anchorDistance(p) > def.range) return null;
  const pos = p.anchor.pos;
  [p.x, p.y, p.z] = pos;
  p.vx = p.vy = p.vz = 0;
  p.grounded = true;
  p.onLadder = false;
  p.peakY = p.y;
  p.eyeStep = 0;
  p.anchorCool = def.cooldown;
  // 나타나자마자 쏘지 못하게: 재장전·조준·투척 준비를 끊고 총을 다시 든다
  l.scopeLevel = 0;
  l.throwArmed = false;
  l.equipLeft = Math.max(l.equipLeft, def.settle);
  const w = l[l.current];
  if (w) {
    w.reloading = false;
    w.reloadLeft = 0;
  }
  return { act: 'teleport', from, pos };
}

/** 앵커에 피해. 부서지면 true(다시 설치하기까지 def.broken초) */
export function hurtAnchor(p: PlayerState, def: AnchorSkill, damage: number): boolean {
  if (!p.anchor || damage <= 0) return false;
  p.anchor.hp -= damage;
  if (p.anchor.hp > 0) return false;
  p.anchor = null;
  p.anchorCool = Math.max(p.anchorCool, def.broken);
  return true;
}

function box(a: Anchor): Aabb {
  const [x, y, z] = a.pos;
  const h = ANCHOR_SHAPE.half;
  return { min: [x - h, y, z - h], max: [x + h, y + ANCHOR_SHAPE.height, z + h] };
}

/** 총알들이 앵커에 준 피해. 총알 길(끝점)은 이미 정해진 것을 쓰고, 벽이나 사람을 지난 총알은 줄인다 */
export function anchorShotDamage(a: Anchor, weapon: WeaponId, origin: Vec3, pellets: readonly Pellet[]): number {
  const def = WEAPONS[weapon];
  const b = box(a);
  const [ox, oy, oz] = origin;
  const dist = (p: Vec3): number => Math.hypot(p[0] - ox, p[1] - oy, p[2] - oz);
  let sum = 0;
  for (const pl of pellets) {
    const len = dist(pl.end);
    if (len < 1e-6) continue;
    const hit = rayAabb(ox, oy, oz, (pl.end[0] - ox) / len, (pl.end[1] - oy) / len, (pl.end[2] - oz) / len, b, len);
    if (!hit) continue;
    let k = 1;
    if (pl.holes.some((h) => dist(h.point) < hit.tIn)) k *= penetrationOf(def);
    for (const m of pl.flesh ?? []) if (dist(m.point) < hit.tIn) k *= penetrationOf(def);
    sum += damageAt(def, hit.tIn, 'body') * k;
  }
  return Math.round(sum);
}

/** 칼이 앵커에 닿으면 그 피해, 아니면 0 */
export function anchorMeleeDamage(world: World, a: Anchor, weapon: WeaponId, origin: Vec3, dir: Vec3): number {
  const def = WEAPONS[weapon];
  const hit = rayAabb(...origin, ...dir, box(a), def.range);
  if (!hit || firstBlock(world.boxes, ...origin, ...dir, hit.tIn, false) < hit.tIn) return 0;
  return damageAt(def, hit.tIn, 'body');
}
