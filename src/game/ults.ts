/**
 * 궁극기(§P-1). 서버와 화면 예측이 같이 쓴다.
 * 충전은 지갑(Wallet.ult)에, 개인 상태는 PlayerState에, 여럿이 보는 것(파동·결투·장판·업로드)은 MatchState에 둔다.
 */
import { AGENTS, type AgentId } from '../data/agents';
import { PLAYER_SHAPE } from '../data/movement';
import { ULT } from '../data/ults';
import { freeHands, putsAway } from './anchor';
import { floorBelow } from './drops';
import type { Body } from './dummies';
import { rayHitDummy } from './dummies';
import type { Wallet } from './economy';
import type { Aabb, MapBox, Vec3, World } from './map';
import type { MatchInput } from './match';
import { eyeHeight, type PlayerState } from './player';
import { dirFromAngles, firstBlock, rayAabb } from './ray';
import type { Team } from './score';
import type { Projectile } from './throwables';
import { equip, giveUlt, gunSlot, type Loadout } from './weapons';

/** 죽은 자리 표식(MUSEONG만 본다) */
export interface Corpse {
  id: number;
  victim: number;
  team: Team;
  pos: Vec3;
  left: number;
}

/** MR. PIG의 파동: 출발 자리와 지금까지 간 거리 */
export interface Wave {
  id: number;
  owner: number;
  pos: Vec3;
  yaw: number;
  d: number;
}

/** 결투장에 간 사람의 상태. (x, y, z)는 원래 자리 */
export interface DuelSelf {
  slot: number;
  /** 파동을 쏜 쪽인가 */
  host: boolean;
  foe: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  health: number;
  armor: number;
  /** 에너지 방벽이 남은 시간(초) */
  barrier: number;
}

export interface Duel {
  id: number;
  slot: number;
  /** 파동을 쏜 사람 / 맞은 사람 */
  a: number;
  b: number;
  posA: Vec3;
  posB: Vec3;
  left: number;
  /** 승부가 난 뒤 돌아오기까지(초, 아직이면 null) */
  over: number | null;
}

/** LEE의 둔화 장판 */
export interface Field {
  id: number;
  pos: Vec3;
  left: number;
  owner: number;
}

/** MUSEONG의 업로드: 시작한 뒤 지난 시간 */
export interface Scan {
  id: number;
  owner: number;
  team: Team;
  t: number;
  pos: Vec3;
}

export function hasUlt(agent: AgentId): boolean {
  return AGENTS[agent].ult !== undefined;
}

export function ultReady(w: Wallet): boolean {
  return w.ult >= 100;
}

/** 충전한다(%). 반올림 오차로 99.99%에 멈추지 않게 */
export function chargeUlt(w: Wallet, agent: AgentId, percent: number): void {
  if (!hasUlt(agent) || percent <= 0) return;
  w.ult = w.ult + percent > 99.99 ? 100 : w.ult + percent;
}

/** 궁극기를 쓰는 중인가(이 동안 준 피해로는 차지 않는다) */
export function isUltWeapon(id: string): boolean {
  return id === 'blades' || id === 'opus' || id === 'rocket';
}

/** 조준한 적 시체 표식(reach 안, cone도 안, 벽에 안 가림). 화면 안내도 이 함수를 쓴다 */
export function aimedCorpse(world: World, p: PlayerState, team: Team, corpses: readonly Corpse[]): Corpse | null {
  const [ex, ey, ez] = [p.x, p.y + eyeHeight(p), p.z];
  const [dx, dy, dz] = dirFromAngles(p.yaw, p.pitch);
  let best: Corpse | null = null;
  let bestCos = Math.cos((ULT.scan.cone * Math.PI) / 180);
  for (const c of corpses) {
    if (c.team === team || c.left <= 0) continue;
    const [vx, vy, vz] = [c.pos[0] - ex, c.pos[1] + 0.4 - ey, c.pos[2] - ez];
    const len = Math.hypot(vx, vy, vz);
    if (len > ULT.scan.reach) continue;
    // 바로 앞에 있으면 넉넉하게 잡는다
    const cos = len < 1.2 ? 1 : (vx * dx + vy * dy + vz * dz) / len;
    if (cos < bestCos) continue;
    if (firstBlock(world.boxes, ex, ey, ez, vx / len, vy / len, vz / len, len, false) < len - 0.05) continue;
    best = c;
    bestCos = cos;
  }
  return best;
}

export type UltAct =
  | { act: 'mark'; pos: Vec3 }
  | { act: 'equip' }
  /** 파동을 쏠 준비 */
  | { act: 'ready' }
  | { act: 'wave'; pos: Vec3; yaw: number }
  | { act: 'scan'; pos: Vec3 };

export interface UltEnv {
  world: World;
  team: Team;
  corpses: readonly Corpse[];
  /** 폭파 구매 단계에는 못 쓴다 */
  allowed: boolean;
}

/** 궁극기 버튼(과 MR. PIG의 발사). 한 일을 돌려준다 */
export function useUlt(env: UltEnv, p: PlayerState, l: Loadout, w: Wallet, agent: AgentId, inp: MatchInput, dt: number): UltAct | null {
  const def = AGENTS[agent].ult;
  if (!def || !p.alive || p.rebirth > 0 || p.duel) return null;
  if (p.riftHeld) {
    const shoot = inp.fire && (l[l.current]?.triggerReleased ?? true);
    if (shoot && env.allowed) {
      p.riftHeld = false;
      w.ult = 0;
      l.equipLeft = Math.max(l.equipLeft, ULT.rift.settle);
      return { act: 'wave', pos: [p.x, p.y, p.z], yaw: inp.yaw };
    }
    // 총 쪽 조작이나 궁극기 버튼이면 도로 넣는다(쓴 것으로 치지 않는다)
    if (inp.ult || inp.skill || putsAway(l, inp)) p.riftHeld = false;
    else l.equipLeft = Math.max(l.equipLeft, 2 * dt);
    return null;
  }
  if (!inp.ult) return null;
  if (l.ult) {
    if (l.current === 'ult') return null;
    stow(p, l);
    equip(l, 'ult');
    return { act: 'equip' };
  }
  if (!env.allowed || !ultReady(w) || p.undying) return null;
  switch (def.id) {
    case 'undying':
      w.ult = 0;
      p.undying = { x: p.x, y: floorBelow(env.world, p.x, p.y, p.z), z: p.z, left: ULT.undying.time, armor: p.armor };
      return { act: 'mark', pos: [p.undying.x, p.undying.y, p.undying.z] };
    case 'blades':
    case 'opus':
    case 'rocket':
      w.ult = 0;
      stow(p, l);
      freeHands(l);
      giveUlt(l, def.id, def.id === 'rocket' ? ULT.rocket.time : -1);
      return { act: 'equip' };
    case 'rift':
      stow(p, l);
      freeHands(l);
      p.riftHeld = true;
      l.equipLeft = Math.max(l.equipLeft, 2 * dt);
      return { act: 'ready' };
    case 'scan': {
      const c = aimedCorpse(env.world, { ...p, yaw: inp.yaw, pitch: inp.pitch }, env.team, env.corpses);
      if (!c) return null;
      w.ult = 0;
      return { act: 'scan', pos: c.pos };
    }
  }
}

/** 손에 든 능력을 도로 넣는다 */
function stow(p: PlayerState, _l: Loadout): void {
  p.anchorHeld = false;
  p.molotovHeld = false;
  p.trapHeld = false;
}

/** 되살아나는 중·결투 중의 시계. 불사가 끝날 시간이 되었으면 true */
export function stepUltClock(p: PlayerState, dt: number): boolean {
  p.rebirth = Math.max(0, p.rebirth - dt);
  if (p.duel) {
    p.duel.barrier = Math.max(0, p.duel.barrier - dt);
    return false;
  }
  if (!p.undying || !p.alive) return false;
  p.undying.left = Math.max(0, p.undying.left - dt);
  return p.undying.left === 0;
}

/** 표식에서 되살아난다(체력 가득, 방어구는 쓸 때 그대로) */
export function rebirth(p: PlayerState, health: number): void {
  const m = p.undying;
  if (!m) return;
  p.undying = null;
  p.alive = true;
  p.health = health;
  p.armor = m.armor;
  [p.x, p.y, p.z] = [m.x, m.y, m.z];
  p.vx = p.vy = p.vz = 0;
  p.peakY = m.y;
  p.grounded = true;
  p.onLadder = false;
  p.crouched = false;
  p.eyeCrouch = p.eyeStep = 0;
  p.unhurt = 0;
  dropSkills(p);
  p.rebirth = ULT.undying.rebirth;
  p.invulnerable = Math.max(p.invulnerable, ULT.undying.rebirth);
}

/** 들고 있거나 걸려 있던 능력 효과를 푼다(세워 둔 앵커와 트랩은 그대로) */
export function dropSkills(p: PlayerState): void {
  p.anchorHeld = false;
  p.anchorSnap = 0;
  p.molotovHeld = false;
  p.trapHeld = false;
  p.riftHeld = false;
  p.dashLeft = 0;
  p.snare = null;
  p.concuss = 0;
}

const NO_USE = {
  skill: false, recall: false, ult: false, throwHeld: false, selectThrow: null, bombHeld: false,
  buy: null, sell: null, drop: false, dropBomb: false, pickup: false,
} as const;

/** 결투 중에는 능력·투척·줍기를 못 쓰고, 되살아나는 중에는 둘러보기만 한다 */
export function ultInput<T extends MatchInput>(p: PlayerState, inp: T): T {
  if (p.rebirth > 0) return { ...inp, ...NO_USE, moveX: 0, moveY: 0, jump: false, crouch: false, fire: false, reload: false, scope: false, switchWeapon: false, selectSlot: null };
  if (p.duel) return { ...inp, ...NO_USE, selectSlot: inp.selectSlot === 'ult' ? null : inp.selectSlot };
  return inp;
}

// ── 결투장 ───────────────────────────────────────────
/** 결투장 크기(m, 절반)와 벽 높이. 맵에서 아주 멀리 떨어져 있다 */
export const ARENA = { w: 9, l: 13, h: 7, start: 9, far: 600, gap: 60, y: 0 } as const;

export function arenaOrigin(slot: number): Vec3 {
  return [ARENA.far + slot * ARENA.gap, ARENA.y, 0];
}

function box(cx: number, cy: number, cz: number, w: number, h: number, d: number): Aabb {
  return { min: [cx - w / 2, cy, cz - d / 2], max: [cx + w / 2, cy + h, cz + d / 2] };
}

/** 결투장의 바닥·벽·기둥(가운데 기준) */
export const ARENA_BOXES: readonly Aabb[] = [
  box(0, -1, 0, ARENA.w * 2 + 2, 1, ARENA.l * 2 + 2),
  box(0, ARENA.h, 0, ARENA.w * 2 + 2, 1, ARENA.l * 2 + 2),
  box(-ARENA.w - 0.5, 0, 0, 1, ARENA.h, ARENA.l * 2 + 2),
  box(ARENA.w + 0.5, 0, 0, 1, ARENA.h, ARENA.l * 2 + 2),
  box(0, 0, -ARENA.l - 0.5, ARENA.w * 2, ARENA.h, 1),
  box(0, 0, ARENA.l + 0.5, ARENA.w * 2, ARENA.h, 1),
  // 몸을 숨길 기둥 둘
  box(-4.6, 0, 1.5, 1.2, 2.6, 1.2),
  box(4.6, 0, -1.5, 1.2, 2.6, 1.2),
];
/** 처음 2초의 방탄 에너지 방벽: 맞은 사람 바로 앞 하나, 쏜 사람 앞 양옆 둘(쏜 사람은 +z에서 -z를 본다) */
export const ARENA_BARRIERS: readonly Aabb[] = [
  box(0, 0, -ARENA.start + 1.4, 2.2, 2.4, 0.16),
  box(-1.9, 0, ARENA.start - 1.6, 1.8, 2.4, 0.16),
  box(1.9, 0, ARENA.start - 1.6, 1.8, 2.4, 0.16),
];

const arenas = new Map<string, World>();
/** 결투장 월드. 방벽이 있는 동안은 막힌다 */
export function arenaWorld(slot: number, barrier: boolean): World {
  const key = `${slot}:${barrier}`;
  let w = arenas.get(key);
  if (!w) {
    const [ox, oy, oz] = arenaOrigin(slot);
    const move = (b: Aabb): MapBox => ({ mat: 'metal', min: [b.min[0] + ox, b.min[1] + oy, b.min[2] + oz], max: [b.max[0] + ox, b.max[1] + oy, b.max[2] + oz] });
    w = { boxes: [...ARENA_BOXES, ...(barrier ? ARENA_BARRIERS : [])].map(move), ladders: [] };
    arenas.set(key, w);
  }
  return w;
}

/** 이 사람이 있는 월드 */
export function worldOf(world: World, p: PlayerState): World {
  return p.duel ? arenaWorld(p.duel.slot, p.duel.barrier > 0) : world;
}

/** 두 사람이 같은 차원에 있는가 */
export function sameRealm(a: PlayerState, b: PlayerState): boolean {
  return (a.duel?.slot ?? -1) === (b.duel?.slot ?? -1);
}

/** 결투장으로 옮긴다. armor: 전용 방어구(이번 라운드에 산 최대) */
export function enterDuel(p: PlayerState, l: Loadout, slot: number, host: boolean, foe: number, health: number, armor: number): void {
  p.duel = { slot, host, foe, x: p.x, y: p.y, z: p.z, yaw: p.yaw, health: p.health, armor: p.armor, barrier: ULT.rift.barrier };
  dropSkills(p);
  if (l.current === 'ult') equip(l, gunSlot(l));
  const [ox, oy, oz] = arenaOrigin(slot);
  [p.x, p.y, p.z] = [ox, oy, oz + (host ? ARENA.start : -ARENA.start)];
  p.yaw = host ? 0 : Math.PI;
  p.pitch = 0;
  settle(p);
  p.health = health;
  p.armor = armor;
}

/** 원래 자리로. restore면 원래 체력과 방어구도 */
export function leaveDuel(p: PlayerState, restore: boolean): void {
  const d = p.duel;
  if (!d) return;
  p.duel = null;
  [p.x, p.y, p.z, p.yaw] = [d.x, d.y, d.z, d.yaw];
  settle(p);
  if (restore) [p.health, p.armor] = [d.health, d.armor];
}

function settle(p: PlayerState): void {
  p.vx = p.vy = p.vz = 0;
  p.peakY = p.y;
  p.grounded = true;
  p.onLadder = false;
}

/** 파동을 한 틱 보낸다. 지나간 구간에 처음 닿은 사람을 돌려준다(벽은 뚫는다) */
export function stepWave(w: Wave, foes: readonly { id: number; p: PlayerState }[], dt: number): number | null {
  const d0 = w.d;
  w.d = Math.min(ULT.rift.range, w.d + ULT.rift.speed * dt);
  const [sin, cos] = [Math.sin(w.yaw), Math.cos(w.yaw)];
  let best: number | null = null;
  let bestD = Infinity;
  for (const f of foes) {
    if (!f.p.alive || f.p.duel || f.p.rebirth > 0 || f.p.invulnerable > 0) continue;
    const [dx, dz] = [f.p.x - w.pos[0], f.p.z - w.pos[2]];
    const ahead = -dx * sin - dz * cos;
    const side = dx * cos - dz * sin;
    if (ahead < d0 - PLAYER_SHAPE.radius || ahead > w.d + PLAYER_SHAPE.radius || Math.abs(side) > ULT.rift.half || Math.abs(f.p.y - w.pos[1]) > ULT.rift.height) continue;
    if (ahead < bestD) {
      best = f.id;
      bestD = ahead;
    }
  }
  return best;
}

// ── 물감포 ───────────────────────────────────────────
export function launchRocket(id: number, owner: number, p: PlayerState, yaw: number, pitch: number): Projectile {
  const [dx, dy, dz] = dirFromAngles(yaw, pitch);
  const v = ULT.rocket.speed;
  return { id, kind: 'rocket', owner, fuse: Infinity, x: p.x, y: p.y + eyeHeight(p), z: p.z, vx: dx * v, vy: dy * v, vz: dz * v };
}

/** 포탄 한 틱. 무엇에 닿으면 그 자리(와 직격한 몸), 맵 밖으로 떨어지면 'lost' */
export function stepRocket<T extends Body>(world: World, pr: Projectile, bodies: readonly T[], dt: number): { body: T | null; normal: Vec3 } | 'lost' | null {
  pr.vy -= ULT.rocket.gravity * dt;
  const v = Math.hypot(pr.vx, pr.vy, pr.vz);
  const [dx, dy, dz] = [pr.vx / v, pr.vy / v, pr.vz / v];
  const len = v * dt;
  let t = len;
  let normal: Vec3 = [0, 1, 0];
  let hit = false;
  for (const b of world.boxes) {
    const h = rayAabb(pr.x, pr.y, pr.z, dx, dy, dz, b, t);
    if (h && h.tIn < t) {
      t = h.tIn;
      normal = h.normal;
      hit = true;
    }
  }
  let body: T | null = null;
  for (const b of bodies) {
    const h = rayHitDummy(b, pr.x, pr.y, pr.z, dx, dy, dz, t);
    if (h && h.t < t) {
      t = h.t;
      body = b;
      normal = [-dx, -dy, -dz];
    }
  }
  // 벽에서 살짝 띄워 터뜨린다(가림 판정이 그 벽에 막히지 않게)
  const back = hit || body ? Math.max(0, t - 0.05) : t;
  pr.x += dx * back;
  pr.y += dy * back;
  pr.z += dz * back;
  if (hit || body) return { body, normal };
  return pr.y < -40 || Math.hypot(pr.x, pr.z) > 400 ? 'lost' : null;
}

/** 폭발 피해: full 안은 그대로, 바깥으로 갈수록 edge까지. 발·몸통·머리 중 하나라도 보이면 맞는다 */
export function rocketDamage(world: World, at: Vec3, p: { x: number; y: number; z: number }): number {
  const { damage, full, radius, edge } = ULT.rocket;
  let best = 0;
  for (const h of [0.2, 0.9, 1.5]) {
    const [dx, dy, dz] = [p.x - at[0], p.y + h - at[1], p.z - at[2]];
    const d = Math.hypot(dx, dy, dz);
    if (d >= radius) continue;
    if (d > 1e-3 && firstBlock(world.boxes, at[0], at[1], at[2], dx / d, dy / d, dz / d, d, true) < d) continue;
    best = Math.max(best, d <= full ? damage : damage - ((damage - edge) * (d - full)) / (radius - full));
  }
  return Math.round(best);
}

/** 상대의 둔화 장판 위에 있으면 느려지는 배율 */
export function fieldSlow(fields: readonly Field[], p: PlayerState, isFoe: (owner: number) => boolean): number {
  if (p.duel || p.invulnerable > 0) return 1;
  const on = fields.some((f) => isFoe(f.owner) && Math.hypot(p.x - f.pos[0], p.z - f.pos[2]) < ULT.opus.radius && p.y - f.pos[1] < 1 && f.pos[1] - p.y < 0.7);
  return on ? ULT.opus.slow : 1;
}
