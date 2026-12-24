/**
 * 연습 모드 시뮬레이션: 플레이어 1명 + 허수아비 + 투척물. 결정적(시드 난수).
 * 사격 판정(히트스캔·관통)과 폭발 판정을 여기서 한다. 3단계 이후 경기 시뮬레이션도 같은 판정 함수를 쓴다.
 */
import { HITBOX } from '../data/hitbox';
import { MELEE, SHOOTING, WEAPONS, penetrationOf, damageAt, type HitZone, type WeaponId } from '../data/weapons';
import type { ProjectileId } from '../data/throwables';
import { createDummy, damageDummy, rayHitDummy, stepDummy, type Body, type Dummy } from './dummies';
import type { MapData, Vec3, World } from './map';
import { createPlayer, damagePlayer, eyeHeight, stepPlayer, type PlayerEvent, type PlayerInput, type PlayerState } from './player';
import { dirFromAngles, rayAabb } from './ray';
import { createRng, type Rng } from './rng';
import { createSmoke, flashDuration, grenadeDamage, launch, moveProjectile, type Projectile, type Smoke } from './throwables';
import { createLoadout, moveSpeedOf, stepWeapons, type CombatInput, type Loadout, type WeaponAction } from './weapons';

const DEG = Math.PI / 180;

export interface PracticeState {
  time: number;
  player: PlayerState;
  loadout: Loadout;
  dummies: Dummy[];
  projectiles: Projectile[];
  smokes: Smoke[];
  nextId: number;
  rng: Rng;
  /** 섬광 남은 시간과 처음 길이(초) */
  flashLeft: number;
  flashTotal: number;
}

export type PracticeInput = PlayerInput & CombatInput;

export interface Pellet {
  end: Vec3;
  /** 벽에 맞았으면 그 면의 법선(탄흔용), 허수아비·허공이면 null */
  normal: Vec3 | null;
  /** 관통한 얇은 벽 입구(탄흔용) */
  holes: { point: Vec3; normal: Vec3 }[];
  /** 지나간 사람 몸들의 자리와 부위(화면: 피격 입자·움찔) */
  flesh?: { point: Vec3; zone: HitZone }[];
}

export type GameEvent =
  | PlayerEvent
  | Exclude<WeaponAction, { type: 'fire' } | { type: 'launch' } | { type: 'melee' } | { type: 'throwRelease' }>
  | { type: 'shot'; weapon: WeaponId; origin: Vec3; pellets: Pellet[]; tracer: boolean }
  | { type: 'swing'; weapon: WeaponId; hit: boolean }
  /** by: 맞힌 사람(온라인에서 누구에게 보낼지) */
  | { type: 'hit'; targetId: number; zone: HitZone; damage: number; killed: boolean; penetrated: boolean; point: Vec3; source: WeaponId | 'grenade' | 'fire'; by?: number }
  | { type: 'throw'; id: number; kind: ProjectileId }
  | { type: 'bounce'; id: number; pos: Vec3 }
  | { type: 'explode'; id: number; pos: Vec3 }
  | { type: 'smokeStart'; smokeId: number; pos: Vec3 }
  | { type: 'smokeEnd'; smokeId: number }
  | { type: 'flash'; id: number; pos: Vec3; duration: number }
  /** id: 다친 사람(온라인에서 누구에게 보낼지) */
  | { type: 'playerHurt'; damage: number; cause: 'grenade' | 'bomb' | 'shot' | 'fire'; from?: Vec3; id?: number; /** 머리에 맞았다(화면 흔들림) */ head?: boolean }
  | { type: 'dummyRespawn'; id: number };

export function createPractice(map: MapData, seed = 1): PracticeState {
  const spawn = map.spawns[0];
  if (!spawn) throw new Error('스폰이 없다');
  return {
    time: 0,
    player: createPlayer(spawn),
    loadout: createLoadout('lancer', 'spark', true),
    dummies: map.dummies.map((d, i) => createDummy(i, d)),
    projectiles: [],
    smokes: [],
    nextId: 1,
    rng: createRng(seed),
    flashLeft: 0,
    flashTotal: 0,
  };
}

export interface TraceResult<T extends Body = Body> {
  t: number;
  normal: Vec3 | null;
  target: { body: T; zone: HitZone } | null;
  penetrated: boolean;
  holes: { t: number; normal: Vec3 }[];
}

export interface BulletPath<T extends Body = Body> {
  /** 멈춘 곳(두꺼운 벽 또는 사거리 끝) */
  t: number;
  normal: Vec3 | null;
  /** 지나간 몸, 가까운 순서. wall = 그 앞에서 얇은 벽을 뚫었다 */
  bodies: { body: T; zone: HitZone; t: number; wall: boolean }[];
  holes: { t: number; normal: Vec3 }[];
}

/** 총알 한 줄: 얇은 벽은 최대 N개 관통, 사람은 모두 관통, 두꺼운 벽에서 멈춘다 */
export function traceBullet<T extends Body>(
  world: World, targets: readonly T[], ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, range: number,
): BulletPath<T> {
  const hits: { tIn: number; normal: Vec3; thin: boolean }[] = [];
  for (const b of world.boxes) {
    const h = rayAabb(ox, oy, oz, dx, dy, dz, b, range);
    if (h) hits.push({ tIn: h.tIn, normal: h.normal, thin: b.thin === true });
  }
  hits.sort((a, b) => a.tIn - b.tIn);
  let stopT = range;
  let normal: Vec3 | null = null;
  const holes: { t: number; normal: Vec3 }[] = [];
  for (const h of hits) {
    if (h.thin && holes.length < SHOOTING.maxPenetrations) {
      holes.push({ t: h.tIn, normal: h.normal });
      continue;
    }
    stopT = h.tIn;
    normal = h.normal;
    break;
  }
  const firstThin = holes[0]?.t ?? Infinity;
  const bodies: BulletPath<T>['bodies'] = [];
  for (const d of targets) {
    const r = rayHitDummy(d, ox, oy, oz, dx, dy, dz, stopT);
    if (r && r.t < stopT) bodies.push({ body: d, zone: r.zone, t: r.t, wall: r.t > firstThin });
  }
  bodies.sort((a, b) => a.t - b.t);
  return { t: stopT, normal, bodies, holes };
}

/** 가장 가까운 몸 하나에서 멈추는 한 줄(칼) */
export function traceRay<T extends Body>(
  world: World, targets: readonly T[], ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, range: number,
): TraceResult<T> {
  const b = traceBullet(world, targets, ox, oy, oz, dx, dy, dz, range);
  const f = b.bodies[0];
  if (!f) return { t: b.t, normal: b.normal, target: null, penetrated: false, holes: b.holes };
  return { t: f.t, normal: null, target: { body: f.body, zone: f.zone }, penetrated: f.wall, holes: b.holes.filter((h) => h.t < f.t) };
}

/**
 * 칼 판정: 조준선 + 둘레 원뿔(MELEE). 가운데 줄이 맞으면 그것, 아니면 가장 가까이 맞은 줄.
 * 벽을 관통한 대상은 맞지 않는다.
 */
export function meleeTrace<T extends Body>(
  world: World, targets: readonly T[], ex: number, ey: number, ez: number, yaw: number, pitch: number, range: number,
): { body: T; zone: HitZone; t: number; point: Vec3 } | null {
  let best: { body: T; zone: HitZone; t: number; point: Vec3 } | null = null;
  for (let i = 0; i <= MELEE.rays; i++) {
    let ry = yaw;
    let rp = pitch;
    if (i > 0) {
      const th = ((i - 1) / MELEE.rays) * Math.PI * 2;
      ry += MELEE.coneDeg * DEG * Math.cos(th);
      rp += MELEE.coneDeg * DEG * Math.sin(th);
    }
    const [dx, dy, dz] = dirFromAngles(ry, rp);
    const tr = traceRay(world, targets, ex, ey, ez, dx, dy, dz, range);
    if (!tr.target || tr.penetrated) continue;
    if (i === 0) return { body: tr.target.body, zone: tr.target.zone, t: tr.t, point: point(ex, ey, ez, dx, dy, dz, tr.t) };
    if (!best || tr.t < best.t) best = { body: tr.target.body, zone: tr.target.zone, t: tr.t, point: point(ex, ey, ez, dx, dy, dz, tr.t) };
  }
  return best;
}

function point(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, t: number): Vec3 {
  return [ox + dx * t, oy + dy * t, oz + dz * t];
}

/** 퍼짐 원뿔(도) 안에서 고르게 방향을 뽑는다 */
function sampleCone(rng: Rng, yaw: number, pitch: number, spreadDeg: number): [number, number, number] {
  const r = spreadDeg * DEG * Math.sqrt(rng.next());
  const th = rng.next() * Math.PI * 2;
  return dirFromAngles(yaw + r * Math.cos(th), pitch + r * Math.sin(th));
}

export interface BodyHit<T extends Body> {
  body: T;
  damage: number;
  zone: HitZone;
  /** 벽이나 다른 사람을 뚫고 맞았다(산탄은 맞은 알이 모두 그럴 때) */
  penetrated: boolean;
  point: Vec3;
}

/**
 * 한 번 쏜 판정(산탄 포함): 퍼짐 안에서 방향을 뽑아 광선을 쏘고, 맞은 몸마다 피해를 합친다(부위는 가장 높은 것).
 * 피해를 실제로 주는 것은 호출한 쪽이 한다.
 */
export function resolveFire<T extends Body>(
  world: World, rng: Rng, targets: readonly T[], ex: number, ey: number, ez: number,
  a: { weapon: WeaponId; yaw: number; pitch: number; spread: number; count?: number },
): { pellets: Pellet[]; hits: BodyHit<T>[] } {
  const def = WEAPONS[a.weapon];
  const pellets: Pellet[] = [];
  const perTarget = new Map<T, BodyHit<T>>();
  const zoneRank = { head: 2, body: 1, leg: 0 };
  const pen = penetrationOf(def);
  for (let i = 0; i < (a.count ?? def.pellets); i++) {
    const [dx, dy, dz] = sampleCone(rng, a.yaw, a.pitch, a.spread);
    const tr = traceBullet(world, targets, ex, ey, ez, dx, dy, dz, def.range);
    const at = (t: number) => point(ex, ey, ez, dx, dy, dz, t);
    const pl: Pellet = { end: at(tr.t), normal: tr.normal, holes: tr.holes.map((h) => ({ point: at(h.t), normal: h.normal })) };
    if (tr.bodies.length > 0) pl.flesh = tr.bodies.map((b) => ({ point: at(b.t), zone: b.zone }));
    pellets.push(pl);
    // 앞사람을 지날 때마다 피해가 줄어든다
    let through = 1;
    for (const b of tr.bodies) {
      const penetrated = b.wall || through < 1;
      const dmg = damageAt(def, b.t, b.zone) * (b.wall ? pen : 1) * through;
      through *= pen;
      const prev = perTarget.get(b.body);
      if (prev) {
        prev.damage += dmg;
        prev.penetrated &&= penetrated;
        if (zoneRank[b.zone] > zoneRank[prev.zone]) prev.zone = b.zone;
      } else {
        perTarget.set(b.body, { body: b.body, damage: dmg, zone: b.zone, penetrated, point: at(b.t) });
      }
    }
  }
  const hits = [...perTarget.values()];
  for (const h of hits) h.damage = Math.round(h.damage);
  return { pellets, hits };
}

/** 투척물이 터질 때 호출한 쪽이 할 일(피해·섬광) */
export interface ThrownHandlers {
  grenade: (pr: Projectile) => void;
  flash: (pr: Projectile) => void;
  /** 화염병이 깨졌다(경기에서만) */
  molotov?: (pr: Projectile) => void;
}

/** 투척물 이동·폭발과 연막 시간. 연습과 경기가 같이 쓴다 */
export function stepThrown(
  world: World, st: Pick<PracticeState, 'projectiles' | 'smokes' | 'nextId'>, dt: number, events: GameEvent[], on: ThrownHandlers,
): void {
  for (const pr of [...st.projectiles]) {
    // 물감포 포탄은 경기가 따로 움직인다(ults.ts)
    if (pr.kind === 'rocket') continue;
    if (moveProjectile(world.boxes, pr, dt)) {
      if (pr.kind === 'molotov') pr.fuse = 0;
      else events.push({ type: 'bounce', id: pr.id, pos: [pr.x, pr.y, pr.z] });
    }
    pr.fuse -= dt;
    if (pr.fuse > 0) continue;
    st.projectiles.splice(st.projectiles.indexOf(pr), 1);
    const pos: Vec3 = [pr.x, pr.y, pr.z];
    if (pr.kind === 'grenade') {
      events.push({ type: 'explode', id: pr.id, pos });
      on.grenade(pr);
    } else if (pr.kind === 'smoke') {
      const sm = createSmoke(st.nextId++, pr.x, pr.y, pr.z);
      st.smokes.push(sm);
      events.push({ type: 'smokeStart', smokeId: sm.id, pos });
    } else if (pr.kind === 'molotov') {
      on.molotov?.(pr);
    } else {
      on.flash(pr);
    }
  }
  for (const sm of [...st.smokes]) {
    sm.left -= dt;
    if (sm.left <= 0) {
      st.smokes.splice(st.smokes.indexOf(sm), 1);
      events.push({ type: 'smokeEnd', smokeId: sm.id });
    }
  }
}

export function stepPractice(world: World, st: PracticeState, input: PracticeInput, dt: number): GameEvent[] {
  const events: GameEvent[] = [];
  const p = st.player;
  st.time += dt;

  if (p.alive) {
    events.push(...stepPlayer(world, p, input, dt, moveSpeedOf(st.loadout)));
  }
  const actions = p.alive ? stepWeapons(st.loadout, p, input, dt) : [];
  const ex = p.x;
  const ey = p.y + eyeHeight(p);
  const ez = p.z;

  for (const a of actions) {
    if (a.type === 'fire') {
      const { pellets, hits } = resolveFire(world, st.rng, st.dummies, ex, ey, ez, a);
      events.push({ type: 'shot', weapon: a.weapon, origin: [ex, ey, ez], pellets, tracer: a.shotNumber % SHOOTING.tracerEvery === 0 });
      for (const h of hits) {
        const killed = damageDummy(h.body, h.damage);
        events.push({ type: 'hit', targetId: h.body.id, zone: h.zone, damage: h.damage, killed, penetrated: h.penetrated, point: h.point, source: a.weapon });
      }
    } else if (a.type === 'melee') {
      const def = WEAPONS[a.weapon];
      const m = meleeTrace(world, st.dummies, ex, ey, ez, a.yaw, a.pitch, def.range);
      events.push({ type: 'swing', weapon: a.weapon, hit: m !== null });
      if (m) {
        const damage = damageAt(def, m.t, m.zone);
        const killed = damageDummy(m.body, damage);
        events.push({ type: 'hit', targetId: m.body.id, zone: m.zone, damage, killed, penetrated: false, point: m.point, source: a.weapon });
      }
    } else if (a.type === 'throwRelease') {
      const id = st.nextId++;
      st.projectiles.push(launch(id, a.kind, ex, ey, ez, p.yaw, p.pitch, p.vx, p.vz));
      events.push({ type: 'throw', id, kind: a.kind });
    } else if (a.type !== 'launch') {
      events.push(a);
    }
  }

  stepThrown(world, st, dt, events, {
    grenade: (pr) => {
      for (const d of st.dummies) {
        if (!d.alive) continue;
        const cy = d.y + HITBOX.body.min[1];
        const dmg = grenadeDamage(world.boxes, pr.x, pr.y, pr.z, d.x, cy, d.z);
        if (dmg > 0) {
          const killed = damageDummy(d, dmg);
          events.push({ type: 'hit', targetId: d.id, zone: 'body', damage: dmg, killed, penetrated: false, point: [d.x, cy, d.z], source: 'grenade' });
        }
      }
      if (p.alive) {
        const dmg = grenadeDamage(world.boxes, pr.x, pr.y, pr.z, p.x, p.y + HITBOX.body.min[1], p.z);
        if (dmg > 0) {
          events.push({ type: 'playerHurt', damage: dmg, cause: 'grenade' });
          events.push(...damagePlayer(p, dmg, 'grenade'));
        }
      }
    },
    flash: (pr) => {
      const [vx, vy, vz] = dirFromAngles(p.yaw, p.pitch);
      const dur = p.alive ? flashDuration(world.boxes, pr.x, pr.y, pr.z, ex, ey, ez, vx, vy, vz) : 0;
      if (dur > st.flashLeft) {
        st.flashLeft = dur;
        st.flashTotal = dur;
      }
      events.push({ type: 'flash', id: pr.id, pos: [pr.x, pr.y, pr.z], duration: dur });
    },
  });

  for (const d of st.dummies) {
    if (stepDummy(d, dt)) events.push({ type: 'dummyRespawn', id: d.id });
  }
  st.flashLeft = Math.max(0, st.flashLeft - dt);
  return events;
}

/** 다시 시작(연습): 플레이어만 되살리고 무기는 그대로 */
export function respawnPlayer(st: PracticeState, map: MapData): void {
  const spawn = map.spawns[0];
  if (!spawn) return;
  st.player = createPlayer(spawn);
  st.flashLeft = 0;
}
