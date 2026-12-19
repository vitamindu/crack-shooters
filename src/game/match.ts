/**
 * 경기 시뮬레이션(3단계): 폭파 모드 라운드·폭탄, 팀 데스매치. docs/00-spec.md §D-2.
 * 사격·투척·허수아비는 연습 시뮬레이션(stepPractice)을 그대로 쓰고, 그 위에 라운드 규칙을 얹는다.
 * 혼자(사람 1명) + 적 허수아비 5. 결정적(시드 난수).
 */
import { BOMB_MODE, OVERTIME, START_MONEY, TDM } from '../data/match';
import { HITBOX } from '../data/hitbox';
import { WEAPONS, type WeaponId } from '../data/weapons';
import { createDummy } from './dummies';
import type { BombSite, MapData, MapBox, MatchLayout, Side, Vec3, World } from './map';
import { createPlayer, damagePlayer, type DeathCause } from './player';
import { stepPractice, type GameEvent, type PracticeInput, type PracticeState } from './practice';
import { createRng } from './rng';
import { matchWinner, otherSide, sideFor, type Score, type Team } from './score';
import { explosionDamage } from './throwables';
import { createLoadout, type Loadout } from './weapons';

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
}

export interface KillEntry {
  /** 킬피드 표시용 */
  killer: string;
  victim: string;
  /** 죽인 쪽 팀(낙하·자폭은 null) */
  killerTeam: Team | null;
  weapon: WeaponId | DeathCause;
  head: boolean;
}

export interface MatchState extends PracticeState {
  mode: MatchMode;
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
  /** 6단계 경제 전까지 자리만 */
  money: number;
  /** 데스매치 부활까지 남은 시간(살아 있으면 0) */
  respawnLeft: number;
  /** 지난 틱에 플레이어가 살아 있었는가(죽음 감지용) */
  seenAlive: boolean;
}

export interface MatchInput extends PracticeInput {
  /** 설치·해체 버튼을 누르고 있는가 */
  bombHeld: boolean;
}

export type MatchEvent =
  | GameEvent
  | { type: 'roundStart'; round: number; side: Side }
  | { type: 'live' }
  | { type: 'roundEnd'; winner: Team; reason: RoundReason }
  | { type: 'matchEnd'; winner: Team | 'draw' }
  | { type: 'kill'; entry: KillEntry }
  | { type: 'planted'; site: BombSite['id']; pos: Vec3 }
  | { type: 'defused' }
  | { type: 'bombExplode'; pos: Vec3 }
  | { type: 'bombDrop'; pos: Vec3 }
  | { type: 'bombPickup' }
  | { type: 'respawn' };

export const PLAYER_NAME = '나';

export function enemyName(id: number): string {
  return `적 ${id + 1}`;
}

/** 구매 단계 장벽이 들어간 월드(진영별) */
export interface MatchWorlds {
  world: World;
  buy: Readonly<Record<Side, World>>;
}

export function matchWorlds(map: MapData): MatchWorlds {
  const layout = layoutOf(map);
  const withBarrier = (extra: readonly MapBox[]): World => ({ boxes: [...map.boxes, ...extra], ladders: map.ladders });
  return {
    world: { boxes: map.boxes, ladders: map.ladders },
    buy: { attack: withBarrier(layout.barriers.attack), defend: withBarrier(layout.barriers.defend) },
  };
}

function layoutOf(map: MapData): MatchLayout {
  if (!map.match) throw new Error(`${map.id}: 경기 배치가 없다`);
  return map.match;
}

function emptyBomb(): BombState {
  return { status: 'none', pos: [0, 0, 0], site: null, timer: 0, plantProgress: 0, defuseProgress: 0 };
}

function defaultLoadout(): Loadout {
  return createLoadout(null, 'spark', false);
}

/** 라운드 사이: 탄을 가득 채우고 투척물을 다시 준다(D2-11) */
function refill(l: Loadout): void {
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
  const fresh = defaultLoadout();
  l.throwables = fresh.throwables;
  l.throwArmed = false;
  l.throwCooldown = 0;
  l.scopeLevel = 0;
  l.equipLeft = 0;
}

export function createMatch(map: MapData, mode: MatchMode, startSide: Side, seed = 1): MatchState {
  const layout = layoutOf(map);
  const spawn = layout.spawns[startSide][0];
  if (!spawn) throw new Error('스폰이 없다');
  const st: MatchState = {
    time: 0,
    player: createPlayer(spawn),
    loadout: defaultLoadout(),
    dummies: [],
    projectiles: [],
    smokes: [],
    nextId: 1,
    rng: createRng(seed),
    flashLeft: 0,
    flashTotal: 0,
    mode,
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
    money: START_MONEY,
    respawnLeft: 0,
    seenAlive: true,
  };
  if (mode === 'bomb') {
    startRound(map, st, 1);
  } else {
    // 데스매치: 구매 단계 없이 바로 시작, 적은 제자리에서 다시 살아난다
    st.round = 1;
    st.phase = 'live';
    st.phaseLeft = TDM.timeLimit;
    st.dummies = layout.enemies[otherSide(startSide)].map((d, i) => createDummy(i, d, TDM.enemyRespawnDelay));
  }
  return st;
}

/** round번째 라운드를 시작한다(폭파 모드) */
export function startRound(map: MapData, st: MatchState, round: number): MatchEvent[] {
  const layout = layoutOf(map);
  const keep = round > 1 && st.player.alive;
  st.round = round;
  st.side = sideFor(round, st.startSide);
  if (round === BOMB_MODE.regulationRounds + 1) st.money = OVERTIME.money;
  if (!keep) st.loadout = defaultLoadout();
  refill(st.loadout);
  const spawn = layout.spawns[st.side][0];
  if (!spawn) throw new Error('스폰이 없다');
  st.player = createPlayer(spawn);
  st.seenAlive = true;
  st.dummies = layout.enemies[otherSide(st.side)].map((d, i) => createDummy(i, d, Infinity));
  st.projectiles = [];
  st.smokes = [];
  st.flashLeft = 0;
  st.flashTotal = 0;
  st.bomb = emptyBomb();
  if (st.side === 'attack') st.bomb.status = 'carried';
  st.phase = 'buy';
  st.phaseLeft = BOMB_MODE.buyTime;
  st.liveTime = 0;
  st.roundResult = null;
  return [{ type: 'roundStart', round, side: st.side }];
}

function inZone(site: BombSite, x: number, y: number, z: number): boolean {
  const { min, max } = site.zone;
  return x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2];
}

/** 지금 설치할 수 있는 지점(폭탄을 들고 지점 안, 땅 위) */
export function plantableSite(map: MapData, st: MatchState): BombSite | null {
  const p = st.player;
  if (st.mode !== 'bomb' || st.phase !== 'live' || st.bomb.status !== 'carried' || !p.alive || !p.grounded) return null;
  return layoutOf(map).sites.find((s) => inZone(s, p.x, p.y, p.z)) ?? null;
}

/** 지금 해체할 수 있는가(수비, 설치된 폭탄 가까이, 땅 위) */
export function canDefuse(st: MatchState): boolean {
  const p = st.player;
  if (st.mode !== 'bomb' || st.phase !== 'planted' || st.side !== 'defend' || !p.alive || !p.grounded) return false;
  const [bx, by, bz] = st.bomb.pos;
  return Math.hypot(p.x - bx, p.z - bz) <= BOMB_MODE.defuseRange && Math.abs(p.y - by) < 1.5;
}

/** 구매 단계에 무기 선택 창을 쓸 수 있는가(데스매치는 언제나) */
export function canChooseWeapon(st: MatchState): boolean {
  return st.mode === 'tdm' ? true : st.phase === 'buy';
}

export function aliveEnemies(st: MatchState): number {
  return st.dummies.filter((d) => d.alive).length;
}

function endRound(st: MatchState, winner: Team, reason: RoundReason, out: MatchEvent[]): void {
  st.score[winner] += 1;
  st.roundResult = { winner, reason };
  st.phase = 'end';
  st.phaseLeft = BOMB_MODE.endTime;
  st.bomb.plantProgress = 0;
  st.bomb.defuseProgress = 0;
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

function explodeBomb(world: World, st: MatchState, out: MatchEvent[]): void {
  const [bx, by, bz] = st.bomb.pos;
  st.bomb.status = 'exploded';
  out.push({ type: 'bombExplode', pos: st.bomb.pos });
  const cy = by + 0.3;
  for (const d of st.dummies) {
    if (!d.alive) continue;
    const dmg = explosionDamage(world.boxes, bx, cy, bz, d.x, d.y + HITBOX.body.min[1], d.z, BOMB_MODE.bombDamage, BOMB_MODE.bombRadius);
    if (dmg <= 0) continue;
    d.health = Math.max(0, d.health - dmg);
    if (d.health === 0) {
      d.alive = false;
      d.respawnLeft = d.respawnDelay;
      out.push({ type: 'kill', entry: { killer: '폭탄', victim: enemyName(d.id), killerTeam: null, weapon: 'bomb', head: false } });
    }
  }
  const p = st.player;
  if (p.alive) {
    const dmg = explosionDamage(world.boxes, bx, cy, bz, p.x, p.y + HITBOX.body.min[1], p.z, BOMB_MODE.bombDamage, BOMB_MODE.bombRadius);
    if (dmg > 0) {
      out.push({ type: 'playerHurt', damage: dmg, cause: 'bomb' });
      const evs = damagePlayer(p, dmg, 'bomb');
      out.push(...evs);
      if (!p.alive) out.push({ type: 'kill', entry: { killer: '폭탄', victim: PLAYER_NAME, killerTeam: null, weapon: 'bomb', head: false } });
    }
  }
}

function plantBomb(st: MatchState, site: BombSite, pos: Vec3, out: MatchEvent[]): void {
  st.bomb.status = 'planted';
  st.bomb.pos = pos;
  st.bomb.site = site.id;
  st.bomb.timer = BOMB_MODE.bombTimer;
  st.bomb.plantProgress = 0;
  st.phase = 'planted';
  st.phaseLeft = BOMB_MODE.bombTimer;
  out.push({ type: 'planted', site: site.id, pos });
}

/** 설치·해체 중에는 움직이거나 쏠 수 없다 */
function frozenInput(input: MatchInput): MatchInput {
  return { ...input, moveX: 0, moveY: 0, jump: false, fire: false, throwHeld: false, switchWeapon: false, reload: false, scope: false };
}

export function stepMatch(map: MapData, worlds: MatchWorlds, st: MatchState, input: MatchInput, dt: number): MatchEvent[] {
  const out: MatchEvent[] = [];
  if (st.phase === 'over') return out;
  const layout = layoutOf(map);
  const p = st.player;

  // 입력 제한: 구매 단계엔 사격·투척 불가, 설치·해체 중엔 멈춘다
  let inp = input;
  const site = plantableSite(map, st);
  const planting = site !== null && input.bombHeld;
  const defusing = canDefuse(st) && input.bombHeld;
  if (st.phase === 'buy') {
    st.loadout.throwArmed = false;
    inp = { ...input, fire: false, throwHeld: false };
  }
  if (planting || defusing) {
    st.loadout.throwArmed = false;
    inp = frozenInput(input);
  }

  const world = st.mode === 'bomb' && st.phase === 'buy' ? worlds.buy[st.side] : worlds.world;
  const events = stepPractice(world, st, inp, dt);
  for (const e of events) {
    out.push(e);
    if (e.type === 'hit' && e.killed) {
      const weapon = e.source;
      out.push({ type: 'kill', entry: { killer: PLAYER_NAME, victim: enemyName(e.targetId), killerTeam: 'us', weapon, head: e.zone === 'head' } });
      if (st.mode === 'tdm' && st.phase === 'live') st.score.us += 1;
    } else if (e.type === 'death') {
      out.push({ type: 'kill', entry: { killer: PLAYER_NAME, victim: PLAYER_NAME, killerTeam: null, weapon: e.cause, head: false } });
    }
  }
  const died = st.seenAlive && !st.player.alive;
  st.seenAlive = st.player.alive;

  if (st.mode === 'tdm') {
    stepTdm(layout, st, died, dt, out);
    return out;
  }

  // ── 폭파 모드
  if (died && st.bomb.status === 'carried') {
    st.bomb.status = 'dropped';
    st.bomb.pos = [p.x, p.y, p.z];
    out.push({ type: 'bombDrop', pos: st.bomb.pos });
  }
  if (st.bomb.status === 'dropped' && p.alive && st.side === 'attack') {
    const [bx, by, bz] = st.bomb.pos;
    if (Math.hypot(p.x - bx, p.z - bz) <= BOMB_MODE.pickupRange && Math.abs(p.y - by) < 1.5) {
      st.bomb.status = 'carried';
      out.push({ type: 'bombPickup' });
    }
  }

  st.phaseLeft -= dt;
  const weAttack = st.side === 'attack';
  const enemies = aliveEnemies(st);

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
      if (planting && site) {
        st.bomb.plantProgress += dt;
        if (st.bomb.plantProgress >= BOMB_MODE.plantTime - 1e-9) {
          plantBomb(st, site, [p.x, p.y, p.z], out);
          break;
        }
      } else {
        st.bomb.plantProgress = 0;
      }
      if (weAttack) {
        if (enemies === 0) endRound(st, 'us', 'elimination', out);
        else if (!p.alive) endRound(st, 'them', 'elimination', out);
        else if (st.phaseLeft <= 0) endRound(st, 'them', 'time', out);
      } else {
        if (!p.alive) endRound(st, 'them', 'elimination', out);
        else if (enemies === 0) endRound(st, 'us', 'elimination', out);
        else if (st.phaseLeft <= 0) endRound(st, 'us', 'time', out);
        else if (st.liveTime >= BOMB_MODE.soloAutoPlantAt && st.bomb.status === 'none') {
          // 임시(D2-8): 적이 살아 있으면 무작위 지점에 설치된 것으로 한다
          const sites = layout.sites;
          const s = sites[st.rng.int(sites.length)];
          if (s) plantBomb(st, s, s.plant, out);
        }
      }
      break;
    }

    case 'planted': {
      st.bomb.timer = Math.max(0, st.phaseLeft);
      if (defusing) {
        st.bomb.defuseProgress += dt;
        if (st.bomb.defuseProgress >= BOMB_MODE.defuseTime - 1e-9) {
          st.bomb.status = 'defused';
          out.push({ type: 'defused' });
          endRound(st, 'us', 'defuse', out);
          break;
        }
      } else {
        st.bomb.defuseProgress = 0;
      }
      if (st.phaseLeft <= 0) {
        explodeBomb(worlds.world, st, out);
        endRound(st, weAttack ? 'us' : 'them', 'bomb', out);
      } else if (weAttack && enemies === 0) {
        endRound(st, 'us', 'elimination', out);
      } else if (!weAttack && !st.player.alive) {
        endRound(st, 'them', 'elimination', out);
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

function stepTdm(layout: MatchLayout, st: MatchState, died: boolean, dt: number, out: MatchEvent[]): void {
  if (died) {
    st.score.them += 1;
    st.respawnLeft = TDM.respawnDelay;
  }
  st.phaseLeft -= dt;
  st.liveTime += dt;
  if (!st.player.alive && st.respawnLeft > 0) {
    st.respawnLeft -= dt;
    if (st.respawnLeft <= 0) {
      st.respawnLeft = 0;
      const spawns = layout.spawns[st.side];
      const sp = spawns[st.rng.int(spawns.length)] ?? spawns[0];
      if (sp) {
        st.player = createPlayer(sp);
        st.player.invulnerable = TDM.invulnerable;
        st.seenAlive = true;
        refill(st.loadout);
        st.flashLeft = 0;
        out.push({ type: 'respawn' });
      }
    }
  }
  if (st.score.us >= TDM.killTarget) finishMatch(st, 'us', out);
  else if (st.score.them >= TDM.killTarget) finishMatch(st, 'them', out);
  else if (st.phaseLeft <= 0) {
    finishMatch(st, st.score.us > st.score.them ? 'us' : st.score.them > st.score.us ? 'them' : 'draw', out);
  }
}
