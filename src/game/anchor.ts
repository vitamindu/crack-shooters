/**
 * LEE의 앵커(§P P-8): 세워 두고 가까이에 있으면 그 자리로 순간이동한다. 상대만 부술 수 있다.
 * 앵커는 주인의 PlayerState에 들어 있어서 스냅샷과 화면 예측이 그대로 쓴다.
 */
import type { AnchorSkill } from '../data/agents';
import { PLAYER_SHAPE } from '../data/movement';
import { WEAPONS, damageAt, penetrationOf, type WeaponId } from '../data/weapons';
import { isFree } from './collision';
import type { Aabb, Vec3, World } from './map';
import { clampPitch, eyeHeight, type PlayerInput, type PlayerState } from './player';
import { dirFromAngles, firstBlock, rayAabb } from './ray';
import type { Pellet } from './practice';
import type { CombatInput, Loadout } from './weapons';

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
 * 들고 있는 앵커가 놓일 자리: 보는 쪽으로 reach(m)까지, 벽에 막히면 그 앞. 나중에 서서 나타나도 끼지 않는 바닥만.
 * 없으면 null. 화면의 미리보기도 이 함수를 쓴다
 */
export function anchorSpot(world: World, p: PlayerState, reach: number): Vec3 | null {
  const [dx, dy, dz] = dirFromAngles(p.yaw, p.pitch);
  const ey = p.y + eyeHeight(p);
  const far = Math.max(0, firstBlock(world.boxes, p.x, ey, p.z, dx, dy, dz, reach, false) - 0.05);
  // 끼는 자리면 내 쪽으로 조금씩 당겨 본다
  for (let t = far; ; t = Math.max(0, t - 0.15)) {
    const [x, y, z] = [p.x + dx * t, ey + dy * t, p.z + dz * t];
    const drop = firstBlock(world.boxes, x, y, z, 0, -1, 0, SPOT_DROP, false);
    const floor = y - drop;
    if (drop < SPOT_DROP && isFree(world.boxes, x, floor, z, PLAYER_SHAPE.radius, PLAYER_SHAPE.standHeight)) return [x, floor, z];
    if (t <= 0) return null;
  }
}
/** 눈높이에서 이만큼(m) 아래까지의 바닥에만 놓는다 */
const SPOT_DROP = 5;

/** 앵커를 도로 넣고 총을 다시 든다 */
function putAway(p: PlayerState, l: Loadout, def: AnchorSkill): void {
  p.anchorHeld = false;
  l.equipLeft = Math.max(l.equipLeft, def.settle);
}

/** 손에 든 앵커·화염병을 도로 넣는 조작인가: 회수 버튼과 총 쪽 조작. 들기 전부터 누르고 있던 발사는 치지 않는다 */
export function putsAway(l: Loadout, inp: CombatInput & PlayerInput & { bombHeld: boolean }): boolean {
  const shoot = inp.fire && (l[l.current]?.triggerReleased ?? true);
  return !!(inp.recall || shoot || inp.reload || inp.scope || inp.switchWeapon || inp.selectSlot || inp.selectThrow || inp.throwHeld || inp.bombHeld);
}

/** 장전·조준·투척 준비를 끊는다 */
export function freeHands(l: Loadout): void {
  l.scopeLevel = 0;
  l.throwArmed = false;
  l.throwReady = false;
  const w = l[l.current];
  if (w) {
    w.reloading = false;
    w.reloadLeft = 0;
  }
}

/**
 * 능력 버튼: 앵커가 없으면 손에 들고, 한 번 더 누르면 미리 보이던 자리에 설치한다. 세워 둔 앵커가 있으면 사거리 안일 때
 * 손가락을 튕겨 이동한다. 회수 버튼은 멀리서도 거두고, 들고 있을 때는 도로 넣는다. 총 쪽 조작(사격·장전·무기 바꾸기 등)을 해도 도로 넣는다.
 * 서버와 화면 예측이 같이 쓴다. 한 일을 돌려준다(없으면 null). world는 구매 단계면 장벽이 있는 월드
 */
export function useAnchor(world: World, p: PlayerState, l: Loadout, def: AnchorSkill | null, inp: CombatInput & PlayerInput & { bombHeld: boolean }, dt: number): { act: AnchorAct; from: Vec3; pos: Vec3 } | null {
  if (!def || !p.alive) return null;
  const from: Vec3 = [p.x, p.y, p.z];
  // 상대 트랩에 묶여 있으면 순간이동할 수 없다
  if (p.snare) p.anchorSnap = 0;

  if (p.anchorSnap > 0) {
    p.anchorSnap -= dt;
    if (p.anchorSnap > 1e-6) return null;
    p.anchorSnap = 0;
    // 튕기는 사이에 부서졌으면 못 간다
    if (!p.anchor) return null;
    const pos = p.anchor.pos;
    [p.x, p.y, p.z] = pos;
    p.vx = p.vy = p.vz = 0;
    p.grounded = true;
    p.onLadder = false;
    p.peakY = p.y;
    p.eyeStep = 0;
    p.anchorCool = def.cooldown;
    freeHands(l);
    l.equipLeft = Math.max(l.equipLeft, def.settle);
    return { act: 'teleport', from, pos };
  }

  if (p.anchorHeld) {
    if (putsAway(l, inp)) {
      putAway(p, l, def);
      return null;
    }
    // 들고 있는 동안은 못 쏜다
    l.equipLeft = Math.max(l.equipLeft, 2 * dt);
    if (!inp.skill) return null;
    p.yaw = inp.yaw;
    p.pitch = clampPitch(inp.pitch);
    const pos = anchorSpot(world, p, def.reach);
    if (!pos) return null;
    putAway(p, l, def);
    p.anchor = { pos, hp: def.hp };
    p.anchorCool = def.arm;
    return { act: 'place', from, pos };
  }

  if (inp.recall && p.anchor) {
    const pos = p.anchor.pos;
    p.anchor = null;
    return { act: 'recall', from, pos };
  }
  if (!inp.skill || p.anchorCool > 0) return null;
  if (!p.anchor) {
    p.anchorHeld = true;
    freeHands(l);
    l.equipLeft = Math.max(l.equipLeft, 2 * dt);
  } else if (!p.snare && anchorDistance(p) <= def.range) {
    p.anchorSnap = def.snap;
    freeHands(l);
    l.equipLeft = Math.max(l.equipLeft, def.snap + def.settle);
  }
  return null;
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

export function anchorBox(a: Anchor): Aabb {
  const [x, y, z] = a.pos;
  const h = ANCHOR_SHAPE.half;
  return { min: [x - h, y, z - h], max: [x + h, y + ANCHOR_SHAPE.height, z + h] };
}

/** 총알들이 앵커에 준 피해 */
export function anchorShotDamage(a: Anchor, weapon: WeaponId, origin: Vec3, pellets: readonly Pellet[]): number {
  return boxShotDamage(anchorBox(a), weapon, origin, pellets);
}

/** 총알들이 설치물(앵커·트랩 장치)의 상자에 준 피해. 총알 길(끝점)은 이미 정해진 것을 쓰고, 벽이나 사람을 지난 총알은 줄인다 */
export function boxShotDamage(b: Aabb, weapon: WeaponId, origin: Vec3, pellets: readonly Pellet[]): number {
  const def = WEAPONS[weapon];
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

/** 칼이 설치물에 닿으면 그 피해, 아니면 0 */
export function boxMeleeDamage(world: World, b: Aabb, weapon: WeaponId, origin: Vec3, dir: Vec3): number {
  const def = WEAPONS[weapon];
  const hit = rayAabb(...origin, ...dir, b, def.range);
  if (!hit || firstBlock(world.boxes, ...origin, ...dir, hit.tIn, false) < hit.tIn) return 0;
  return damageAt(def, hit.tIn, 'body');
}
