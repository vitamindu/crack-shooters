/**
 * 봇 두뇌(4단계, docs/00-spec.md §K-1): 감각(시야·소리) → 목표(지점·지키기·폭탄) → 길찾기 → 교전(반응·조준 오차·연사 묶음).
 * 입력을 만들 뿐이고, 움직임·사격 판정은 사람과 같은 코드(stepPlayer·stepWeapons)를 탄다. 결정적(시드 난수).
 */
import { BOT, BOT_SKILL, type BotDifficulty, type BotSkill } from '../data/bots';
import type { AgentId } from '../data/agents';
import { BOMB_MODE } from '../data/match';
import { HITBOX } from '../data/hitbox';
import { WEAPONS } from '../data/weapons';
import { hitboxScaleY } from './dummies';
import type { BombSite, MatchLayout, Side, SiteId, Vec3, World } from './map';
import type { BombState, MatchInput, MatchMode, Phase } from './match';
import { clearLine, findPath, nearestNode, type Nav } from './nav';
import { eyeHeight, type DeathCause, type PlayerState } from './player';
import { firstBlock } from './ray';
import type { Rng } from './rng';
import type { Team } from './score';
import type { Smoke } from './throwables';
import { currentWeapon, type Loadout } from './weapons';
import type { Wallet } from './economy';
import type { Drop } from './drops';
import { DROPS, WEAPON_PRICE, type BuyableWeapon } from '../data/economy';
import type { WeaponId } from '../data/weapons';

const DEG = Math.PI / 180;

/** 경기에 선 사람(id 0)과 봇 */
export interface Fighter {
  id: number;
  name: string;
  team: Team;
  p: PlayerState;
  loadout: Loadout;
  /** 죽은 원인(죽기 전엔 null): 누가(null이면 스스로·환경), 무엇으로, 머리였나 */
  /** pen: 벽이나 다른 사람을 뚫은 총알에 죽었다 */
  killedBy: { by: number | null; weapon: WeaponId | DeathCause; head: boolean; pen?: boolean } | null;
  /** 돈과 이번 구매 단계에 산 것(폭파 모드, §E-2) */
  wallet: Wallet;
  /** 캐릭터(§P): 겉모습과 작은 능력 */
  agent: AgentId;
}

export interface Bot extends Fighter {
  brain: BotBrain;
  flashLeft: number;
  /** 데스매치 부활까지 남은 시간 */
  respawnLeft: number;
  seenAlive: boolean;
  /** 온라인: 사람이 조종한다(입력은 네트워크에서) */
  remote?: boolean;
  /** 온라인: 경기 중 나갔다(탈주, J7). 다시 나오지 않는다 */
  gone?: boolean;
}

export interface BotBrain {
  skill: BotSkill;
  /** 지키는 자리(수비, 라운드 시작 때 정한다) */
  holdNode: number | null;
  /** 공격할 때 거쳐 가는 길(라운드 시작 때 정한다) */
  viaNode: number | null;
  viaDone: boolean;
  goalKey: string;
  goalNode: number | null;
  goalPoint: Vec3 | null;
  holdYaw: number | null;
  path: number[];
  stuckFor: number;
  stuckCheck: number;
  lastX: number;
  lastZ: number;
  jumpNext: boolean;
  scanLeft: number;
  target: number | null;
  targetVisible: boolean;
  reactLeft: number;
  lastSeen: Vec3 | null;
  lastSeenAge: number;
  heard: Vec3 | null;
  heardAge: number;
  /** 지금 보는 방향(반동 보정 전) */
  yaw: number;
  pitch: number;
  /** 조준 오차(라디안) */
  errYaw: number;
  errPitch: number;
  aimHead: boolean;
  burstLeft: number;
  pauseLeft: number;
  fireToggle: boolean;
  strafeDir: number;
  strafeLeft: number;
  crouchFight: boolean;
  roamClock: number;
}

export function createBrain(difficulty: BotDifficulty, yaw: number): BotBrain {
  const skill = BOT_SKILL[difficulty];
  return {
    skill, holdNode: null, viaNode: null, viaDone: false,
    goalKey: '', goalNode: null, goalPoint: null, holdYaw: null, path: [],
    stuckFor: 0, stuckCheck: 0, lastX: 0, lastZ: 0, jumpNext: false,
    scanLeft: 0, target: null, targetVisible: false, reactLeft: 0,
    lastSeen: null, lastSeenAge: 99, heard: null, heardAge: 99,
    yaw, pitch: 0, errYaw: 0, errPitch: 0, aimHead: false,
    burstLeft: skill.burst, pauseLeft: 0, fireToggle: false, strafeDir: 1, strafeLeft: 0, crouchFight: false,
    roamClock: 0,
  };
}

/** 라운드·부활 때 감각과 목표만 비운다(성격은 그대로) */
export function resetBrain(b: BotBrain, yaw: number): void {
  Object.assign(b, createBrain(difficultyOf(b.skill), yaw), { holdNode: b.holdNode, viaNode: b.viaNode });
}

function difficultyOf(s: BotSkill): BotDifficulty {
  return (Object.keys(BOT_SKILL) as BotDifficulty[]).find((k) => BOT_SKILL[k] === s) ?? 'normal';
}

export interface BotContext {
  /** 시야·길찾기용 월드(장벽 없음) */
  world: World;
  nav: Nav;
  layout: MatchLayout;
  /** 지점별 설치 노드 */
  plantNode: Readonly<Partial<Record<SiteId, number>>>;
  mode: MatchMode;
  phase: Phase;
  /** 이 봇 팀의 진영 */
  side: Side;
  fighters: readonly Fighter[];
  smokes: readonly Smoke[];
  bomb: BombState;
  /** 바닥에 떨어진 무기(§E-2-1) */
  drops: readonly Drop[];
  /** 공격팀이 노리는 지점 */
  targetSite: BombSite['id'];
  time: number;
  rng: Rng;
}

/** 소리를 들었다(총소리·발소리) */
export function hearSound(b: BotBrain, pos: Vec3): void {
  b.heard = pos;
  b.heardAge = 0;
}

/** 봇이 한 발 쐈다: 연사 묶음을 센다 */
export function botFired(b: BotBrain): void {
  b.burstLeft -= 1;
  if (b.burstLeft <= 0) {
    b.burstLeft = b.skill.burst;
    b.pauseLeft = b.skill.burstPause;
  }
}

function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function yawTo(x0: number, z0: number, x1: number, z1: number): number {
  return Math.atan2(-(x1 - x0), -(z1 - z0));
}

function eyeOf(p: PlayerState): Vec3 {
  return [p.x, p.y + eyeHeight(p), p.z];
}

/** 몸의 머리·가슴 높이(발 기준, 앉으면 줄어든다) */
function aimPoint(p: PlayerState, head: boolean): Vec3 {
  const s = hitboxScaleY(p.crouched);
  const y = head ? HITBOX.head.center[1] : (HITBOX.body.min[1] + HITBOX.body.max[1]) / 2;
  return [p.x, p.y + y * s, p.z];
}

/** 연막 구 안을 지나는가 */
export function throughSmoke(smokes: readonly Smoke[], a: Vec3, b: Vec3): boolean {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len2 = dx * dx + dy * dy + dz * dz;
  for (const s of smokes) {
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((s.x - a[0]) * dx + (s.y - a[1]) * dy + (s.z - a[2]) * dz) / len2)) : 0;
    const cx = a[0] + dx * t - s.x;
    const cy = a[1] + dy * t - s.y;
    const cz = a[2] + dz * t - s.z;
    if (cx * cx + cy * cy + cz * cz < s.radius * s.radius) return true;
  }
  return false;
}

function lineOpen(world: World, smokes: readonly Smoke[], a: Vec3, b: Vec3): boolean {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return true;
  if (firstBlock(world.boxes, a[0], a[1], a[2], dx / len, dy / len, dz / len, len, false) < len - 0.05) return false;
  return !throughSmoke(smokes, a, b);
}

/** 눈에서 상대가 보이는가. fov면 시야각 안만 */
export function canSee(world: World, smokes: readonly Smoke[], eye: Vec3, lookYaw: number, t: PlayerState, fov: boolean, fovDeg: number = BOT.fovDeg, range: number = BOT.sightRange): boolean {
  if (!t.alive) return false;
  const d = Math.hypot(t.x - eye[0], t.z - eye[2]);
  if (d > range) return false;
  if (fov && d > 1.5) {
    const diff = Math.abs(wrap(yawTo(eye[0], eye[2], t.x, t.z) - lookYaw));
    if (diff > (fovDeg / 2) * DEG) return false;
  }
  return lineOpen(world, smokes, eye, aimPoint(t, true)) || lineOpen(world, smokes, eye, aimPoint(t, false));
}

interface Goal {
  key: string;
  node: number | null;
  point: Vec3 | null;
  holdYaw: number | null;
  action: 'plant' | 'defuse' | null;
}

const STAY: Goal = { key: 'stay', node: null, point: null, holdYaw: null, action: null };

function inSite(site: BombSite, p: PlayerState): boolean {
  const { min, max } = site.zone;
  return p.x >= min[0] && p.x <= max[0] && p.y >= min[1] && p.y <= max[1] && p.z >= min[2] && p.z <= max[2];
}

function holdNodes(ctx: BotContext, area: SiteId | 'mid'): number[] {
  const out: number[] = [];
  ctx.nav.nodes.forEach((n, i) => {
    if (n.hold?.area === area) out.push(i);
  });
  return out;
}

/** 지금 할 일 */
function objective(ctx: BotContext, bot: Bot): Goal {
  const p = bot.p;
  if (ctx.phase === 'buy' || ctx.phase === 'end' || ctx.phase === 'over') return STAY;

  if (ctx.mode === 'tdm') {
    // 무작위 노드를 돌아다닌다(도착하거나 오래되면 바꾼다)
    const b = bot.brain;
    if (b.goalKey.startsWith('roam') && b.goalNode !== null && b.roamClock < 25) {
      const n = ctx.nav.nodes[b.goalNode]!.pos;
      if (Math.hypot(n[0] - p.x, n[2] - p.z) > BOT.arrive * 2) return { key: b.goalKey, node: b.goalNode, point: null, holdYaw: null, action: null };
    }
    const pick = ctx.rng.int(ctx.nav.nodes.length);
    b.roamClock = 0;
    return { key: `roam${pick}-${ctx.time.toFixed(2)}`, node: pick, point: null, holdYaw: null, action: null };
  }

  // 싸우는 중이 아니면 가까이 떨어진 더 좋은 무기를 주우러 간다(§E-2-1). 폭탄 운반·해체가 먼저
  const busy = (ctx.bomb.status === 'carried' && ctx.bomb.carrier === bot.id) || (ctx.bomb.status === 'planted' && ctx.side === 'defend');
  const fighting = bot.brain.target !== null && bot.brain.targetVisible;
  if (!busy && !fighting) {
    const grab = betterDrop(ctx, bot);
    if (grab) return { key: `grab${grab.id}`, node: nearestNode(ctx.nav, ctx.world, ...grab.pos), point: grab.pos, holdYaw: null, action: null };
  }

  const bomb = ctx.bomb;
  const sites = ctx.layout.sites;
  if (ctx.side === 'attack') {
    if (bomb.status === 'planted') {
      // 폭탄 근처 노드를 나눠 지킨다(폭탄 반대쪽을 본다)
      const near: number[] = [];
      ctx.nav.nodes.forEach((n, i) => {
        if (Math.hypot(n.pos[0] - bomb.pos[0], n.pos[2] - bomb.pos[2]) < 10) near.push(i);
      });
      const node = near.length > 0 ? near[bot.id % near.length]! : nearestNode(ctx.nav, ctx.world, ...bomb.pos);
      const np = ctx.nav.nodes[node]!.pos;
      const away = Math.hypot(np[0] - bomb.pos[0], np[2] - bomb.pos[2]) > 1 ? yawTo(bomb.pos[0], bomb.pos[2], np[0], np[2]) : p.yaw;
      return { key: `guard${node}`, node, point: null, holdYaw: away, action: null };
    }
    if (bomb.status === 'carried' && bomb.carrier === bot.id) {
      const site = sites.find((s) => s.id === ctx.targetSite) ?? sites[0]!;
      if (inSite(site, p) && p.grounded) return { key: 'plant', node: null, point: null, holdYaw: null, action: 'plant' };
      return { key: `toPlant${site.id}`, node: ctx.plantNode[site.id] ?? 0, point: null, holdYaw: null, action: null };
    }
    if (bomb.status === 'dropped') {
      // 살아 있는 공격 봇 중 폭탄에 가장 가까운 봇이 주우러 간다
      let nearest: Fighter | null = null;
      let best = Infinity;
      for (const f of ctx.fighters) {
        if (f.team !== bot.team || !f.p.alive || !('brain' in f)) continue;
        const d = Math.hypot(f.p.x - bomb.pos[0], f.p.z - bomb.pos[2]);
        if (d < best) {
          best = d;
          nearest = f;
        }
      }
      if (nearest === bot) {
        return { key: 'pickup', node: nearestNode(ctx.nav, ctx.world, ...bomb.pos), point: bomb.pos, holdYaw: null, action: null };
      }
    }
    const holds = holdNodes(ctx, ctx.targetSite);
    const node = holds[bot.id % Math.max(1, holds.length)] ?? ctx.plantNode[ctx.targetSite] ?? 0;
    const nd = ctx.nav.nodes[node]!;
    return { key: `take${node}`, node, point: null, holdYaw: nd.hold ? wrap(nd.hold.yaw + Math.PI) : null, action: null };
  }

  // 수비
  if (bomb.status === 'planted') {
    const d = Math.hypot(p.x - bomb.pos[0], p.z - bomb.pos[2]);
    if (d <= BOMB_MODE.defuseRange * 0.8 && Math.abs(p.y - bomb.pos[1]) < 1.5 && p.grounded) {
      return { key: 'defuse', node: null, point: null, holdYaw: null, action: 'defuse' };
    }
    return { key: 'toBomb', node: nearestNode(ctx.nav, ctx.world, ...bomb.pos), point: bomb.pos, holdYaw: null, action: null };
  }
  const node = bot.brain.holdNode ?? ctx.plantNode[ctx.layout.sites[0]!.id] ?? 0;
  const nd = ctx.nav.nodes[node]!;
  return { key: `hold${node}`, node, point: null, holdYaw: nd.hold?.yaw ?? null, action: null };
}

function gunPrice(id: WeaponId | undefined): number {
  return id ? WEAPON_PRICE[id as BuyableWeapon] ?? 0 : -1;
}

/** 가까이(10m) 떨어진, 지금 그 칸 무기보다 비싼 무기 */
function betterDrop(ctx: BotContext, bot: Bot): Drop | null {
  const p = bot.p;
  let best: Drop | null = null;
  let bestD = Infinity;
  for (const d of ctx.drops) {
    if (d.owner === bot.id && d.lockLeft > 0) continue;
    const dist = Math.hypot(d.pos[0] - p.x, d.pos[2] - p.z);
    if (dist > DROPS.botSeek || Math.abs(d.pos[1] - p.y) > 3 || dist >= bestD) continue;
    const slot = WEAPONS[d.weapon.id].slot;
    const cur = slot === 'primary' ? bot.loadout.primary : bot.loadout.secondary;
    if (gunPrice(d.weapon.id) <= gunPrice(cur?.id)) continue;
    best = d;
    bestD = dist;
  }
  return best;
}

function setGoal(ctx: BotContext, bot: Bot, g: Goal): void {
  const b = bot.brain;
  if (b.goalKey === g.key) return;
  b.goalKey = g.key;
  b.goalNode = g.node;
  b.goalPoint = g.point;
  b.holdYaw = g.holdYaw;
  b.stuckFor = 0;
  planPath(ctx, bot);
}

function planPath(ctx: BotContext, bot: Bot): void {
  const b = bot.brain;
  const p = bot.p;
  b.path = [];
  if (b.goalNode === null) return;
  const start = nearestNode(ctx.nav, ctx.world, p.x, p.y, p.z);
  let path: number[] = [start];
  // 공격은 정해 둔 길(via)을 한 번 거쳐 간다
  if (ctx.side === 'attack' && ctx.mode === 'bomb' && b.viaNode !== null && !b.viaDone && b.goalKey.startsWith('take')) {
    const a = findPath(ctx.nav, start, b.viaNode) ?? [];
    const c = findPath(ctx.nav, b.viaNode, b.goalNode) ?? [];
    path = path.concat(a, c);
  } else {
    path = path.concat(findPath(ctx.nav, start, b.goalNode) ?? []);
  }
  // 바로 다음 노드가 이미 보이고 더 가까우면 시작 노드를 건너뛴다
  while (path.length >= 2) {
    const n0 = ctx.nav.nodes[path[0]!]!.pos;
    const n1 = ctx.nav.nodes[path[1]!]!.pos;
    const here: Vec3 = [p.x, p.y, p.z];
    if (Math.hypot(n1[0] - p.x, n1[2] - p.z) < Math.hypot(n1[0] - n0[0], n1[2] - n0[2]) && Math.abs(n1[1] - p.y) < 0.5 && clearLine(ctx.world, here, n1)) {
      path.shift();
    } else break;
  }
  b.path = path;
}

/** 이번 틱 입력을 만든다 */
export function thinkBot(ctx: BotContext, bot: Bot, dt: number): MatchInput {
  const b = bot.brain;
  const p = bot.p;
  const s = b.skill;
  const out: MatchInput = {
    moveX: 0, moveY: 0, yaw: b.yaw, pitch: b.pitch, jump: false, crouch: false,
    fire: false, reload: false, switchWeapon: false, selectSlot: null, scope: false, throwHeld: false, selectThrow: null, bombHeld: false,
    buy: null, sell: null, drop: false, dropBomb: false, pickup: false,
  };
  b.lastSeenAge += dt;
  b.heardAge += dt;
  b.roamClock += dt;
  b.pauseLeft = Math.max(0, b.pauseLeft - dt);
  const eye = eyeOf(p);
  const blind = bot.flashLeft > BOT.blindAt;

  // ── 감각: 일정 간격으로 둘러본다
  b.scanLeft -= dt;
  if (b.scanLeft <= 0) {
    b.scanLeft += BOT.scanInterval;
    scan(ctx, bot, eye, blind);
  }
  const target = b.target !== null ? ctx.fighters.find((f) => f.id === b.target) : undefined;
  if (target && !target.p.alive) {
    b.target = null;
    b.targetVisible = false;
  }

  // ── 목표와 길
  const goal = objective(ctx, bot);
  setGoal(ctx, bot, goal);

  const w = currentWeapon(bot.loadout);
  const def = WEAPONS[w.id];
  let wantYaw = b.yaw;
  let wantPitch = 0;
  let move: [number, number] | null = null;
  let walk = false;

  if (b.target !== null && b.targetVisible && target) {
    // ── 교전
    const tp = target.p;
    const ap = aimPoint(tp, b.aimHead);
    const dx = ap[0] - eye[0];
    const dz = ap[2] - eye[2];
    const horiz = Math.hypot(dx, dz);
    wantYaw = yawTo(eye[0], eye[2], ap[0], ap[2]) + b.errYaw;
    wantPitch = Math.atan2(ap[1] - eye[1], horiz) + b.errPitch;
    const k = Math.exp(-dt / s.errorTau);
    b.errYaw *= k;
    b.errPitch *= k;
    b.reactLeft -= dt;
    b.lastSeen = [tp.x, tp.y, tp.z];
    b.lastSeenAge = 0;

    const close = horiz < BOT.closeRange;
    if (close && s.strafe) {
      b.strafeLeft -= dt;
      if (b.strafeLeft <= 0) {
        b.strafeDir = ctx.rng.next() < 0.5 ? -1 : 1;
        b.strafeLeft = 0.4 + ctx.rng.next() * 0.6;
      }
      // 상대를 보면서 옆으로 걷는다
      const ry = yawTo(eye[0], eye[2], tp.x, tp.z);
      move = [Math.cos(ry) * b.strafeDir, -Math.sin(ry) * b.strafeDir];
      walk = true;
    }
    out.crouch = !close && b.crouchFight;

    turn(b, wantYaw, wantPitch, s, dt);
    const offYaw = Math.abs(wrap(b.yaw - wantYaw));
    const offPitch = Math.abs(b.pitch - wantPitch);
    const range = def.cls === 'shotgun' ? (def.slot === 'secondary' ? 9 : 20) : def.cls === 'knife' ? 0 : def.range;
    const wants = b.reactLeft <= 0 && offYaw < BOT.fireCone * DEG && offPitch < BOT.fireCone * DEG && horiz <= range && b.pauseLeft <= 0 && !blind;
    if (wants) {
      if (def.mode === 'auto') out.fire = true;
      else {
        b.fireToggle = !b.fireToggle;
        out.fire = b.fireToggle;
      }
    }
  } else {
    // ── 이동(길 따라가기). 놓친 적·들은 소리 쪽을 본다
    const lookAt = b.lastSeen && b.lastSeenAge < BOT.memory ? b.lastSeen : b.heard && b.heardAge < BOT.memory ? b.heard : null;
    // 데스매치·공격(설치 전)은 놓친 적을 쫓는다
    const chase = b.lastSeen !== null && b.lastSeenAge < BOT.memory && goal.action === null
      && (ctx.mode === 'tdm' || (ctx.side === 'attack' && ctx.bomb.carrier !== bot.id && ctx.bomb.status !== 'planted'));
    if (chase && b.lastSeen) {
      const ls = b.lastSeen;
      if (Math.hypot(ls[0] - p.x, ls[2] - p.z) > 1.2) move = dirTo(p, ls);
      else b.lastSeen = null;
    } else {
      move = follow(ctx, bot);
    }

    if (goal.action === 'plant' || goal.action === 'defuse') {
      out.bombHeld = true;
      move = null;
    }

    if (lookAt) {
      wantYaw = yawTo(p.x, p.z, lookAt[0], lookAt[2]);
      wantPitch = 0;
    } else if (move) {
      wantYaw = Math.atan2(-move[0], -move[1]);
      wantPitch = 0;
    } else if (b.holdYaw !== null) {
      // 지키는 중: 정해진 방향을 중심으로 천천히 훑는다
      wantYaw = b.holdYaw + Math.sin(ctx.time * 0.6 + bot.id) * 25 * DEG;
      wantPitch = 0;
    }
    turn(b, wantYaw, wantPitch, s, dt);
    b.fireToggle = false;
    // 한가할 때 재장전
    if (def.cls !== 'knife' && !w.reloading && w.mag < def.magSize * 0.4 && w.reserve > 0) out.reload = true;
  }

  if (move) {
    // 월드 방향 → 조이스틱(앞 = (-sin, -cos), 오른쪽 = (cos, -sin))
    const sy = Math.sin(b.yaw);
    const cy = Math.cos(b.yaw);
    const fwd = -sy * move[0] - cy * move[1];
    const right = cy * move[0] - sy * move[1];
    const mag = Math.hypot(fwd, right) || 1;
    const stick = walk ? BOT.walkStick : 1;
    out.moveY = (fwd / mag) * stick;
    out.moveX = (right / mag) * stick;
  }

  // 막힘 확인: 움직이려는데 제자리면 점프, 더 오래면 길을 다시 찾는다
  b.stuckCheck += dt;
  if (b.stuckCheck >= 0.25) {
    const moved = Math.hypot(p.x - b.lastX, p.z - b.lastZ);
    b.lastX = p.x;
    b.lastZ = p.z;
    if (move && !walk && moved < 0.25) b.stuckFor += b.stuckCheck;
    else b.stuckFor = 0;
    b.stuckCheck = 0;
    if (b.stuckFor >= BOT.stuckTime * 2) {
      b.stuckFor = 0;
      planPath(ctx, bot);
    } else if (b.stuckFor >= BOT.stuckTime) {
      b.jumpNext = true;
    }
  }
  if (b.jumpNext && p.grounded) {
    out.jump = true;
    b.jumpNext = false;
  }

  // 반동 보정: 화면 반동의 일부를 되돌려 조준선을 유지한다
  out.yaw = b.yaw - w.kickYaw * s.recoilComp;
  out.pitch = b.pitch - w.kickPitch * s.recoilComp;
  return out;
}

function turn(b: BotBrain, yaw: number, pitch: number, s: BotSkill, dt: number): void {
  const max = s.turnSpeed * DEG * dt;
  const dy = wrap(yaw - b.yaw);
  b.yaw = wrap(b.yaw + Math.max(-max, Math.min(max, dy)));
  const dp = pitch - b.pitch;
  b.pitch += Math.max(-max, Math.min(max, dp));
}

function dirTo(p: PlayerState, to: Vec3): [number, number] {
  const dx = to[0] - p.x;
  const dz = to[2] - p.z;
  const d = Math.hypot(dx, dz) || 1;
  return [dx / d, dz / d];
}

/** 길을 따라 다음 지점으로 가는 방향. 다 왔으면 null */
function follow(ctx: BotContext, bot: Bot): [number, number] | null {
  const b = bot.brain;
  const p = bot.p;
  while (b.path.length > 0) {
    const n = ctx.nav.nodes[b.path[0]!]!.pos;
    if (Math.hypot(n[0] - p.x, n[2] - p.z) < BOT.arrive && Math.abs(n[1] - p.y) < 1.2) {
      if (b.path[0] === b.viaNode) b.viaDone = true;
      b.path.shift();
      continue;
    }
    return dirTo(p, n);
  }
  const gp = b.goalPoint;
  if (gp && Math.hypot(gp[0] - p.x, gp[2] - p.z) > 0.3) return dirTo(p, gp);
  return null;
}

/** 둘러보기: 보이는 적 중 하나를 고르고, 달리는 발소리를 듣는다 */
function scan(ctx: BotContext, bot: Bot, eye: Vec3, blind: boolean): void {
  const b = bot.brain;
  if (blind) {
    b.targetVisible = false;
    return;
  }
  let best: Fighter | null = null;
  let bestD = Infinity;
  let keep = false;
  for (const f of ctx.fighters) {
    if (f.team === bot.team || !f.p.alive) continue;
    const d = Math.hypot(f.p.x - eye[0], f.p.z - eye[2]);
    // 이미 싸우는 상대는 시야각과 상관없이 따라간다
    const tracking = f.id === b.target;
    if (canSee(ctx.world, ctx.smokes, eye, b.yaw, f.p, !tracking)) {
      if (tracking) keep = true;
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    } else if (f.p.gait === 'run' && d < BOT.hearStep) {
      hearSound(b, [f.p.x, f.p.y, f.p.z]);
    }
  }
  if (keep) {
    b.targetVisible = true;
    return;
  }
  if (!best) {
    b.targetVisible = false;
    if (b.target !== null) b.target = null;
    return;
  }
  // 새 상대: 반응 시간과 조준 오차를 새로 정한다
  const rng = ctx.rng;
  b.target = best.id;
  b.targetVisible = true;
  b.reactLeft = b.skill.reaction * (0.8 + rng.next() * 0.4);
  const th = rng.next() * Math.PI * 2;
  const mag = b.skill.aimError * DEG * (0.6 + rng.next() * 0.4);
  b.errYaw = Math.cos(th) * mag;
  b.errPitch = Math.sin(th) * mag * 0.6;
  b.aimHead = rng.next() < b.skill.headChance;
  b.crouchFight = rng.next() < b.skill.crouchChance;
}

/** 봇 총구 위치(눈 앞 아래, 화면 전용 표시와 소리용) */
export function botMuzzle(p: PlayerState): Vec3 {
  const e = eyeOf(p);
  const s = Math.sin(p.yaw);
  const c = Math.cos(p.yaw);
  return [e[0] - s * 0.6 + c * 0.18, e[1] - 0.2, e[2] - c * 0.6 - s * 0.18];
}
