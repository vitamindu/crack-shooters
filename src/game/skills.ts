/**
 * MR. PIG의 보호막과 DR. WOO의 화염병(§P P-9, P-10). 둘 다 라운드(부활)마다 한 번, 쓴 뒤 2킬하면 다시. 서버와 화면 예측이 같이 쓴다.
 */
import { AGENTS, type MolotovSkill, type ShieldSkill } from '../data/agents';
import { PLAYER_STATS } from '../data/movement';
import { freeHands, putsAway } from './anchor';
import { floorBelow } from './drops';
import type { Vec3, World } from './map';
import { clampPitch, eyeHeight, type PlayerInput, type PlayerState } from './player';
import { firstBlock } from './ray';
import { launch, type Projectile } from './throwables';
import type { CombatInput, Loadout } from './weapons';

/** 바닥에 붙은 불길. owner의 상대를 태우고 owner는 회복시킨다 */
export interface Fire {
  id: number;
  pos: Vec3;
  left: number;
  /** 다음 피해까지(초) */
  tick: number;
  owner: number;
}

/** 보호막 켜기. 켰으면 true. allowed: 폭파 구매 단계에는 못 쓴다 */
export function useShield(p: PlayerState, def: ShieldSkill | undefined, inp: PlayerInput, allowed: boolean): boolean {
  if (!def || !allowed || !p.alive || p.skillUsed || !inp.skill) return false;
  p.skillUsed = true;
  p.skillKills = 0;
  p.shieldLeft = def.time;
  return true;
}

/** 화염병이 손을 떠나는 순간(미리보기도 같은 것을 쓴다) */
export function launchMolotov(id: number, p: PlayerState, yaw: number, pitch: number): Projectile {
  return launch(id, 'molotov', p.x, p.y + eyeHeight(p), p.z, yaw, clampPitch(pitch), p.vx, p.vz);
}

/**
 * 능력 버튼: 화염병을 손에 들고, 한 번 더 누르면 보는 쪽으로 던진다(true). 들고 있는 동안은 못 쏘고,
 * 총 쪽 조작이나 회수 버튼이면 도로 넣는다(쓴 것으로 치지 않는다)
 */
export function useMolotov(p: PlayerState, l: Loadout, def: MolotovSkill | undefined, inp: CombatInput & PlayerInput & { bombHeld: boolean }, allowed: boolean, dt: number): boolean {
  if (!def || !p.alive) return false;
  if (!p.molotovHeld) {
    if (!allowed || p.skillUsed || !inp.skill) return false;
    p.molotovHeld = true;
    freeHands(l);
    l.equipLeft = Math.max(l.equipLeft, 2 * dt);
    return false;
  }
  const thrown = !putsAway(l, inp) && inp.skill === true;
  if (!thrown && !putsAway(l, inp)) {
    l.equipLeft = Math.max(l.equipLeft, 2 * dt);
    return false;
  }
  p.molotovHeld = false;
  l.equipLeft = Math.max(l.equipLeft, def.settle);
  if (thrown) {
    p.skillUsed = true;
    p.skillKills = 0;
  }
  return thrown;
}

/** 깨진 자리의 바닥에 불을 붙인다 */
export function ignite(world: World, id: number, pr: Projectile, def: MolotovSkill): Fire {
  return {
    id,
    // 병이 있던 자리에서 곧장 아래(머리 위 선반에 걸리지 않게 조금만 위에서 본다)
    pos: [pr.x, floorBelow(world, pr.x, pr.y - 0.45, pr.z), pr.z],
    left: def.duration, tick: 0, owner: pr.owner,
  };
}

/** 발밑이 불길 안인가. 벽 너머와 다른 층은 아니다 */
export function inFire(world: World, pos: Vec3, radius: number, x: number, y: number, z: number): boolean {
  const [fx, fy, fz] = pos;
  const d = Math.hypot(x - fx, z - fz);
  if (d > radius || y - fy > FIRE_UP || fy - y > FIRE_DOWN) return false;
  if (d < 1e-3) return true;
  const [ay, by] = [fy + 0.5, y + 0.5];
  const len = Math.hypot(d, by - ay);
  return firstBlock(world.boxes, fx, ay, fz, (x - fx) / len, (by - ay) / len, (z - fz) / len, len, false) >= len;
}
/** 불길이 닿는 높이 차이(m) */
const FIRE_UP = 1;
const FIRE_DOWN = 0.7;

/** 상대의 불 속에 있으면 느려지는 배율(아니면 1). isFoe: 그 불을 던진 사람이 p의 상대인가 */
export function fireSlow(world: World, fires: readonly Fire[], p: PlayerState, isFoe: (owner: number) => boolean): number {
  const def = AGENTS.woo.molotov!;
  if (p.invulnerable > 0) return 1;
  return fires.some((f) => isFoe(f.owner) && inFire(world, f.pos, def.radius, p.x, p.y, p.z)) ? def.slow : 1;
}

/** 불길이 보일 자리들(화면용): 안쪽부터 바깥까지 고르게, 벽 너머는 빼고 저마다의 바닥에 */
export function flameSpots(world: World, pos: Vec3, radius: number, n: number): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const r = radius * 0.95 * Math.sqrt((i + 0.4) / n);
    const a = i * 2.39996;
    const [x, z] = [pos[0] + Math.cos(a) * r, pos[2] + Math.sin(a) * r];
    const y = floorBelow(world, x, pos[1] + 0.3, z);
    if (inFire(world, pos, radius, x, y, z)) out.push([x, y, z]);
  }
  return out;
}

export function healPlayer(p: PlayerState, amount: number): void {
  if (p.alive) p.health = Math.min(PLAYER_STATS.maxHealth, p.health + amount);
}
