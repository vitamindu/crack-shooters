/**
 * 경기 시뮬레이션(3·4단계): 폭파 모드 라운드·폭탄, 팀 데스매치. docs/00-spec.md §D-2, §K-1.
 * 사람 1명(id 0, 우리 팀) + 봇(우리 팀 빈자리와 상대 팀 전원). 사람과 봇은 같은 이동·무기·판정 코드를 쓴다.
 * 결정적(시드 난수).
 */
import {
  anchorBox, boxMeleeDamage, boxShotDamage, hurtAnchor, useAnchor, type AnchorAct,
} from './anchor';
import { snareBy, touchesWire, trapDevices, useTrap } from './trap';
import { fireSlow, healPlayer, ignite, inFire, launchMolotov, useMolotov, useShield, type Fire } from './skills';
import {
  chargeUlt, enterDuel, fieldSlow, isUltWeapon, launchRocket, leaveDuel, rebirth, rocketDamage, sameRealm, stepRocket, stepUltClock,
  ultInput, useUlt, worldOf, type Corpse, type Duel, type Field, type Scan, type Wave, waveTarget,
} from './ults';
import { ULT } from '../data/ults';
import { BOT, BOT_NAMES, BOT_WEAPONS, type BotDifficulty } from '../data/bots';
import { DROPS, ECONOMY, type ShopItem } from '../data/economy';
import { AGENTS, type AgentId, type Dash } from '../data/agents';
import { BOMB_MODE, TDM, TEAM_SIZE } from '../data/match';
import { PLAYER_STATS } from '../data/movement';
import { HITBOX } from '../data/hitbox';
import { SHOOTING, WEAPONS, damageAt, type WeaponId } from '../data/weapons';
import { botFired, botMuzzle, createBrain, hearSound, resetBrain, thinkBot, type Bot, type BotContext, type Fighter } from './bots';
import type { Aabb, BombSite, MapData, MapBox, MatchLayout, Side, SiteId, Spawn, Vec3, World } from './map';
import { buildNav, nearestNode, nodeIndex, type Nav } from './nav';
import { createPlayer, damagePlayer, eyeHeight, regenPlayer, skillKill, startDash, stepPlayer, type DeathCause, type PlayerState } from './player';
import {
  meleeTrace, resolveFire, stepThrown, type GameEvent, type Pellet, type PracticeInput, type PracticeState,
} from './practice';
import { bodyAt, recordFrame, rewindTime, type LagFrame } from './lag';
import type { Body } from './dummies';
import { dirFromAngles } from './ray';
import { createRng, type Rng } from './rng';
import { matchWinner, otherSide, sideFor, type Score, type Team } from './score';
import { explosionDamage, flashDuration, grenadeDamage, launch } from './throwables';
import { createLoadout, dropUlt, moveSpeedOf, stepWeapons, takeWeapon, type Loadout, type WeaponAction, type WeaponState } from './weapons';
import { botBuy, buy, createWallet, earn, lossReward, sell, teamPlan, type Wallet } from './economy';
import { addDrop, aheadPos, floorBelow, stepDrops, type Drop, type DropEvent } from './drops';
import { addFighter, clearLives, emptyBook, noteDamage, noteDeath, noteDefuse, notePlant, type StatsBook } from './stats';

export type MatchMode = 'bomb' | 'tdm';
export type Phase = 'buy' | 'live' | 'planted' | 'end' | 'over';
export type RoundReason = 'elimination' | 'time' | 'bomb' | 'defuse';
export type BombStatus = 'carried' | 'dropped' | 'planted' | 'none' | 'exploded' | 'defused';

export interface BombState {
  status: BombStatus;
  pos: Vec3;
  site: BombSite['id'] | null;
  /** 폭발까지 남은 시간(초) */
  timer: number;
  plantProgress: number;
  defuseProgress: number;
  /** 들고 있는 사람·봇 id(carried일 때) */
  carrier: number | null;
  /** 해체 중인 사람·봇 id */
  defuser: number | null;
  /** 직접 버린 사람은 잠깐 다시 줍지 않는다(§E-2-1) */
  lockId: number | null;
  lockLeft: number;
}

export interface KillEntry {
  /** 킬피드 표시용(스스로·환경이면 victim과 같다) */
  killer: string;
  victim: string;
  /** 죽인 쪽 팀(낙하·자폭·폭탄은 null) */
  killerTeam: Team | null;
  victimTeam: Team;
  weapon: WeaponId | DeathCause;
  head: boolean;
  /** 관통 킬(벽 또는 다른 사람을 뚫고) */
  pen?: boolean;
  /** 요원(킬로그 초상화, §P P-6). 스스로·환경이면 killerAgent가 없다 */
  killerAgent?: AgentId;
  victimAgent?: AgentId;
  /** 불사 상태의 AGENT H를 쓰러뜨렸다: 킬이 아니다(배너·소리·점수 없음) */
  undying?: true;
}

export interface MatchOptions {
  /** 한 팀 인원(1~5). 우리 팀 빈자리는 봇이 채운다 */
  teamSize: number;
  difficulty: BotDifficulty;
  /** false면 봇이 가만히 서 있다(규칙 테스트용) */
  ai: boolean;
  /**
   * 온라인(서버): 로컬 사람(id 0)이 없고, roster의 사람들이 id 1부터 차례로 선다.
   * 입력은 stepMatch의 remote에서 받는다. 봇은 없다(§J-3)
   */
  online?: boolean;
  roster?: readonly { team: Team; name: string }[];
  /** 캐릭터(§P): 번호(id) → 캐릭터. 없으면 대원 */
  agents?: Readonly<Record<number, AgentId>>;
}

export interface MatchState extends PracticeState {
  mode: MatchMode;
  opts: MatchOptions;
  /** 랙 보상용 몸 기록(온라인 서버에서만, §J-4) */
  lagHistory?: LagFrame[];
  startSide: Side;
  /** 이번 라운드 우리 진영 */
  side: Side;
  phase: Phase;
  /** 지금 단계의 남은 시간(초) */
  phaseLeft: number;
  /** 본 라운드가 시작된 뒤 흐른 시간 */
  liveTime: number;
  round: number;
  /** 폭파: 라운드 승수 / 데스매치: 킬 수 */
  score: Score;
  roundResult: { winner: Team; reason: RoundReason } | null;
  winner: Team | 'draw' | null;
  bomb: BombState;
  /** 내 돈과 이번 구매 단계에 산 것(§E-2) */
  wallet: Wallet;
  /** 팀별 연패 수(진 팀 보상) */
  lossStreak: Record<Team, number>;
  /** 바닥에 떨어진 무기(§E-2-1) */
  drops: Drop[];
  /** 화염병 불길(§P P-10) */
  fires: Fire[];
  /** 궁극기(§P-1): 시체 표식, 파동, 결투, 둔화 장판, 업로드 */
  corpses: Corpse[];
  waves: Wave[];
  duels: Duel[];
  fields: Field[];
  scans: Scan[];
  /** 데스매치 힐팩(킬하면 죽은 자리에 떨어진다) */
  heals: HealPack[];
  /** 데스매치 부활까지 남은 시간(살아 있으면 0) */
  respawnLeft: number;
  /** 지난 틱에 플레이어가 살아 있었는가(죽음 감지용) */
  seenAlive: boolean;
  /** 나를 죽인 것(살아 있으면 null) */
  playerKilledBy: Fighter['killedBy'];
  bots: Bot[];
  /** 이번 라운드 공격팀이 노리는 지점 */
  targetSite: BombSite['id'];
  /** 점수판 기록(§J-5) */
  stats: StatsBook;
}

/** 데스매치 힐팩: 밟으면 체력이 가득 찬다. left초 뒤 사라진다 */
export interface HealPack {
  id: number;
  pos: Vec3;
  left: number;
}

export interface MatchInput extends PracticeInput {
  /** 설치·해체 버튼을 누르고 있는가 */
  bombHeld: boolean;
  /** 구매 창에서 사기·되팔기(한 번, 구매 단계만) */
  buy: ShopItem | null;
  sell: ShopItem | null;
  /** 손에 든 총 버리기 / 폭탄 버리기 / 칸이 찬 채로 줍기(한 번) */
  drop: boolean;
  dropBomb: boolean;
  pickup: boolean;
  /** 온라인: 쏜 사람이 화면에 그리던 서버 시각(랙 보상, §J-4). 없으면 되돌리지 않는다 */
  viewTime?: number;
}

/** 입력 중 한 번짜리(구매·버리기·줍기)를 뺀 기본값 */
export const NO_ITEM_INPUT = { buy: null, sell: null, drop: false, dropBomb: false, pickup: false } as const;

export type MatchEvent =
  | GameEvent
  | { type: 'roundStart'; round: number; side: Side }
  | { type: 'live' }
  | { type: 'roundEnd'; winner: Team; reason: RoundReason }
  | { type: 'matchEnd'; winner: Team | 'draw' }
  | { type: 'kill'; entry: KillEntry; victimId: number; pos: Vec3 }
  | { type: 'planted'; site: BombSite['id']; pos: Vec3; by: number }
  | { type: 'defused'; by: number }
  | { type: 'bombExplode'; pos: Vec3 }
  | { type: 'bombDrop'; pos: Vec3 }
  | { type: 'bombPickup'; id: number }
  | { type: 'respawn' }
  /** id가 힐팩을 먹었다 */
  | { type: 'heal'; id: number; pack: number }
  /** id가 대쉬했다(§P) */
  | { type: 'dash'; id: number; pos: Vec3 }
  /** id가 앵커를 설치·회수했거나 앵커로 이동했다(§P P-8). from은 그때 서 있던 자리 */
  | { type: 'anchor'; id: number; act: AnchorAct; pos: Vec3; from: Vec3 }
  /** by가 id의 앵커를 맞혔다 */
  | { type: 'anchorHit'; id: number; by: number; pos: Vec3; broken: boolean }
  /** id의 보호막: 켬 / 공격 한 번을 막고 사라짐(§P P-9) */
  | { type: 'shield'; id: number; act: 'on' | 'block'; pos: Vec3 }
  /** 화염병이 깨져 불이 붙었다(§P P-10) */
  | { type: 'ignite'; id: number; pos: Vec3 }
  /** id의 트랩(§P P-11): 침 / victim이 걸림 / 부서짐(by가 부숨) / victim이 뇌진탕 */
  | { type: 'trap'; act: 'place' | 'catch' | 'break' | 'concuss'; id: number; pos: Vec3; victim?: number; by?: number }
  /** id가 궁극기를 썼다(표식·꺼내기·준비·파동·업로드) */
  | { type: 'ult'; id: number; act: 'mark' | 'equip' | 'ready' | 'wave' | 'scan'; pos: Vec3 }
  /** 불사의 AGENT H: 쓰러짐(entry는 킬로그 줄) / 시간이 다 됨. pos에서 사라져 mark에서 되살아난다 */
  | { type: 'undying'; id: number; act: 'down' | 'back'; pos: Vec3; mark: Vec3; entry?: KillEntry }
  /** 결투 시작 / 끝(winner가 null이면 둘 다 죽었거나 떠났다) */
  | { type: 'duel'; act: 'start' | 'end'; a: number; b: number; winner: number | null }
  /** 물감포가 터졌다 */
  | { type: 'blast'; pos: Vec3; normal: Vec3 }
  /** LEE의 장판이 생겼다 */
  | { type: 'field'; pos: Vec3 }
  /** 업로드: team에게 상대 위치를 알린다(n번째) */
  | { type: 'reveal'; id: number; team: Team; n: 1 | 2; spots: { id: number; pos: Vec3; yaw: number }[] }
  /** 봇이 쐈다(화면: 총구 화염·예광·소리) */
  | { type: 'botShot'; id: number; weapon: WeaponId; origin: Vec3; pellets: Pellet[]; tracer: boolean }
  | { type: 'botRespawn'; id: number }
  /** 무기를 주웠다 */
  | DropEvent
  /** 무기를 버렸다 / 샀다 / 되팔았다 */
  | { type: 'weaponDrop'; id: number; weapon: WeaponState['id'] }
  | { type: 'buy'; id: number; item: ShopItem }
  | { type: 'sell'; id: number; item: ShopItem };

export const PLAYER_NAME = '나';
export const PLAYER_ID = 0;

export const DEFAULT_OPTIONS: MatchOptions = { teamSize: TEAM_SIZE, difficulty: 'normal', ai: true };

/** 구매 단계 장벽이 들어간 월드(진영별)와 길찾기 */
export interface MatchWorlds {
  world: World;
  buy: Readonly<Record<Side, World>>;
  nav: Nav;
  plantNode: Readonly<Partial<Record<SiteId, number>>>;
}

export function matchWorlds(map: MapData): MatchWorlds {
  const layout = layoutOf(map);
  const withBarrier = (extra: readonly MapBox[]): World => ({ boxes: [...map.boxes, ...extra], ladders: map.ladders });
  const world: World = { boxes: map.boxes, ladders: map.ladders };
  const nav = buildNav(layout.nav);
  const plantNode: Partial<Record<SiteId, number>> = {};
  for (const s of layout.sites) plantNode[s.id] = nearestNode(nav, world, ...s.plant);
  return {
    world,
    buy: { attack: withBarrier(layout.barriers.attack), defend: withBarrier(layout.barriers.defend) },
    nav,
    plantNode,
  };
}

function layoutOf(map: MapData): MatchLayout {
  if (!map.match) throw new Error(`${map.id}: 경기 배치가 없다`);
  return map.match;
}

function emptyBomb(): BombState {
  return {
    status: 'none', pos: [0, 0, 0], site: null, timer: 0, plantProgress: 0, defuseProgress: 0, carrier: null, defuser: null,
    lockId: null, lockLeft: 0,
  };
}

/** 투척물 없음 */
const NO_THROWABLES = { grenade: 0, smoke: 0, flash: 0 } as const;

/** 기본 무기(스파크 + 칼). 투척물은 0개: 폭파는 사야 하고(§E-2 E2-7), 데스매치는 못 쓴다(v0.10.2) */
function defaultLoadout(_mode: MatchMode = 'tdm'): Loadout {
  const l = createLoadout(null, 'spark', false);
  l.throwables = { ...NO_THROWABLES };
  return l;
}

/** 라운드 사이·부활: 탄을 가득 채운다. 데스매치는 투척물을 없앤다(v0.10.2, 폭파는 산 것을 가진다) */
function refill(l: Loadout, mode: MatchMode = 'tdm'): void {
  for (const w of [l.primary, l.secondary, l.melee]) {
    if (!w) continue;
    const def = WEAPONS[w.id];
    w.mag = def.magSize;
    w.reserve = def.reserve;
    w.reloading = false;
    w.reloadLeft = 0;
    w.cooldown = 0;
    w.shotIndex = 0;
    w.spreadGrowth = 0;
    w.kickPitch = 0;
    w.kickYaw = 0;
  }
  if (mode === 'tdm') l.throwables = { ...NO_THROWABLES };
  // 물감포는 시간으로만 가지는 것이라 라운드를 넘기지 않는다
  if (l.ult && l.ultLeft >= 0) dropUlt(l);
  l.throwArmed = false;
  l.throwReady = false;
  l.throwCooldown = 0;
  l.scopeLevel = 0;
  l.equipLeft = 0;
}

function pickWeapon(rng: Rng): WeaponId {
  const total = BOT_WEAPONS.reduce((a, w) => a + w.weight, 0);
  let r = rng.next() * total;
  for (const w of BOT_WEAPONS) {
    r -= w.weight;
    if (r < 0) return w.id;
  }
  return BOT_WEAPONS[0]!.id;
}

/** 팀이 이번 라운드에 맡은 진영 */
export function sideOfTeam(st: MatchState, team: Team): Side {
  return team === 'us' ? st.side : otherSide(st.side);
}

function attackTeam(st: MatchState): Team {
  return st.side === 'attack' ? 'us' : 'them';
}

function otherTeam(t: Team): Team {
  return t === 'us' ? 'them' : 'us';
}

/** 사람(나)을 봇과 같은 모양으로 본다. 상태는 st.player·st.loadout을 그대로 가리킨다 */
function agentOf(st: MatchState, id: number): AgentId {
  return st.opts.agents?.[id] ?? 'soldier';
}

function humanFighter(st: MatchState): Fighter {
  return { id: PLAYER_ID, name: PLAYER_NAME, team: 'us', p: st.player, loadout: st.loadout, killedBy: st.playerKilledBy, wallet: st.wallet, agent: agentOf(st, PLAYER_ID) };
}

/** 이 기기에서 조종하는 사람(id 0)이 있는가(온라인 서버에는 없다) */
function hasLocal(st: MatchState): boolean {
  return !st.opts.online;
}

/** 이 기기의 나(구매 창·줍기 버튼용) */
export function meFighter(st: MatchState): Fighter {
  return humanFighter(st);
}

export function fighters(st: MatchState): Fighter[] {
  return hasLocal(st) ? [humanFighter(st), ...st.bots] : [...st.bots];
}

/**
 * 온라인: 경기 중 나간 사람을 없앤다(J7·§J-1). 살아 있으면 그 자리에서 쓰러지고(킬피드 "탈주"),
 * 다시 나오지 않으며 팀 인원에서 빠진다.
 */
export function removeFighter(st: MatchState, id: number): void {
  const b = st.bots.find((x) => x.id === id);
  if (!b || b.gone) return;
  b.gone = true;
  b.respawnLeft = 0;
  // 점수판: 나간 표시(경기가 바로 끝나 죽음 처리가 돌지 않을 수 있어 여기서, §J-5 J5-5)
  noteDeath(st.stats, id, null, false, true);
  if (b.p.alive) {
    b.p.alive = false;
    b.p.health = 0;
    b.p.vx = b.p.vy = b.p.vz = 0;
    b.killedBy = { by: null, weapon: 'left', head: false };
  }
}

export function fighterName(st: MatchState, id: number): string {
  if (id === PLAYER_ID) return PLAYER_NAME;
  return st.bots.find((b) => b.id === id)?.name ?? '?';
}

/** 데스매치에서 태어날 때: 방어구 50. 부활이면 3초 무적(v0.10.7: 공격해도 안 풀림)(경기 시작은 스폰끼리 멀어서 무적 없음) */
function tdmSpawn(p: PlayerState, respawn: boolean): void {
  p.armor = TDM.armor;
  if (respawn) p.invulnerable = TDM.invulnerable;
}

/** 데스매치 스폰: 맵이 정한 방향 대신 상대 기지(상대 스폰 한가운데)를 바라본다(1.0.0) */
function faceEnemyBase(layout: MatchLayout, side: Side, sp: Spawn): Spawn {
  const foe = layout.spawns[otherSide(side)];
  if (foe.length === 0) return sp;
  const x = foe.reduce((a, s) => a + s.pos[0], 0) / foe.length;
  const z = foe.reduce((a, s) => a + s.pos[2], 0) / foe.length;
  return { pos: sp.pos, yaw: Math.atan2(-(x - sp.pos[0]), -(z - sp.pos[2])) };
}

/**
 * (x, z)에서 방금 태어난 사람이 바라볼 방향(가까운 스폰 기준). 스폰 근처가 아니면 null.
 * 온라인에서는 서버 상태의 yaw가 이미 예전 시점 입력으로 덮여 있어서 화면이 직접 구한다.
 */
export function spawnYawAt(map: MapData, mode: MatchMode, x: number, z: number): number | null {
  const layout = layoutOf(map);
  let best: { yaw: number; d: number } | null = null;
  for (const side of ['attack', 'defend'] as const) {
    for (const sp of layout.spawns[side]) {
      const d = Math.hypot(sp.pos[0] - x, sp.pos[2] - z);
      if (d < 3 && (!best || d < best.d)) best = { yaw: (mode === 'tdm' ? faceEnemyBase(layout, side, sp) : sp).yaw, d };
    }
  }
  return best?.yaw ?? null;
}

function placeBot(st: MatchState, bot: Bot, spawn: Spawn, keepWeapon: boolean): void {
  // 폭파: 살아남았으면 무기·방어구 유지, 아니면 기본(D2-11, §E-2). 데스매치 부활은 무기를 그대로 가진다
  const keep = keepWeapon && (st.mode === 'tdm' || bot.p.alive);
  const armor = keep && st.mode === 'bomb' ? bot.p.armor : 0;
  bot.p = createPlayer(spawn);
  bot.p.armor = armor;
  bot.killedBy = null;
  bot.flashLeft = 0;
  bot.respawnLeft = 0;
  bot.seenAlive = true;
  if (bot.gone) {
    // 나간 사람은 다시 나오지 않는다
    bot.p.alive = false;
    bot.p.health = 0;
    bot.seenAlive = false;
    return;
  }
  if (!keep) {
    bot.loadout = defaultLoadout(st.mode);
    // 데스매치 봇은 주무기를 고른다(폭파 봇은 돈으로 산다, §E-2 E2-13)
    if (st.mode === 'tdm' && !bot.remote) bot.loadout = createLoadout(pickWeapon(st.rng), 'spark', false);
  }
  refill(bot.loadout, st.mode);
  resetBrain(bot.brain, spawn.yaw);
  if (st.mode === 'tdm') tdmSpawn(bot.p, keepWeapon);
}

function createBots(st: MatchState): void {
  const n = Math.max(1, Math.min(TEAM_SIZE, Math.round(st.opts.teamSize)));
  let id = 1;
  const make = (team: Team, name: string): Bot => ({
    agent: agentOf(st, id), id: id++, name, team,
    p: createPlayer({ pos: [0, 0, 0], yaw: 0 }),
    loadout: defaultLoadout(st.mode),
    killedBy: null,
    wallet: createWallet(),
    brain: createBrain(st.opts.difficulty, 0),
    flashLeft: 0, respawnLeft: 0, seenAlive: true,
  });
  st.bots = [];
  if (st.opts.online) {
    for (const r of st.opts.roster ?? []) st.bots.push({ ...make(r.team, r.name), remote: true });
    return;
  }
  for (let i = 0; i < n - 1; i++) st.bots.push(make('us', BOT_NAMES.us[i] ?? `아군 ${i + 1}`));
  for (let i = 0; i < n; i++) st.bots.push(make('them', BOT_NAMES.them[i] ?? `적 ${i + 1}`));
}

export function createMatch(map: MapData, mode: MatchMode, startSide: Side, seed = 1, opts: Partial<MatchOptions> = {}): MatchState {
  const layout = layoutOf(map);
  const spawn = layout.spawns[startSide][0];
  if (!spawn) throw new Error('스폰이 없다');
  const st: MatchState = {
    time: 0,
    player: createPlayer(mode === 'tdm' ? faceEnemyBase(layout, startSide, spawn) : spawn),
    loadout: defaultLoadout(mode),
    dummies: [],
    projectiles: [],
    smokes: [],
    nextId: 1,
    rng: createRng(seed),
    flashLeft: 0,
    flashTotal: 0,
    mode,
    opts: { ...DEFAULT_OPTIONS, ...opts },
    startSide,
    side: startSide,
    phase: 'buy',
    phaseLeft: 0,
    liveTime: 0,
    round: 0,
    score: { us: 0, them: 0 },
    roundResult: null,
    winner: null,
    bomb: emptyBomb(),
    wallet: createWallet(),
    lossStreak: { us: 0, them: 0 },
    drops: [],
    heals: [],
    fires: [],
    corpses: [],
    waves: [],
    duels: [],
    fields: [],
    scans: [],
    respawnLeft: 0,
    seenAlive: true,
    playerKilledBy: null,
    bots: [],
    targetSite: 'A',
    stats: emptyBook(),
  };
  createBots(st);
  for (const f of fighters(st)) addFighter(st.stats, f.id, f.name, f.team);
  if (!hasLocal(st)) hideLocal(st);
  if (mode === 'bomb') {
    startRound(map, st, 1);
  } else {
    // 데스매치: 구매 단계 없이 바로 시작, 죽으면 3초 뒤 자기 팀 스폰에서 다시 살아난다
    st.round = 1;
    st.phase = 'live';
    st.phaseLeft = TDM.timeLimit;
    placeTeams(layout, st, false);
    if (hasLocal(st)) tdmSpawn(st.player, false);
  }
  return st;
}

/** 온라인 서버: 로컬 사람 자리는 비워 둔다(죽은 상태, 어디에도 세지 않는다) */
function hideLocal(st: MatchState): void {
  st.player.alive = false;
  st.player.health = 0;
  st.seenAlive = false;
}

/** 스폰 줄에 나와 봇을 세운다(나는 우리 줄 첫 자리) */
function placeTeams(layout: MatchLayout, st: MatchState, keep: boolean): void {
  const ours = layout.spawns[st.side];
  const theirs = layout.spawns[otherSide(st.side)];
  let ui = hasLocal(st) ? 1 : 0;
  let ti = 0;
  for (const b of st.bots) {
    const list = b.team === 'us' ? ours : theirs;
    const sp = list[(b.team === 'us' ? ui++ : ti++) % list.length]!;
    placeBot(st, b, st.mode === 'tdm' ? faceEnemyBase(layout, b.team === 'us' ? st.side : otherSide(st.side), sp) : sp, keep);
  }
}

/** round번째 라운드를 시작한다(폭파 모드) */
export function startRound(map: MapData, st: MatchState, round: number): MatchEvent[] {
  const layout = layoutOf(map);
  // 결투 중에 라운드가 끝났으면 원래 체력과 방어구로
  for (const f of fighters(st)) leaveDuel(f.p, true);
  // 전반이 끝나 진영을 바꿀 때와 연장 시작: 돈·무기·방어구를 처음부터(§E-2 E2-4)
  const reset = round === BOMB_MODE.halfRounds + 1 || round === BOMB_MODE.regulationRounds + 1;
  const keep = round > 1 && !reset && st.player.alive;
  st.round = round;
  st.side = sideFor(round, st.startSide);
  const all = fighters(st);
  for (const f of all) f.wallet.buys = [];
  if (reset) {
    for (const f of all) f.wallet.money = ECONOMY.startMoney;
    st.lossStreak = { us: 0, them: 0 };
  }
  if (round > BOMB_MODE.regulationRounds) for (const f of all) f.wallet.money = ECONOMY.overtimeMoney;
  if (!keep) st.loadout = defaultLoadout(st.mode);
  refill(st.loadout, st.mode);
  const spawn = layout.spawns[st.side][0];
  if (!spawn) throw new Error('스폰이 없다');
  const armor = keep ? st.player.armor : 0;
  st.player = createPlayer(spawn);
  st.player.armor = armor;
  st.seenAlive = true;
  st.playerKilledBy = null;
  st.respawnLeft = 0;
  if (!hasLocal(st)) hideLocal(st);
  if (reset) for (const b of st.bots) b.p.alive = false;
  placeTeams(layout, st, round > 1);
  st.drops = [];
  st.dummies = [];
  st.projectiles = [];
  st.smokes = [];
  st.fires = [];
  st.corpses = [];
  st.waves = [];
  st.duels = [];
  st.fields = [];
  st.scans = [];
  st.flashLeft = 0;
  st.flashTotal = 0;
  st.bomb = emptyBomb();
  clearLives(st.stats);

  // 공격팀 계획: 노릴 지점, 봇마다 거쳐 갈 길. 수비 봇은 지킬 자리를 나눠 맡는다
  // 지점 2개면 예전과 같은 난수 하나로 고른다(재현성)
  st.targetSite = layout.sites[Math.min(layout.sites.length - 1, Math.floor(st.rng.next() * layout.sites.length))]!.id;
  const atk = attackTeam(st);
  const atkBots = st.bots.filter((b) => b.team === atk && !b.gone);
  const defBots = st.bots.filter((b) => b.team !== atk && !b.gone);
  const nav = buildNav(layout.nav);
  const lane = layout.lanes[st.targetSite] ?? layout.mid;
  atkBots.forEach((b, i) => {
    b.brain.viaNode = nodeIndex(nav, i % 2 === 0 ? lane : layout.mid);
    b.brain.holdNode = null;
  });
  // 지점 2개: A, B, 중앙, A, B / 3개: A, B, C, 중앙, A …
  const ids = layout.sites.map((x) => x.id);
  const areas: (SiteId | 'mid')[] = [...ids, 'mid', ...ids];
  const used: Record<string, number> = {};
  defBots.forEach((b, i) => {
    const area = areas[i % areas.length]!;
    const holds: number[] = [];
    nav.nodes.forEach((nd, k) => {
      if (nd.hold?.area === area) holds.push(k);
    });
    b.brain.holdNode = holds.length > 0 ? holds[(used[area] ?? 0) % holds.length]! : null;
    used[area] = (used[area] ?? 0) + 1;
    b.brain.viaNode = null;
  });
  if (atk === 'us' && hasLocal(st)) {
    st.bomb.status = 'carried';
    st.bomb.carrier = PLAYER_ID;
  } else if (atkBots.length > 0) {
    st.bomb.status = 'carried';
    st.bomb.carrier = atkBots[st.rng.int(atkBots.length)]!.id;
  }
  st.phase = 'buy';
  st.phaseLeft = BOMB_MODE.buyTime;
  st.liveTime = 0;
  st.roundResult = null;
  botsBuy(st, round === 1 || reset);
  return [{ type: 'roundStart', round, side: st.side }];
}

/** 봇 구매(E2-13): 팀 평균 돈으로 팀 전체가 같은 방식으로 산다. 바꿔 산 무기는 발밑에 */
function botsBuy(st: MatchState, firstOfHalf: boolean): void {
  for (const team of ['us', 'them'] as const) {
    const members = fighters(st).filter((f) => f.team === team && !(f as Bot).gone);
    const shoppers = members.filter((f) => 'brain' in f && !(f as Bot).remote && f.p.alive);
    if (shoppers.length === 0) continue;
    const avg = members.reduce((a, f) => a + f.wallet.money, 0) / members.length;
    const plan = teamPlan(avg, st.round, firstOfHalf);
    for (const f of shoppers) {
      for (const w of botBuy(f, plan, st.rng)) addDrop(st, w, [f.p.x, f.p.y, f.p.z], f.id);
    }
  }
}

function inZone(site: BombSite, x: number, y: number, z: number): boolean {
  const { min, max } = site.zone;
  return x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2];
}

/** f가 지금 설치할 수 있는 지점(폭탄을 들고 지점 안, 땅 위) */
function siteFor(map: MapData, st: MatchState, f: Fighter): BombSite | null {
  const p = f.p;
  if (st.mode !== 'bomb' || st.phase !== 'live' || st.bomb.status !== 'carried' || st.bomb.carrier !== f.id || !p.alive || !p.grounded) return null;
  return layoutOf(map).sites.find((s) => inZone(s, p.x, p.y, p.z)) ?? null;
}

/** f가 지금 해체할 수 있는가(수비, 설치된 폭탄 가까이, 땅 위) */
function defusableBy(st: MatchState, f: Fighter): boolean {
  const p = f.p;
  if (st.mode !== 'bomb' || st.phase !== 'planted' || sideOfTeam(st, f.team) !== 'defend' || !p.alive || !p.grounded) return false;
  const [bx, by, bz] = st.bomb.pos;
  return Math.hypot(p.x - bx, p.z - bz) <= BOMB_MODE.defuseRange && Math.abs(p.y - by) < 1.5;
}

/** 내가 지금 설치할 수 있는 지점 */
export function plantableSite(map: MapData, st: MatchState): BombSite | null {
  return siteFor(map, st, humanFighter(st));
}

/** 내가 지금 해체할 수 있는가(다른 사람이 해체 중이면 안 된다) */
export function canDefuse(st: MatchState): boolean {
  return defusableBy(st, humanFighter(st)) && (st.bomb.defuser === null || st.bomb.defuser === PLAYER_ID);
}

/** 무기 선택 창(무료)을 쓸 수 있는가: 데스매치만. 폭파 모드는 구매(§E-2) */
export function canChooseWeapon(st: MatchState): boolean {
  return st.mode === 'tdm';
}

/** 구매 창을 쓸 수 있는가(폭파 모드 구매 단계, 살아 있을 때) */
export function canShop(st: MatchState): boolean {
  return st.mode === 'bomb' && st.phase === 'buy' && st.player.alive;
}

/** 팀의 살아 있는 인원(나 포함) */
export function aliveCount(st: MatchState, team: Team): number {
  let n = team === 'us' && hasLocal(st) && st.player.alive ? 1 : 0;
  for (const b of st.bots) if (b.team === team && b.p.alive) n++;
  return n;
}

/** 팀 인원(나 포함, 나간 사람 제외) */
export function teamCount(st: MatchState, team: Team): number {
  return (team === 'us' && hasLocal(st) ? 1 : 0) + st.bots.filter((b) => b.team === team && !b.gone).length;
}

export function aliveEnemies(st: MatchState): number {
  return aliveCount(st, 'them');
}

function endRound(st: MatchState, winner: Team, reason: RoundReason, out: MatchEvent[]): void {
  st.score[winner] += 1;
  // 라운드 보상(E2-2): 이긴 팀 3000, 진 팀 1900 + 연패마다 500
  const loser = otherTeam(winner);
  const lose = lossReward(st.lossStreak[loser]);
  for (const f of fighters(st)) {
    if ((f as Bot).gone) continue;
    earn(f.wallet, f.team === winner ? ECONOMY.winReward : lose);
  }
  st.lossStreak[loser] += 1;
  st.lossStreak[winner] = 0;
  st.roundResult = { winner, reason };
  st.phase = 'end';
  st.phaseLeft = BOMB_MODE.endTime;
  st.bomb.plantProgress = 0;
  st.bomb.defuseProgress = 0;
  st.bomb.defuser = null;
  out.push({ type: 'roundEnd', winner, reason });
  const w = matchWinner(st.score, st.round);
  if (w) st.winner = w;
}

function finishMatch(st: MatchState, winner: Team | 'draw', out: MatchEvent[]): void {
  st.winner = winner;
  st.phase = 'over';
  st.phaseLeft = 0;
  out.push({ type: 'matchEnd', winner });
}

/**
 * 피해를 준다. 죽으면 원인을 남긴다(킬피드는 죽음 감지에서). 나라면 화면용 이벤트를 낸다.
 * 봇은 맞으면 쏜 쪽을 들은 것으로 친다.
 */
function hurt(
  victim: Fighter, damage: number, cause: 'grenade' | 'shot' | 'fire', attacker: Fighter | null, weapon: WeaponId | DeathCause, head: boolean,
  out: MatchEvent[],
  book?: StatsBook,
  pen = false,
  /** 데스매치: 준 피해로 궁극기를 채운다 */
  charge = false,
): void {
  const p = victim.p;
  if (!p.alive || damage <= 0 || p.invulnerable > 0) return;
  // 보호막: 이 공격 하나(산탄이면 한 발 전체)를 통째로 막고 사라진다
  if (p.shieldLeft > 0) {
    p.shieldLeft = 0;
    out.push({ type: 'shield', id: victim.id, act: 'block', pos: [p.x, p.y, p.z] });
    return;
  }
  const before = p.health + p.armor;
  const evs = damagePlayer(p, damage, cause);
  if (attacker && attacker.team !== victim.team) {
    const dealt = before - p.health - p.armor;
    if (book) noteDamage(book, attacker.id, victim.id, dealt, weapon);
    if (charge && !isUltWeapon(weapon)) chargeUlt(attacker.wallet, attacker.agent, (dealt / ULT.tdmDamage) * 100);
  }
  if (victim.id === PLAYER_ID || (victim as Bot).remote) {
    out.push(attacker
      ? { type: 'playerHurt', damage, cause, from: [attacker.p.x, attacker.p.y, attacker.p.z], id: victim.id, ...(head ? { head } : {}) }
      : { type: 'playerHurt', damage, cause, id: victim.id });
    // 불사 상태면 죽은 것이 아니다
    if (victim.id === PLAYER_ID && !p.undying) out.push(...evs);
  }
  if (!p.alive) victim.killedBy = { by: attacker ? attacker.id : null, weapon, head, ...(pen ? { pen } : {}) };
  if (attacker && 'brain' in victim) hearSound((victim as Bot).brain, [attacker.p.x, attacker.p.y, attacker.p.z]);
}

function explodeBomb(world: World, st: MatchState, all: Fighter[], out: MatchEvent[]): void {
  const [bx, by, bz] = st.bomb.pos;
  st.bomb.status = 'exploded';
  out.push({ type: 'bombExplode', pos: st.bomb.pos });
  const cy = by + 0.3;
  for (const f of all) {
    const p = f.p;
    if (!p.alive) continue;
    const dmg = explosionDamage(world.boxes, bx, cy, bz, p.x, p.y + HITBOX.body.min[1], p.z, BOMB_MODE.bombDamage, BOMB_MODE.bombRadius);
    if (dmg <= 0) continue;
    const evs = damagePlayer(p, dmg, 'bomb');
    if (f.id === PLAYER_ID) out.push({ type: 'playerHurt', damage: dmg, cause: 'bomb', id: f.id }, ...(p.undying ? [] : evs));
    else if ((f as Bot).remote) out.push({ type: 'playerHurt', damage: dmg, cause: 'bomb', id: f.id });
    if (!p.alive) f.killedBy = { by: null, weapon: 'bomb', head: false };
    if (!p.alive && p.undying) comeBack(st, f, out, { ...killLine(f, null, f.killedBy!), undying: true });
  }
}

/** 폭파: 궁극기 점수 1점(킬·죽음·설치·해체) */
function pointUlt(st: MatchState, f: Fighter | null | undefined): void {
  if (f && st.mode === 'bomb') chargeUlt(f.wallet, f.agent, 100 / ULT.points);
}

/** 이 공격으로 정말 쓰러졌는가(불사 상태는 킬이 아니다) */
function slain(f: Fighter): boolean {
  return !f.p.alive && !f.p.undying;
}

/** 불사 상태에서 쓰러졌거나 시간이 다 되었다: 사라졌다가 표식에서 되살아난다 */
function comeBack(st: MatchState, f: Fighter, out: MatchEvent[], entry?: KillEntry): void {
  const p = f.p;
  if (!p.undying) return;
  const pos: Vec3 = [p.x, p.y, p.z];
  const mark: Vec3 = [p.undying.x, p.undying.y, p.undying.z];
  rebirth(p, PLAYER_STATS.maxHealth);
  f.killedBy = null;
  f.loadout.throwArmed = false;
  f.loadout.scopeLevel = 0;
  delete st.stats.life[f.id];
  out.push({ type: 'undying', id: f.id, act: entry ? 'down' : 'back', pos, mark, ...(entry ? { entry } : {}) });
}

function plantBomb(st: MatchState, site: BombSite, pos: Vec3, by: number, out: MatchEvent[]): void {
  st.bomb.status = 'planted';
  st.bomb.pos = pos;
  st.bomb.site = site.id;
  st.bomb.timer = BOMB_MODE.bombTimer;
  st.bomb.plantProgress = 0;
  st.bomb.carrier = null;
  st.phase = 'planted';
  st.phaseLeft = BOMB_MODE.bombTimer;
  notePlant(st.stats, by);
  pointUlt(st, fighters(st).find((f) => f.id === by));
  out.push({ type: 'planted', site: site.id, pos, by });
  // 설치 보상(E2-3): 공격팀 전원
  const atk = attackTeam(st);
  for (const f of fighters(st)) if (f.team === atk && !(f as Bot).gone) earn(f.wallet, ECONOMY.plantReward);
}

/** 설치·해체 중에는 움직이거나 쏠 수 없다 */
function frozenInput(input: MatchInput): MatchInput {
  return {
    ...input, ...NO_ITEM_INPUT, moveX: 0, moveY: 0, jump: false, fire: false, throwHeld: false, switchWeapon: false,
    selectSlot: null, selectThrow: null, reload: false, scope: false,
  };
}

/**
 * 대쉬(§P): 버튼을 눌렀으면 시작하고, 대쉬 중이면 시점 말고 모든 입력을 막는다. 시작할 때 재장전·조준·투척 준비도 끊는다.
 * 서버와 화면 예측이 같이 쓴다. allowed: 폭파 구매 단계에는 못 쓴다
 */
export function dashInput<T extends MatchInput>(p: PlayerState, l: Loadout, dash: Dash | null, inp: T, allowed: boolean): { inp: T; started: boolean } {
  const started = dash !== null && allowed && !p.snare && inp.skill === true && startDash(p, inp, dash);
  if (started) {
    l.scopeLevel = 0;
    const w = l[l.current];
    if (w) {
      w.reloading = false;
      w.reloadLeft = 0;
    }
  }
  if (p.dashLeft <= 0) return { inp, started };
  l.throwArmed = false;
  return { inp: { ...inp, ...frozenInput(inp), bombHeld: false, crouch: p.crouched }, started };
}

function idleInput(p: PlayerState): MatchInput {
  return {
    moveX: 0, moveY: 0, yaw: p.yaw, pitch: p.pitch, jump: false, crouch: p.crouched,
    fire: false, reload: false, switchWeapon: false, selectSlot: null, scope: false, throwHeld: false, selectThrow: null, bombHeld: false,
    ...NO_ITEM_INPUT,
  };
}

function botContext(map: MapData, worlds: MatchWorlds, st: MatchState, team: Team, all: Fighter[]): BotContext {
  return {
    world: worlds.world, nav: worlds.nav, layout: layoutOf(map), plantNode: worlds.plantNode,
    mode: st.mode, phase: st.phase, side: sideOfTeam(st, team), fighters: all, smokes: st.smokes,
    bomb: st.bomb, drops: st.drops, targetSite: st.targetSite, time: st.time, rng: st.rng,
  };
}

function eye(p: PlayerState): Vec3 {
  return [p.x, p.y + eyeHeight(p), p.z];
}

/**
 * 한 틱. input은 이 기기의 사람(id 0), remote는 온라인 사람들의 입력(id → 입력, 없으면 가만히).
 */
export function stepMatch(
  map: MapData, worlds: MatchWorlds, st: MatchState, input: MatchInput, dt: number, remote?: ReadonlyMap<number, MatchInput>,
): MatchEvent[] {
  const out: MatchEvent[] = [];
  if (st.phase === 'over') return out;
  const layout = layoutOf(map);
  st.time += dt;
  const local = hasLocal(st);
  // 온라인: 한 팀이 모두 나가면 남은 팀이 이긴다(§J-1)
  if (!local) {
    const us = teamCount(st, 'us');
    const them = teamCount(st, 'them');
    if (us === 0 || them === 0) {
      finishMatch(st, us === 0 && them === 0 ? 'draw' : us === 0 ? 'them' : 'us', out);
      return out;
    }
  }
  const me = humanFighter(st);
  const all: Fighter[] = local ? [me, ...st.bots] : [...st.bots];
  const byId = new Map<number, Fighter>(all.map((f) => [f.id, f]));

  // ── 1. 입력: 나는 터치, 봇은 두뇌. 구매 단계엔 사격·투척 불가, 설치·해체 중엔 멈춘다
  const ctxs: Partial<Record<Team, BotContext>> = {};
  const inputs = new Map<Fighter, MatchInput>();
  let planter: { f: Fighter; site: BombSite } | null = null;
  let defuser: Fighter | null = null;
  for (const f of all) {
    if (!f.p.alive) continue;
    f.p.armorMax = st.phase === 'buy' ? f.p.armor : Math.max(f.p.armorMax, f.p.duel ? 0 : f.p.armor);
    let inp: MatchInput;
    if (f.id === PLAYER_ID) inp = input;
    else if ((f as Bot).remote) inp = remote?.get(f.id) ?? idleInput(f.p);
    else if (st.opts.ai) {
      const ctx = (ctxs[f.team] ??= botContext(map, worlds, st, f.team, all));
      inp = f.p.duel ? duelBot(ctx, f as Bot, byId.get(f.p.duel.foe), dt) : leaveFire(worlds.world, st, f, byId, thinkBot(ctx, f as Bot, dt));
    } else inp = idleInput(f.p);
    inp = ultInput(f.p, inp);
    ultimate(worlds.world, st, f, inp, dt, out);
    const d = dashInput(f.p, f.loadout, AGENTS[f.agent].dash, inp, st.phase !== 'buy');
    inp = d.inp;
    if (d.started) out.push({ type: 'dash', id: f.id, pos: [f.p.x, f.p.y, f.p.z] });
    const an = useAnchor(st.phase === 'buy' ? worlds.buy[sideOfTeam(st, f.team)] : worlds.world, f.p, f.loadout, AGENTS[f.agent].anchor, inp, dt);
    if (an) out.push({ type: 'anchor', id: f.id, ...an });
    if (useShield(f.p, AGENTS[f.agent].shield, inp, st.phase !== 'buy')) out.push({ type: 'shield', id: f.id, act: 'on', pos: [f.p.x, f.p.y, f.p.z] });
    if (useMolotov(f.p, f.loadout, AGENTS[f.agent].molotov, inp, st.phase !== 'buy', dt)) {
      const pr = launchMolotov(st.nextId++, f.p, inp.yaw, inp.pitch);
      pr.owner = f.id;
      st.projectiles.push(pr);
      if (f.id === PLAYER_ID) out.push({ type: 'throw', id: pr.id, kind: pr.kind });
    }
    const tr = useTrap(worlds.world, st.phase === 'buy' ? worlds.buy[sideOfTeam(st, f.team)] : worlds.world, f.p, f.loadout, AGENTS[f.agent].trap, inp, dt);
    if (tr) out.push({ type: 'trap', act: 'place', id: f.id, pos: tr.a });
    const site = siteFor(map, st, f);
    const planting = site !== null && inp.bombHeld;
    const defusing = !planting && inp.bombHeld && defuser === null && defusableBy(st, f)
      && (st.bomb.defuser === null || st.bomb.defuser === f.id);
    if (st.phase === 'buy') {
      f.loadout.throwArmed = false;
      inp = { ...inp, fire: false, throwHeld: false };
    }
    if (planting || defusing) {
      f.loadout.throwArmed = false;
      inp = frozenInput(inp);
    }
    if (f.p.duel && !st.duels.some((x) => x.slot === f.p.duel!.slot && x.over === null)) inp = { ...inp, fire: false };
    if (planting && site) planter = { f, site };
    if (defusing) defuser = f;
    items(worlds.world, st, f, inp, out);
    inputs.set(f, inp);
  }

  // ── 2. 이동과 무기
  const acted: { f: Fighter; actions: WeaponAction[] }[] = [];
  for (const [f, inp] of inputs) {
    const w = worldOf(st.mode === 'bomb' && st.phase === 'buy' ? worlds.buy[sideOfTeam(st, f.team)] : worlds.world, f.p);
    const isFoe = (o: number): boolean => (byId.get(o)?.team ?? f.team) !== f.team;
    const slow = Math.min(fireSlow(worlds.world, st.fires, f.p, isFoe), fieldSlow(st.fields, f.p, isFoe));
    const snare = f.p.snare;
    const pe = stepPlayer(w, f.p, inp, dt, moveSpeedOf(f.loadout) * slow);
    for (const e of pe) {
      if (e.type === 'death') f.killedBy = { by: null, weapon: e.cause, head: false };
    }
    if (snare && !f.p.snare) out.push({ type: 'trap', act: 'concuss', id: snare.owner, victim: f.id, pos: [f.p.x, f.p.y, f.p.z] });
    // 결투장에서는 능력이 막힌다(자동 재생도)
    regenPlayer(f.p, f.p.duel ? null : AGENTS[f.agent].regen, dt);
    if (f.id === PLAYER_ID) out.push(...(f.p.undying ? pe.filter((e) => e.type !== 'death') : pe));
    if (stepUltClock(f.p, dt)) comeBack(st, f, out);
    if (f.p.alive) {
      const actions = stepWeapons(f.loadout, f.p, inp, dt);
      // 먼저 공격하면 태어난 무적이 풀린다
      acted.push({ f, actions });
    }
  }

  stepTraps(all, byId, dt, out);

  // 랙 보상 기록(온라인 서버): 이 틱 이동이 끝난 몸 = 이 시각 스냅샷에 보이는 몸
  if (remote) recordFrame((st.lagHistory ??= []), st.time, all);

  /** 상대 앵커와 트랩 장치에 피해(주인과 아군은 부수지 못한다) */
  const hitDevices = (by: Fighter, damageTo: (b: Aabb) => number): void => {
    for (const o of all) {
      if (o.team === by.team) continue;
      // 두 장치 중 하나만 맞아도 부서진다. 묶인 사람은 stepTraps가 풀어 준다
      o.p.traps = o.p.traps.filter((t) => {
        const hit = trapDevices(t).findIndex((b) => damageTo(b) > 0);
        if (hit >= 0) out.push({ type: 'trap', act: 'break', id: o.id, by: by.id, pos: hit === 0 ? t.a : t.b });
        return hit < 0;
      });
      const def = AGENTS[o.agent].anchor;
      const anchor = o.p.anchor;
      if (!def || !anchor) continue;
      const damage = damageTo(anchorBox(anchor));
      if (damage > 0) out.push({ type: 'anchorHit', id: o.id, by: by.id, pos: anchor.pos, broken: hurtAnchor(o.p, def, damage) });
    }
  };

  const tdm = st.mode === 'tdm';
  // ── 3. 사격·칼·투척 판정(같은 팀은 맞지 않는다)
  for (const { f, actions } of acted) {
    const [ex, ey, ez] = eye(f.p);
    /** 이 기기의 사람(화면용 이벤트) / 사람(맞힌 표시를 받는다) */
    const human = f.id === PLAYER_ID;
    const person = human || !!(f as Bot).remote;
    // 랙 보상(§J-4): 쏜 사람이 보던 시각의 몸으로 판정한다(그때 살아 있던 몸만)
    const when = st.lagHistory ? rewindTime(st.time, inputs.get(f)?.viewTime) : st.time;
    const targets = all.filter((o) => o.team !== f.team && o.p.alive && sameRealm(o.p, f.p)).flatMap((o) => {
      if (when >= st.time) return [{ o, b: o.p as Body }];
      const b = bodyAt(st.lagHistory!, o.id, when);
      return !b ? [{ o, b: o.p as Body }] : b.alive ? [{ o, b }] : [];
    });
    const here = worldOf(worlds.world, f.p);
    const foes = targets.map((x) => x.o);
    const bodies = targets.map((x) => x.b);
    for (const a of actions) {
      if (!f.p.alive) break;
      if (a.type === 'fire') {
        const { pellets, hits } = resolveFire(here, st.rng, bodies, ex, ey, ez, a);
        hitDevices(f, (b) => boxShotDamage(b, a.weapon, [ex, ey, ez], pellets));
        const tracer = a.shotNumber % SHOOTING.tracerEvery === 0;
        if (human) out.push({ type: 'shot', weapon: a.weapon, origin: [ex, ey, ez], pellets, tracer });
        else {
          out.push({ type: 'botShot', id: f.id, weapon: a.weapon, origin: botMuzzle(f.p), pellets, tracer });
          botFired((f as Bot).brain);
        }
        for (const h of hits) {
          const victim = foes[bodies.indexOf(h.body)]!;
          // 무적인 적에게는 피해 0(화면에 '무효!', v0.10.7)
          const immune = guarded(victim.p);
          hurt(victim, h.damage, 'shot', f, a.weapon, h.zone === 'head', out, st.stats, h.penetrated, tdm);
          if (person) out.push({ type: 'hit', targetId: victim.id, zone: h.zone, damage: immune ? 0 : h.damage, killed: slain(victim), penetrated: h.penetrated, point: h.point, source: a.weapon, by: f.id });
        }
        // 총소리: 상대 팀 봇이 듣는다
        for (const b of st.bots) {
          if (b.team !== f.team && b.p.alive && Math.hypot(b.p.x - f.p.x, b.p.z - f.p.z) < BOT.hearShot) hearSound(b.brain, [f.p.x, f.p.y, f.p.z]);
        }
      } else if (a.type === 'melee') {
        const def = WEAPONS[a.weapon];
        const m = meleeTrace(here, bodies, ex, ey, ez, a.yaw, a.pitch, def.range);
        if (human) out.push({ type: 'swing', weapon: a.weapon, hit: m !== null });
        if (!m) hitDevices(f, (b) => boxMeleeDamage(worlds.world, b, a.weapon, [ex, ey, ez], dirFromAngles(a.yaw, a.pitch)));
        if (m) {
          const victim = foes[bodies.indexOf(m.body)]!;
          const damage = damageAt(def, m.t, m.zone);
          const immune = guarded(victim.p);
          hurt(victim, damage, 'shot', f, a.weapon, m.zone === 'head', out, st.stats, false, tdm);
          if (person) out.push({ type: 'hit', targetId: victim.id, zone: m.zone, damage: immune ? 0 : damage, killed: slain(victim), penetrated: false, point: m.point, source: a.weapon, by: f.id });
        }
      } else if (a.type === 'launch') {
        st.projectiles.push(launchRocket(st.nextId++, f.id, f.p, a.yaw, a.pitch));
        if (human) out.push({ type: 'shot', weapon: a.weapon, origin: [ex, ey, ez], pellets: [], tracer: false });
        else out.push({ type: 'botShot', id: f.id, weapon: a.weapon, origin: botMuzzle(f.p), pellets: [], tracer: false });
      } else if (a.type === 'throwRelease') {
        const id = st.nextId++;
        const pr = launch(id, a.kind, ex, ey, ez, f.p.yaw, f.p.pitch, f.p.vx, f.p.vz);
        pr.owner = f.id;
        st.projectiles.push(pr);
        if (human) out.push({ type: 'throw', id, kind: a.kind });
      } else if (human) {
        out.push(a);
      }
    }
  }

  // ── 4. 투척물(수류탄은 상대와 던진 사람 자신만 다친다, 섬광은 모두)
  const thrownEvents: GameEvent[] = [];
  stepThrown(worlds.world, st, dt, thrownEvents, {
    grenade: (pr) => {
      const owner = byId.get(pr.owner) ?? null;
      if (owner) hitDevices(owner, ({ min, max }) => grenadeDamage(worlds.world.boxes, pr.x, pr.y, pr.z, (min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2));
      for (const f of all) {
        if (!f.p.alive) continue;
        if (owner && f !== owner && f.team === owner.team) continue;
        const cy = f.p.y + HITBOX.body.min[1];
        const dmg = grenadeDamage(worlds.world.boxes, pr.x, pr.y, pr.z, f.p.x, cy, f.p.z);
        if (dmg <= 0) continue;
        const immune = guarded(f.p);
        hurt(f, dmg, 'grenade', owner && owner !== f ? owner : null, 'grenade', false, out, st.stats, false, tdm);
        if (owner && owner !== f && (owner.id === PLAYER_ID || (owner as Bot).remote)) {
          out.push({ type: 'hit', targetId: f.id, zone: 'body', damage: immune ? 0 : dmg, killed: slain(f), penetrated: false, point: [f.p.x, cy, f.p.z], source: 'grenade', by: owner.id });
        }
      }
    },
    molotov: (pr) => {
      const def = AGENTS[byId.get(pr.owner)?.agent ?? 'woo'].molotov ?? AGENTS.woo.molotov!;
      const fire = ignite(worlds.world, st.nextId++, pr, def);
      st.fires.push(fire);
      out.push({ type: 'ignite', id: fire.id, pos: fire.pos });
    },
    flash: (pr) => {
      let mine = 0;
      for (const f of all) {
        if (!f.p.alive) continue;
        const [ex, ey, ez] = eye(f.p);
        const [vx, vy, vz] = dirFromAngles(f.p.yaw, f.p.pitch);
        const dur = flashDuration(worlds.world.boxes, pr.x, pr.y, pr.z, ex, ey, ez, vx, vy, vz);
        if (f.id === PLAYER_ID) mine = dur;
        else (f as Bot).flashLeft = Math.max((f as Bot).flashLeft, dur);
      }
      if (mine > st.flashLeft) {
        st.flashLeft = mine;
        st.flashTotal = mine;
      }
      thrownEvents.push({ type: 'flash', id: pr.id, pos: [pr.x, pr.y, pr.z], duration: mine });
    },
  });
  out.push(...thrownEvents);
  st.flashLeft = Math.max(0, st.flashLeft - dt);
  for (const b of st.bots) b.flashLeft = Math.max(0, b.flashLeft - dt);

  stepFires(worlds.world, st, all, byId, dt, out);
  stepUlts(worlds.world, st, all, byId, dt, out, hitDevices);

  // ── 4-1. 떨어진 무기 줍기(§E-2-1)
  const swaps = new Set<Fighter>();
  for (const [f, inp] of inputs) if (inp.pickup) swaps.add(f);
  out.push(...stepDrops(st, all, (f) => swaps.has(f), dt));

  // ── 5. 죽음: 킬피드, 폭탄 떨어뜨리기, 데스매치 점수
  st.playerKilledBy = me.killedBy;
  const deaths: Fighter[] = [];
  if (local && st.seenAlive && !st.player.alive) deaths.push(me);
  st.seenAlive = local && st.player.alive;
  for (const b of st.bots) {
    if (b.seenAlive && !b.p.alive) deaths.push(b);
    b.seenAlive = b.p.alive;
  }
  for (const f of deaths) {
    // 결투장에서 쓰러지면 원래 자리로 돌아와 쓰러진다
    if (f.p.duel) leaveDuel(f.p, false);
    if (f.p.undying && f.killedBy?.weapon !== 'left') {
      const k0: NonNullable<Fighter['killedBy']> = f.killedBy ?? { by: null, weapon: 'fall', head: false };
      const by = k0.by !== null && k0.by !== f.id ? byId.get(k0.by) : undefined;
      dropCarried(st, f, out);
      comeBack(st, f, out, { ...killLine(f, by ?? null, k0), undying: true });
      if (f.id === PLAYER_ID) {
        st.seenAlive = true;
        st.playerKilledBy = null;
      } else (f as Bot).seenAlive = true;
      continue;
    }
    // 죽으면 앵커도 사라진다
    f.p.anchor = null;
    f.p.anchorHeld = false;
    f.p.anchorSnap = 0;
    f.p.shieldLeft = 0;
    f.p.molotovHeld = false;
    f.p.traps = [];
    f.p.trapHeld = false;
    f.p.snare = null;
    f.p.concuss = 0;
    f.p.riftHeld = false;
    f.p.undying = null;
    dropUlt(f.loadout);
    const k: NonNullable<Fighter['killedBy']> = f.killedBy ?? { by: null, weapon: 'fall', head: false };
    f.killedBy = k;
    if (f.id === PLAYER_ID) st.playerKilledBy = k;
    const killer = k.by !== null && k.by !== f.id ? byId.get(k.by) ?? null : null;
    noteDeath(st.stats, f.id, killer ? killer.id : null, k.head, k.weapon === 'left', k.weapon);
    out.push({
      type: 'kill', victimId: f.id, pos: [f.p.x, f.p.y, f.p.z],
      entry: killLine(f, killer, k),
    });
    if (k.weapon !== 'left') pointUlt(st, f);
    if (killer && killer.team !== f.team) {
      skillKill(killer.p, AGENTS[killer.agent]);
      pointUlt(st, killer);
      ultKill(worlds.world, st, killer, f, k.weapon, out);
    }
    st.corpses.push({ id: st.nextId++, victim: f.id, team: f.team, pos: [f.p.x, floorBelow(worlds.world, f.p.x, f.p.y, f.p.z), f.p.z], left: ULT.scan.corpse });
    // 킬 보상(E2-3)과 무기 떨어뜨리기(§E-2-1): 주무기, 없으면 기본이 아닌 권총
    if (st.mode === 'bomb' && killer && killer.team !== f.team) earn(killer.wallet, ECONOMY.killReward);
    if (st.mode === 'bomb') deathDrop(worlds.world, st, f);
    if (st.mode === 'tdm') {
      // 킬 보상: 킬한 사람 탄창·예비탄 가득, 죽은 자리에 힐팩
      if (killer && killer.team !== f.team) {
        freshAmmo(killer.loadout);
        st.heals.push({ id: st.nextId++, pos: [f.p.x, floorBelow(worlds.world, f.p.x, f.p.y, f.p.z), f.p.z], left: TDM.healLife });
      }
      if (st.phase === 'live' && k.weapon !== 'left') st.score[otherTeam(f.team)] += 1;
      if (f.id === PLAYER_ID) st.respawnLeft = TDM.respawnDelay;
      else if (!(f as Bot).gone) (f as Bot).respawnLeft = TDM.respawnDelay;
    } else dropCarried(st, f, out);
  }

  if (st.mode === 'tdm') {
    stepTdm(layout, st, all, dt, out);
    return out;
  }

  // ── 폭파 모드
  const atk = attackTeam(st);
  st.bomb.lockLeft = Math.max(0, st.bomb.lockLeft - dt);
  if (st.bomb.status === 'dropped') {
    const [bx, by, bz] = st.bomb.pos;
    const taker = all.find((f) => f.team === atk && f.p.alive && Math.hypot(f.p.x - bx, f.p.z - bz) <= BOMB_MODE.pickupRange && Math.abs(f.p.y - by) < 1.5
      && !(f.id === st.bomb.lockId && st.bomb.lockLeft > 0));
    if (taker) {
      st.bomb.status = 'carried';
      st.bomb.carrier = taker.id;
      out.push({ type: 'bombPickup', id: taker.id });
    }
  }

  st.phaseLeft -= dt;
  const atkAlive = aliveCount(st, atk);
  const defAlive = aliveCount(st, otherTeam(atk));

  switch (st.phase) {
    case 'buy':
      if (st.phaseLeft <= 0) {
        st.phase = 'live';
        st.phaseLeft += BOMB_MODE.roundTime;
        st.liveTime = 0;
        out.push({ type: 'live' });
      }
      break;

    case 'live': {
      st.liveTime += dt;
      if (planter && planter.f.p.alive) {
        st.bomb.plantProgress += dt;
        if (st.bomb.plantProgress >= BOMB_MODE.plantTime - 1e-9) {
          const p = planter.f.p;
          plantBomb(st, planter.site, [p.x, p.y, p.z], planter.f.id, out);
          break;
        }
      } else {
        st.bomb.plantProgress = 0;
      }
      if (atkAlive === 0) endRound(st, otherTeam(atk), 'elimination', out);
      else if (defAlive === 0) endRound(st, atk, 'elimination', out);
      else if (st.phaseLeft <= 0) endRound(st, otherTeam(atk), 'time', out);
      break;
    }

    case 'planted': {
      st.bomb.timer = Math.max(0, st.phaseLeft);
      if (defuser && defuser.p.alive) {
        st.bomb.defuser = defuser.id;
        st.bomb.defuseProgress += dt;
        if (st.bomb.defuseProgress >= BOMB_MODE.defuseTime - 1e-9) {
          st.bomb.status = 'defused';
          noteDefuse(st.stats, defuser.id);
          pointUlt(st, defuser);
          out.push({ type: 'defused', by: defuser.id });
          endRound(st, otherTeam(atk), 'defuse', out);
          break;
        }
      } else {
        st.bomb.defuseProgress = 0;
        st.bomb.defuser = null;
      }
      if (st.phaseLeft <= 0) {
        explodeBomb(worlds.world, st, all, out);
        st.playerKilledBy = me.killedBy;
        endRound(st, atk, 'bomb', out);
      } else if (defAlive === 0) {
        endRound(st, atk, 'elimination', out);
      }
      break;
    }

    case 'end':
      if (st.phaseLeft <= 0) {
        if (st.winner) finishMatch(st, st.winner, out);
        else out.push(...startRound(map, st, st.round + 1));
      }
      break;
  }
  return out;
}

/** 구매·되팔기(폭파 구매 단계), 총 버리기, 폭탄 버리기 */
function items(world: World, st: MatchState, f: Fighter, inp: MatchInput, out: MatchEvent[]): void {
  if (st.mode === 'bomb' && st.phase === 'buy') {
    if (inp.sell && sell(f, inp.sell)) out.push({ type: 'sell', id: f.id, item: inp.sell });
    if (inp.buy) {
      const r = buy(f, inp.buy);
      if (r.ok) out.push({ type: 'buy', id: f.id, item: inp.buy });
      if (r.replaced) addDrop(st, r.replaced, [f.p.x, floorBelow(world, f.p.x, f.p.y, f.p.z), f.p.z], f.id, dropLife(st));
    }
  }
  if (inp.drop && st.mode === 'bomb' && !f.loadout.throwReady && (f.loadout.current === 'primary' || f.loadout.current === 'secondary')) {
    const w = takeWeapon(f.loadout, f.loadout.current);
    if (w) {
      addDrop(st, w, aheadPos(world, f.p), f.id, dropLife(st));
      out.push({ type: 'weaponDrop', id: f.id, weapon: w.id });
    }
  }
  if (inp.dropBomb && st.mode === 'bomb' && st.bomb.status === 'carried' && st.bomb.carrier === f.id) {
    st.bomb.status = 'dropped';
    st.bomb.carrier = null;
    st.bomb.pos = aheadPos(world, f.p);
    st.bomb.lockId = f.id;
    st.bomb.lockLeft = DROPS.relock;
    out.push({ type: 'bombDrop', pos: st.bomb.pos });
  }
}

function dropLife(st: MatchState): number {
  return st.mode === 'tdm' ? DROPS.tdmLife : Infinity;
}

/**
 * 폭파: 죽으면 주무기(없으면 해머 같은 기본이 아닌 권총)를 발밑에 떨어뜨린다(손에서 빠진다).
 * 데스매치는 아무것도 떨어뜨리지 않는다(0.9.0).
 */
function deathDrop(world: World, st: MatchState, f: Fighter): void {
  if ((f as Bot).gone && f.killedBy?.weapon === 'left') return;
  const l = f.loadout;
  const slot = l.primary ? 'primary' : l.secondary && l.secondary.id !== 'spark' ? 'secondary' : null;
  if (!slot) return;
  const pos: Vec3 = [f.p.x, floorBelow(world, f.p.x, f.p.y, f.p.z), f.p.z];
  const w = takeWeapon(l, slot);
  if (w) addDrop(st, w, pos, null);
}

/** 킬 보상(D2-13): 총(주·보조)을 새것처럼 채운다. 탄창과 예비탄 모두 가득, 재장전 중이면 끝낸다 */
function freshAmmo(l: Loadout): void {
  for (const w of [l.primary, l.secondary]) {
    if (!w) continue;
    w.mag = WEAPONS[w.id].magSize;
    w.reserve = WEAPONS[w.id].reserve;
    w.reloading = false;
    w.reloadLeft = 0;
  }
}

/** 이 공격을 하나도 안 받는가(데스매치 부활 무적, 보호막). 맞힌 사람에게는 '무효!' */
function guarded(p: PlayerState): boolean {
  return p.invulnerable > 0 || p.shieldLeft > 0;
}

/** 트랩: 켜진 줄에 닿은 상대를 묶고, 트랩이나 주인이 사라졌으면 풀어 준다. 무적이거나 뇌진탕 중이면 안 걸린다 */
function stepTraps(all: readonly Fighter[], byId: ReadonlyMap<number, Fighter>, dt: number, out: MatchEvent[]): void {
  for (const f of all) {
    const s = f.p.snare;
    if (s && !byId.get(s.owner)?.p.traps.some((t) => t.id === s.trap)) f.p.snare = null;
  }
  const def = AGENTS.museong.trap!;
  for (const o of all) {
    if (!o.p.alive) continue;
    for (const t of o.p.traps) {
      t.cool = Math.max(0, t.cool - dt);
      if (t.cool > 0) continue;
      const f = all.find((x) => x.team !== o.team && x.p.alive && !x.p.snare && x.p.concuss <= 0 && x.p.invulnerable <= 0 && touchesWire(t, x.p));
      if (!f) continue;
      snareBy(f.p, t, o.id, def);
      out.push({ type: 'trap', act: 'catch', id: o.id, victim: f.id, pos: [f.p.x, t.a[1], f.p.z] });
    }
  }
}

/** 불길: tick마다 안에 있는 상대는 피해, 던진 사람은 회복. 다른 아군에게는 아무 일도 없다 */
function stepFires(world: World, st: MatchState, all: readonly Fighter[], byId: ReadonlyMap<number, Fighter>, dt: number, out: MatchEvent[]): void {
  const def = AGENTS.woo.molotov!;
  st.fires = st.fires.filter((fire) => {
    fire.left -= dt;
    if (fire.left <= 0) return false;
    fire.tick -= dt;
    if (fire.tick > 1e-6) return true;
    fire.tick += def.tick;
    const owner = byId.get(fire.owner);
    if (!owner) return true;
    for (const f of all) {
      if (!f.p.alive || (f !== owner && f.team === owner.team) || !inFire(world, fire.pos, def.radius, f.p.x, f.p.y, f.p.z)) continue;
      if (f === owner) {
        healPlayer(f.p, def.heal);
        continue;
      }
      if (f.p.invulnerable > 0) continue;
      const immune = guarded(f.p);
      hurt(f, def.damage, 'fire', owner, 'fire', false, out, st.stats, false, st.mode === 'tdm');
      if (owner.id === PLAYER_ID || (owner as Bot).remote) {
        out.push({ type: 'hit', targetId: f.id, zone: 'body', damage: immune ? 0 : def.damage, killed: slain(f), penetrated: false, point: [f.p.x, f.p.y + HITBOX.body.min[1], f.p.z], source: 'fire', by: owner.id });
      }
    }
    return true;
  });
}

/** 킬로그 한 줄 */
function killLine(f: Fighter, killer: Fighter | null, k: NonNullable<Fighter['killedBy']>): KillEntry {
  return {
    killer: killer ? killer.name : f.name, victim: f.name, killerTeam: killer ? killer.team : null, victimTeam: f.team,
    weapon: k.weapon, head: k.head, ...(k.pen ? { pen: true } : {}), ...(killer ? { killerAgent: killer.agent } : {}), victimAgent: f.agent,
  };
}

/** 들고 있던 폭탄을 그 자리에 떨어뜨린다 */
function dropCarried(st: MatchState, f: Fighter, out: MatchEvent[]): void {
  if (st.bomb.status !== 'carried' || st.bomb.carrier !== f.id) return;
  st.bomb.status = 'dropped';
  st.bomb.carrier = null;
  st.bomb.pos = [f.p.x, f.p.y, f.p.z];
  out.push({ type: 'bombDrop', pos: st.bomb.pos });
}

/** 궁극기 버튼을 처리한다 */
function ultimate(world: World, st: MatchState, f: Fighter, inp: MatchInput, dt: number, out: MatchEvent[]): void {
  const env = { world, team: f.team, corpses: st.corpses, allowed: st.phase !== 'buy' };
  const u = useUlt(env, f.p, f.loadout, f.wallet, f.agent, inp, dt);
  if (!u) return;
  const pos: Vec3 = 'pos' in u ? u.pos : [f.p.x, f.p.y, f.p.z];
  if (u.act === 'wave') st.waves.push({ id: st.nextId++, owner: f.id, pos, yaw: u.yaw, left: ULT.rift.show });
  if (u.act === 'scan') st.scans.push({ id: st.nextId++, owner: f.id, team: f.team, t: 0, pos });
  out.push({ type: 'ult', id: f.id, act: u.act, pos });
}

/** 킬했을 때: 칼바람은 다시 5개, 명품으로 잡으면 그 자리에 둔화 장판 */
function ultKill(world: World, st: MatchState, killer: Fighter, victim: Fighter, weapon: WeaponId | DeathCause, out: MatchEvent[]): void {
  const w = killer.loadout.ult;
  if (killer.p.alive && w?.id === 'blades') w.mag = WEAPONS.blades.magSize;
  if (weapon !== 'opus') return;
  const { x, y, z } = victim.p;
  const pos: Vec3 = [x, floorBelow(world, x, y, z), z];
  st.fields.push({ id: st.nextId++, pos, left: ULT.opus.time, owner: killer.id });
  out.push({ type: 'field', pos });
}

/** 결투장의 봇: 상대를 보고 싸우고, 안 보이면 다가간다(맵 길찾기는 쓰지 않는다) */
function duelBot(ctx: BotContext, bot: Bot, foe: Fighter | undefined, dt: number): MatchInput {
  const inp = thinkBot({ ...ctx, world: worldOf(ctx.world, bot.p), mode: 'tdm' }, bot, dt);
  if (!foe || bot.brain.targetVisible) return { ...inp, bombHeld: false };
  const yaw = Math.atan2(bot.p.x - foe.p.x, bot.p.z - foe.p.z);
  bot.brain.yaw = yaw;
  return { ...inp, yaw, moveX: 0, moveY: 1, crouch: false, bombHeld: false, fire: false };
}

/** 궁극기 한 틱: 파동 → 결투 → 물감포 → 장판·시체 표식 → 업로드 */
function stepUlts(
  world: World, st: MatchState, all: readonly Fighter[], byId: ReadonlyMap<number, Fighter>, dt: number, out: MatchEvent[],
  hitDevices: (by: Fighter, damageTo: (b: Aabb) => number) => void,
): void {
  st.waves = st.waves.filter((w) => {
    // 쏜 순간 전 구간에 한 번 적용하고, 그다음은 보이기만 한다
    const host = byId.get(w.owner);
    if (w.left === ULT.rift.show && host?.p.alive && !host.p.duel) {
      const hit = waveTarget(w, all.filter((o) => o.team !== host.team));
      if (hit !== null) startDuel(st, host, byId.get(hit)!, out);
    }
    w.left -= dt;
    return w.left > 0;
  });

  st.duels = st.duels.filter((d) => {
    const pair = [byId.get(d.a), byId.get(d.b)].filter((f) => f?.p.alive && f.p.duel?.slot === d.slot) as Fighter[];
    if (d.over !== null || pair.length < 2) {
      d.over = (d.over ?? ULT.rift.after) - dt;
      if (d.over > 0 && pair.length > 0) return true;
      for (const f of pair) leaveDuel(f.p, true);
      out.push({ type: 'duel', act: 'end', a: d.a, b: d.b, winner: pair.length === 1 ? pair[0]!.id : null });
      return false;
    }
    d.left = Math.max(0, d.left - dt);
    if (d.left > 0) return true;
    // 시간이 다 되면 둘 다 죽는다
    for (const f of pair) {
      f.p.shieldLeft = 0;
      f.p.invulnerable = 0;
      const evs = damagePlayer(f.p, 9999, 'rift');
      if (f.id === PLAYER_ID && !f.p.undying) out.push(...evs);
      f.killedBy = { by: null, weapon: 'rift', head: false };
    }
    out.push({ type: 'duel', act: 'end', a: d.a, b: d.b, winner: null });
    return false;
  });

  st.projectiles = st.projectiles.filter((pr) => {
    if (pr.kind !== 'rocket') return true;
    const owner = byId.get(pr.owner);
    const foes = all.filter((o) => o.team !== owner?.team && o.p.alive && !o.p.duel);
    const hit = stepRocket(world, pr, foes.map((o) => o.p), dt);
    if (!hit) return true;
    if (hit === 'lost') return false;
    const at: Vec3 = [pr.x, pr.y, pr.z];
    out.push({ type: 'blast', pos: at, normal: hit.normal });
    if (!owner) return false;
    hitDevices(owner, ({ min, max }) => rocketDamage(world, at, { x: (min[0] + max[0]) / 2, y: (min[1] + max[1]) / 2 - 0.9, z: (min[2] + max[2]) / 2 }));
    for (const f of owner.p.alive && !owner.p.duel ? [...foes, owner] : foes) {
      // 직격은 확정 피해
      const full = f.p === hit.body ? ULT.rocket.damage : rocketDamage(world, at, f.p);
      const dmg = f === owner ? Math.round(full * ULT.rocket.self) : full;
      if (dmg <= 0) continue;
      const immune = guarded(f.p);
      hurt(f, dmg, 'grenade', f === owner ? null : owner, 'rocket', false, out, st.stats, false, st.mode === 'tdm');
      if (f !== owner && (owner.id === PLAYER_ID || (owner as Bot).remote)) {
        out.push({ type: 'hit', targetId: f.id, zone: 'body', damage: immune ? 0 : dmg, killed: slain(f), penetrated: false, point: [f.p.x, f.p.y + 1, f.p.z], source: 'rocket', by: owner.id });
      }
    }
    return false;
  });

  for (const x of [...st.fields, ...st.corpses]) x.left -= dt;
  st.fields = st.fields.filter((f) => f.left > 0);
  st.corpses = st.corpses.filter((c) => c.left > 0);

  st.scans = st.scans.filter((s) => {
    const before = s.t;
    s.t += dt;
    const end = ULT.scan.first + ULT.scan.again;
    for (const [n, at] of [[1, ULT.scan.first], [2, end]] as const) {
      if (before >= at || s.t < at) continue;
      const spots = all.filter((o) => o.team !== s.team && o.p.alive).map((o) => {
        // 결투장에 있으면 원래 자리
        const q = o.p.duel ?? o.p;
        return { id: o.id, pos: [q.x, q.y, q.z] as Vec3, yaw: q.yaw };
      });
      out.push({ type: 'reveal', id: s.owner, team: s.team, n, spots });
    }
    return s.t < end;
  });
}

/** 결투를 시작한다: 둘 다 체력·방어구·탄이 가득 찬 채 결투장으로 */
function startDuel(st: MatchState, host: Fighter, foe: Fighter, out: MatchEvent[]): void {
  let slot = 0;
  while (st.duels.some((d) => d.slot === slot)) slot++;
  const at = (f: Fighter): Vec3 => [f.p.x, f.p.y, f.p.z];
  st.duels.push({ id: st.nextId++, slot, a: host.id, b: foe.id, posA: at(host), posB: at(foe), left: ULT.rift.time, over: null });
  for (const [f, isHost, other] of [[host, true, foe], [foe, false, host]] as const) {
    enterDuel(f.p, f.loadout, slot, isHost, other.id, PLAYER_STATS.maxHealth, f.p.armorMax);
    freshAmmo(f.loadout);
    f.loadout.scopeLevel = 0;
    f.loadout.throwArmed = false;
    f.loadout.throwReady = false;
    if ('brain' in f) resetBrain((f as Bot).brain, f.p.yaw);
  }
  host.p.shieldLeft = AGENTS.pig.shield!.time;
  out.push({ type: 'duel', act: 'start', a: host.id, b: foe.id, winner: null });
}

/** 봇이 상대의 불 속에 있으면 가장 가까운 바깥으로 걸어 나온다 */
function leaveFire(world: World, st: MatchState, f: Fighter, byId: ReadonlyMap<number, Fighter>, inp: MatchInput): MatchInput {
  const p = f.p;
  const fire = st.fires.find((x) => byId.get(x.owner)?.team !== f.team && inFire(world, x.pos, AGENTS.woo.molotov!.radius, p.x, p.y, p.z));
  if (!fire) return inp;
  let [dx, dz] = [p.x - fire.pos[0], p.z - fire.pos[2]];
  const d = Math.hypot(dx, dz);
  [dx, dz] = d > 0.05 ? [dx / d, dz / d] : [1, 0];
  const [sin, cos] = [Math.sin(inp.yaw), Math.cos(inp.yaw)];
  return { ...inp, moveX: dx * cos - dz * sin, moveY: -dx * sin - dz * cos, crouch: false, bombHeld: false };
}

/** 힐팩: 시간이 지나면 사라지고, 체력이나 방어구가 모자란 사람이 밟으면 둘 다 가득 찬다(100 + 50) */
function stepHeals(st: MatchState, all: Fighter[], dt: number, out: MatchEvent[]): void {
  st.heals = st.heals.filter((h) => {
    h.left -= dt;
    if (h.left <= 0) return false;
    const f = all.find((o) => o.p.alive && (o.p.health < PLAYER_STATS.maxHealth || o.p.armor < TDM.armor)
      && Math.hypot(o.p.x - h.pos[0], o.p.z - h.pos[2]) <= TDM.healRange && Math.abs(o.p.y - h.pos[1]) <= TDM.healRangeY);
    if (!f) return true;
    f.p.health = PLAYER_STATS.maxHealth;
    f.p.armor = Math.max(f.p.armor, TDM.armor);
    out.push({ type: 'heal', id: f.id, pack: h.id });
    return false;
  });
}

function stepTdm(layout: MatchLayout, st: MatchState, all: Fighter[], dt: number, out: MatchEvent[]): void {
  st.phaseLeft -= dt;
  st.liveTime += dt;
  stepHeals(st, all, dt, out);
  const spawnFor = (team: Team): Spawn | undefined => {
    const side = sideOfTeam(st, team);
    const list = layout.spawns[side];
    const sp = list[st.rng.int(list.length)] ?? list[0];
    return sp && faceEnemyBase(layout, side, sp);
  };
  if (!st.player.alive && st.respawnLeft > 0) {
    st.respawnLeft -= dt;
    if (st.respawnLeft <= 0) {
      st.respawnLeft = 0;
      const sp = spawnFor('us');
      if (sp) {
        st.player = createPlayer(sp);
        tdmSpawn(st.player, true);
        st.seenAlive = true;
        st.playerKilledBy = null;
        refill(st.loadout, 'tdm');
        st.flashLeft = 0;
        out.push({ type: 'respawn' });
      }
    }
  }
  for (const b of st.bots) {
    if (b.p.alive || b.respawnLeft <= 0 || b.gone) continue;
    b.respawnLeft -= dt;
    if (b.respawnLeft <= 0) {
      const sp = spawnFor(b.team);
      if (sp) {
        placeBot(st, b, sp, true);
        out.push({ type: 'botRespawn', id: b.id });
      }
    }
  }
  if (st.score.us >= TDM.killTarget) finishMatch(st, 'us', out);
  else if (st.score.them >= TDM.killTarget) finishMatch(st, 'them', out);
  else if (st.phaseLeft <= 0) {
    finishMatch(st, st.score.us > st.score.them ? 'us' : st.score.them > st.score.us ? 'them' : 'draw', out);
  }
}
