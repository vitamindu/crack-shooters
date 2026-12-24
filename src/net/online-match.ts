/**
 * 온라인 경기 화면 쪽(§J-3): 서버 스냅샷으로 만든 그림자 경기 상태 + 내 움직임 예측.
 *
 * - 그림자 상태(st)는 로컬 경기와 같은 모양이라 화면 코드를 그대로 쓴다: 나는 id 0(st.player), 다른 사람은 st.bots.
 *   팀은 "보는 사람 기준"으로 바꾼다(내 팀 = us, 파랑).
 * - 내 이동·무기는 입력을 보내면서 바로 예측하고, 스냅샷이 오면 서버 값으로 맞춘 뒤 아직 처리 안 된 입력을 다시 돌린다.
 * - 다른 사람은 100ms 늦게 두 스냅샷 사이를 보간해서 그린다.
 */
import { ULT } from '../data/ults';
import { fieldSlow, stepUltClock, ultInput, useUlt, worldOf } from '../game/ults';
import { AGENTS } from '../data/agents';
import { SIM } from '../data/movement';
import type { Bot } from '../game/bots';
import { createBrain } from '../game/bots';
import {
  canChooseWeapon, canDefuse, createMatch, dashInput, meFighter, plantableSite,
  type MatchEvent, type MatchState, type MatchWorlds,
  type KillEntry,
} from '../game/match';
import { useAnchor } from '../game/anchor';
import { useTrap } from '../game/trap';
import { fireSlow, useMolotov, useShield } from '../game/skills';
import type { MapData } from '../game/map';
import { createPlayer, emptyInput, eyeHeight, stepPlayer, type DeathCause } from '../game/player';
import { resolveFire, type GameEvent } from '../game/practice';
import { createRng, type Rng } from '../game/rng';
import { otherSide, type Team } from '../game/score';
import { createLoadout, createWeapon, currentWeapon, emptyCombatInput, giveWeapon, moveSpeedOf, stepWeapons } from '../game/weapons';
import { createWallet } from '../game/economy';
import type { ShopItem } from '../data/economy';
import { SHOOTING, type WeaponId } from '../data/weapons';
import { encodeInput, type MatchStartInfo, type NetInput, type SnapFighter, type Snapshot, type WireInput } from './protocol';
import type { FighterStats } from '../game/stats';

/** 다른 사람을 몇 초 늦게 그리나(스냅샷 30Hz 기준 3장) */
/** 다른 사람을 이만큼 늦게 그린다(초). 와이파이에서 스냅샷이 몰려 와도 끊기지 않게 30Hz 스냅샷 4~5개 여유(v0.10.2: 0.1 → 0.15) */
export const INTERP_DELAY = 0.15;
/** 스냅샷 사이에 이만큼(m) 넘게 움직였으면 순간이동으로 본다(대쉬는 33ms에 0.7m) */
const INTERP_JUMP = 4;
/** 앵커 이동을 그린 뒤 이만큼(틱) 동안은 서버의 '튕기는 중'을 끝난 것으로 본다 */
const WARP_GRACE = 30;
const NO_INPUT = { ...emptyInput(), ...emptyCombatInput(), bombHeld: false };
/** 내 위치 보정을 화면에서 녹이는 시간(초). 이보다 멀리(m) 어긋나면 바로 옮긴다(부활·순간이동) */
export const CORRECTION = { smooth: 0.12, snap: 2 } as const;
const BUFFER = 20;
const DEATH_CAUSES: readonly string[] = ['fall', 'grenade', 'bomb', 'shot', 'left', 'fire', 'rift'];

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
}

export class NetMatch {
  readonly st: MatchState;
  readonly myId: number;
  readonly myTeam: Team;
  private readonly flip: boolean;
  /** 서버 id → 화면 id(나는 0) */
  private readonly toLocal = new Map<number, number>();
  private seq = 0;
  private pending: { seq: number; input: NetInput }[] = [];
  private outbox: WireInput[] = [];
  private buffer: { time: number; fighters: Map<number, SnapFighter> }[] = [];
  private visibleIds = new Set<number>();
  private offset: number | null = null;
  private serverEvents: MatchEvent[] = [];
  private readonly rng: Rng;
  /** 무기 선택 창에서 고른 무기(다음 입력에 실어 보낸다) */
  pick: WeaponId | null = null;
  /** 되팔 수 있는 것(서버가 알려 준다, §E-2) */
  sellable: ShopItem[] = [];
  ended = false;
  /** 스냅샷을 한 번이라도 받았나 */
  synced = false;

  constructor(
    private readonly map: MapData,
    private readonly worlds: MatchWorlds,
    readonly info: MatchStartInfo,
  ) {
    const me = info.roster.find((r) => r.id === info.you);
    if (!me) throw new Error('명단에 내가 없다');
    this.myId = me.id;
    this.myTeam = me.team;
    this.flip = me.team === 'them';
    this.rng = createRng(info.seed ^ 0x5bd1);
    const side = this.flip ? otherSide(info.startSide) : info.startSide;
    this.st = createMatch(map, info.mode, side, info.seed, { teamSize: 1, ai: false, agents: { 0: me.agent } });
    this.toLocal.set(this.myId, 0);
    // 서버 id 0은 없으므로(온라인 서버엔 로컬 사람이 없다) 다른 사람은 서버 id를 그대로 쓴다
    this.st.bots = info.roster.filter((r) => r.id !== this.myId).map((r) => {
      this.toLocal.set(r.id, r.id);
      const b: Bot = {
        id: r.id, name: r.name, team: this.team(r.team),
        p: createPlayer({ pos: [0, -100, 0], yaw: 0 }), loadout: createLoadout(null, 'spark', false), killedBy: null, wallet: createWallet(), agent: r.agent,
        brain: createBrain('normal', 0), flashLeft: 0, respawnLeft: 0, seenAlive: true, remote: true,
      };
      return b;
    });
    this.st.player.alive = false;
  }

  private team(t: Team): Team {
    return this.flip ? (t === 'us' ? 'them' : 'us') : t;
  }

  private id(serverId: number | null): number | null {
    if (serverId === null) return null;
    return this.toLocal.get(serverId) ?? serverId;
  }

  /** 서버 점수판(§J-5): id와 팀을 이 기기 기준으로 바꿔 넣는다(나는 0) */
  applyStats(list: readonly FighterStats[]): void {
    const byId: Record<number, FighterStats> = {};
    for (const s of list) {
      const id = this.id(s.id) ?? s.id;
      byId[id] = { ...s, id, team: this.team(s.team) };
    }
    this.st.stats.byId = byId;
    this.st.stats.version++;
  }

  /** 마지막으로 다른 사람을 그린 서버 시각(랙 보상, §J-4) */
  private viewTime: number | null = null;
  /** 앵커 이동을 화면에 보여 준 입력 번호 */
  private warpSeq = -Infinity;

  /** 지금 보이는 다른 사람(화면·이름표·지도) */
  visibleBots(): Bot[] {
    return this.st.bots.filter((b) => this.visibleIds.has(b.id) || !b.p.alive);
  }

  /**
   * 한 틱: 입력을 보낼 묶음에 넣고 바로 예측한다. 돌려주는 것은 예측으로 생긴 화면용 이벤트(총소리·탄흔 등).
   */
  tick(input: Omit<NetInput, 'pick'>, dt = 1 / SIM.tickRate): MatchEvent[] {
    const inp: NetInput = { ...input, pick: this.pick };
    this.pick = null;
    this.seq++;
    this.pending.push({ seq: this.seq, input: inp });
    // 빠른 포탄과 파동은 스냅샷 사이에도 매끄럽게 나아간다
    for (const pr of this.st.projectiles) {
      if (pr.kind !== 'rocket') continue;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
    }
    for (const w of this.st.waves) w.d = Math.min(ULT.rift.range, w.d + ULT.rift.speed * dt);
    for (const s of this.st.scans) s.t += dt;
    for (const d of this.st.duels) d.left = Math.max(0, d.left - dt);
    // 랙 보상(§J-4): 지금 화면에 그린 서버 시각을 같이 보낸다(예측에는 쓰지 않는다)
    this.outbox.push(encodeInput(this.seq, { ...inp, viewTime: this.viewTime ?? undefined }));
    if (this.pending.length > 240) this.pending.shift();
    return this.predict(inp, dt, true);
  }

  /** 화면에만 더하는 내 위치 보정 남은 값(서버가 고친 만큼을 부드럽게 녹인다) */
  private corr = { x: 0, y: 0, z: 0 };

  /** 화면용 보정 값: dt만큼 줄인 뒤 돌려준다(카메라 위치에 더한다) */
  correction(dt: number): { x: number; y: number; z: number } {
    const k = Math.exp(-dt / CORRECTION.smooth);
    this.corr.x *= k;
    this.corr.y *= k;
    this.corr.z *= k;
    return this.corr;
  }

  /** 보낼 입력. min개가 모이기 전에는 비운다(2틱씩 묶어 보내 패킷 수를 반으로) */
  takeOutbox(min = 1): WireInput[] {
    if (this.outbox.length < min) return [];
    const o = this.outbox;
    this.outbox = [];
    return o;
  }

  /** 서버에서 온 이벤트(보는 사람 기준으로 바꾼 것) */
  takeEvents(): MatchEvent[] {
    const e = this.serverEvents;
    this.serverEvents = [];
    return e;
  }

  private predict(inp: NetInput, dt: number, emit: boolean): MatchEvent[] {
    const st = this.st;
    const out: MatchEvent[] = [];
    const p = st.player;
    if (!p.alive || !this.synced || st.phase === 'over') return out;
    if (inp.pick && canChooseWeapon(st)) giveWeapon(st.loadout, inp.pick);
    let i: NetInput = inp;
    if (st.mode === 'bomb' && st.phase === 'buy') {
      st.loadout.throwArmed = false;
      i = { ...i, fire: false, throwHeld: false };
    }
    i = ultInput(p, i);
    const u = useUlt({ world: this.worlds.world, team: 'us', corpses: st.corpses, allowed: st.phase !== 'buy' }, p, st.loadout, st.wallet, meFighter(st).agent, i, dt);
    // 파동과 업로드는 서버가 돌린다. 여기서는 소리와 효과만
    if (u && emit) out.push({ type: 'ult', id: 0, act: u.act, pos: 'pos' in u ? u.pos : [p.x, p.y, p.z] });
    const d = dashInput(p, st.loadout, AGENTS[meFighter(st).agent].dash, i, st.phase !== 'buy');
    i = d.inp;
    if (d.started && emit) out.push({ type: 'dash', id: 0, pos: [p.x, p.y, p.z] });
    const world = worldOf(st.mode === 'bomb' && st.phase === 'buy' ? this.worlds.buy[st.side] : this.worlds.world, p);
    if (p.duel && st.duels.some((x) => x.slot === p.duel!.slot && x.over !== null)) i = { ...i, fire: false };
    const an = useAnchor(world, p, st.loadout, AGENTS[meFighter(st).agent].anchor, i, dt);
    if (an && emit) {
      out.push({ type: 'anchor', id: 0, ...an });
      if (an.act === 'teleport') this.warpSeq = this.seq;
    }
    const me = AGENTS[meFighter(st).agent];
    if (useShield(p, me.shield, i, st.phase !== 'buy') && emit) out.push({ type: 'shield', id: 0, act: 'on', pos: [p.x, p.y, p.z] });
    // 날아가는 병과 불은 서버가 보내 준다
    if (useMolotov(p, st.loadout, me.molotov, i, st.phase !== 'buy', dt) && emit) out.push({ type: 'throw', id: -1, kind: 'molotov' });
    // 걸림과 부서짐은 서버가 알려 준다
    const tr = useTrap(this.worlds.world, world, p, st.loadout, me.trap, i, dt);
    if (tr && emit) out.push({ type: 'trap', act: 'place', id: 0, pos: tr.a });
    if (i.bombHeld && (plantableSite(this.map, st) || canDefuse(st))) {
      st.loadout.throwArmed = false;
      i = {
        ...i, moveX: 0, moveY: 0, jump: false, fire: false, throwHeld: false, switchWeapon: false,
        selectSlot: null, selectThrow: null, reload: false, scope: false,
      };
    }
    const isFoe = (o: number): boolean => st.bots.some((b) => b.id === o && b.team === 'them');
    const slow = Math.min(fireSlow(this.worlds.world, st.fires, p, isFoe), fieldSlow(st.fields, p, isFoe));
    const pe = stepPlayer(world, p, i, dt, moveSpeedOf(st.loadout) * slow);
    // 불사 시간이 다 됐을 때 되살리는 것은 서버가 한다
    stepUltClock(p, dt);
    const actions = p.alive ? stepWeapons(st.loadout, p, i, dt) : [];
    if (!emit) return out;
    for (const e of pe) if (e.type !== 'death') out.push(e);
    const ex = p.x;
    const ey = p.y + eyeHeight(p);
    const ez = p.z;
    for (const a of actions) {
      if (a.type === 'fire') {
        // 화면용(탄흔·예광): 판정은 서버가 한다
        const { pellets } = resolveFire(worldOf(this.worlds.world, p), this.rng, [], ex, ey, ez, a);
        out.push({ type: 'shot', weapon: a.weapon, origin: [ex, ey, ez], pellets, tracer: a.shotNumber % SHOOTING.tracerEvery === 0 });
      } else if (a.type === 'melee') {
        out.push({ type: 'swing', weapon: a.weapon, hit: false });
      } else if (a.type === 'launch') {
        out.push({ type: 'shot', weapon: a.weapon, origin: [ex, ey, ez], pellets: [], tracer: false });
      } else if (a.type === 'throwRelease') {
        out.push({ type: 'throw', id: -1, kind: a.kind });
      } else {
        out.push(a as GameEvent);
      }
    }
    return out;
  }

  /** 스냅샷 반영: 전체 상태, 내 상태 맞추기(+재예측), 다른 사람 버퍼, 이벤트 */
  applySnap(s: Snapshot, nowSec: number): void {
    const st = this.st;
    const g = s.game;
    const wasAlive = st.player.alive;
    st.phase = g.phase;
    st.phaseLeft = g.phaseLeft;
    st.liveTime = g.liveTime;
    st.round = g.round;
    st.side = this.flip ? otherSide(g.side) : g.side;
    st.score = this.flip ? { us: g.score.them, them: g.score.us } : { ...g.score };
    st.roundResult = g.roundResult ? { winner: this.team(g.roundResult.winner), reason: g.roundResult.reason } : null;
    st.winner = g.winner === null || g.winner === 'draw' ? g.winner : this.team(g.winner);
    st.bomb = { ...g.bomb, carrier: this.id(g.bomb.carrier), defuser: this.id(g.bomb.defuser) };
    st.wallet.money = g.money;
    this.sellable = g.sellable;
    st.drops = s.drops.map((d) => ({
      id: d.id, weapon: createWeapon(d.weapon), pos: d.pos, owner: this.id(d.owner), lockLeft: d.lockLeft, life: Infinity,
    }));
    st.heals = s.heals.map((h) => ({ id: h.id, pos: h.pos, left: Infinity }));
    st.waves = s.waves.map((w) => ({ ...w, owner: this.id(w.owner)! }));
    st.duels = s.duels.map((d) => ({ ...d, a: this.id(d.a)!, b: this.id(d.b)! }));
    st.fields = s.fields.map((f) => ({ ...f, owner: this.id(f.owner)! }));
    st.scans = s.scans.map((x) => ({ ...x, owner: this.id(x.owner)!, team: this.team(x.team) }));
    st.corpses = s.corpses.map((c) => ({ ...c, victim: this.id(c.victim)!, team: this.team(c.team) }));
    st.wallet.ult = s.me.ult;
    st.fires = s.fires.map((f) => ({ ...f, tick: 0, owner: this.id(f.owner)! }));
    st.projectiles = s.projectiles;
    st.smokes = s.smokes;
    st.time = s.time;

    // 내 상태: 서버 값 + 아직 처리 안 된 입력 다시 돌리기
    const before = { x: st.player.x, y: st.player.y + eyeHeight(st.player), z: st.player.z, alive: st.player.alive };
    st.player = clone(s.me.p);
    if (st.player.snare) st.player.snare.owner = this.id(st.player.snare.owner)!;
    if (st.player.duel) st.player.duel.foe = this.id(st.player.duel.foe)!;
    st.loadout = clone(s.me.l);
    st.flashLeft = s.me.flashLeft;
    if (s.me.flashLeft > 0) st.flashTotal = Math.max(st.flashTotal, s.me.flashTotal);
    st.respawnLeft = s.me.respawnLeft;
    st.playerKilledBy = s.me.killedBy ? { ...s.me.killedBy, by: this.id(s.me.killedBy.by) } : null;
    st.seenAlive = st.player.alive;
    this.synced = true;
    this.pending = this.pending.filter((x) => x.seq > s.ack);
    for (const x of this.pending) this.predict(x.input, 1 / SIM.tickRate, false);
    // 방금 앵커로 이동한 것을 그렸는데 서버가 한두 틱 늦다: 옛 자리로 되돌아갔다 다시 이동하지 않게 마저 이동시킨다
    if (st.player.anchorSnap > 0 && this.seq - this.warpSeq < WARP_GRACE) {
      useAnchor(this.worlds.world, st.player, st.loadout, AGENTS[meFighter(st).agent].anchor, { ...NO_INPUT }, st.player.anchorSnap);
    }
    // 서버가 고친 만큼은 화면에서 천천히 녹인다(작은 어긋남에 시점이 툭 튀지 않게)
    const p = st.player;
    const dx = before.x - p.x;
    const dy = before.y - (p.y + eyeHeight(p));
    const dz = before.z - p.z;
    if (before.alive && p.alive && Math.hypot(dx, dy, dz) < CORRECTION.snap) {
      this.corr.x += dx;
      this.corr.y += dy;
      this.corr.z += dz;
    } else this.corr = { x: 0, y: 0, z: 0 };

    // 다른 사람
    const alive = new Set(g.alive.map((id) => this.id(id)));
    const gone = new Set(g.gone.map((id) => this.id(id)));
    for (const b of st.bots) {
      // 되살아났다: 죽은 자리에서 일어서거나 스폰까지 미끄러지지 않게 예전 위치를 버린다
      if (!b.p.alive && alive.has(b.id)) for (const old of this.buffer) old.fighters.delete(b.id);
      b.p.alive = alive.has(b.id);
      b.gone = gone.has(b.id);
    }
    const fighters = new Map<number, SnapFighter>();
    for (const f of s.fighters) {
      const id = this.id(f.id)!;
      fighters.set(id, { ...f, id });
      const b = st.bots.find((o) => o.id === id);
      // 내구도는 서버만 안다
      if (!b) continue;
      b.p.anchor = f.anchor ? { pos: f.anchor, hp: 1 } : null;
      b.p.shieldLeft = f.shield ? 1 : 0;
      b.p.traps = f.traps ?? [];
      b.p.undying = f.mark ? { x: f.mark[0], y: f.mark[1], z: f.mark[2], left: 1, armor: 0 } : null;
      b.p.rebirth = f.rebirth ?? 0;
      b.p.riftHeld = f.rift === true;
      b.p.duel = f.duel === undefined ? null : { slot: f.duel, host: false, foe: 0, x: f.x, y: f.y, z: f.z, yaw: f.yaw, health: 0, armor: 0, barrier: 0 };
      b.p.snare = f.snare ? { ...f.snare, owner: this.id(f.snare.owner)! } : null;
    }
    this.visibleIds = new Set(fighters.keys());
    // 안 보이는 상대는 멈춘 것으로(예전 위치에서 발소리가 나지 않게)
    for (const b of st.bots) {
      if (this.visibleIds.has(b.id)) continue;
      b.p.vx = 0;
      b.p.vz = 0;
      b.p.gait = 'idle';
    }
    this.buffer.push({ time: s.time, fighters });
    if (this.buffer.length > BUFFER) this.buffer.shift();
    // 서버 시각 맞추기: 일찍 온 스냅샷 쪽으로는 빨리, 늦게 온 것(전파가 잠깐 막힘) 쪽으로는 아주 천천히 따라간다
    // (늦은 한두 개에 화면 시각이 끌려가면 다른 사람이 멈췄다 빨라졌다 한다)
    const target = s.time - nowSec;
    if (this.offset === null || Math.abs(target - this.offset) > 1) this.offset = target;
    else this.offset += (target - this.offset) * (target > this.offset ? 0.25 : 0.02);

    for (const e of s.events) this.serverEvents.push(...this.translate(e, wasAlive));
  }

  /** 킬로그 줄의 팀을 보는 사람 기준으로 */
  private entry(e: KillEntry): KillEntry {
    return { ...e, killerTeam: e.killerTeam === null ? null : this.team(e.killerTeam), victimTeam: this.team(e.victimTeam) };
  }

  /** 서버 이벤트를 보는 사람 기준으로 */
  private translate(e: MatchEvent, wasAlive: boolean): MatchEvent[] {
    switch (e.type) {
      case 'hit':
        return [{ ...e, targetId: this.id(e.targetId)! }];
      case 'playerHurt': {
        const { id: _id, ...rest } = e;
        return [rest];
      }
      case 'undying':
        return [{ ...e, id: this.id(e.id)!, ...(e.entry ? { entry: this.entry(e.entry) } : {}) }];
      case 'duel':
        return [{ ...e, a: this.id(e.a)!, b: this.id(e.b)!, winner: this.id(e.winner) }];
      case 'reveal':
        return [{ ...e, id: this.id(e.id)!, team: this.team(e.team), spots: e.spots.map((s) => ({ ...s, id: this.id(s.id)! })) }];
      case 'kill': {
        const victimId = this.id(e.victimId)!;
        const entry = this.entry(e.entry);
        const out: MatchEvent[] = [];
        if (victimId === 0 && wasAlive) {
          const cause = (DEATH_CAUSES.includes(entry.weapon) ? entry.weapon : 'shot') as DeathCause;
          out.push({ type: 'death', cause });
        }
        out.push({ ...e, victimId, entry });
        return out;
      }
      case 'roundStart':
        return [{ ...e, side: this.flip ? otherSide(e.side) : e.side }];
      case 'roundEnd':
        return [{ ...e, winner: this.team(e.winner) }];
      case 'matchEnd':
        return [{ ...e, winner: e.winner === 'draw' ? 'draw' : this.team(e.winner) }];
      case 'planted':
        return [{ ...e, by: this.id(e.by)! }];
      case 'defused':
        return [{ ...e, by: this.id(e.by)! }];
      case 'bombPickup':
      case 'pickup':
      case 'weaponDrop':
      case 'buy':
      case 'sell':
      case 'heal':
      case 'dash':
      case 'anchor':
      case 'shield':
      case 'ult':
        return [{ ...e, id: this.id(e.id)! }];
      case 'trap':
        return [{ ...e, id: this.id(e.id)!, ...(e.victim === undefined ? {} : { victim: this.id(e.victim)! }), ...(e.by === undefined ? {} : { by: this.id(e.by)! }) }];
      case 'anchorHit':
        return [{ ...e, id: this.id(e.id)!, by: this.id(e.by)! }];
      case 'botShot':
        return [{ ...e, id: this.id(e.id)! }];
      case 'botRespawn': {
        const id = this.id(e.id)!;
        return id === 0 ? [{ type: 'respawn' }] : [{ ...e, id }];
      }
      default:
        return [e];
    }
  }

  private lastInterp: number | null = null;

  /** 다른 사람 위치를 보간해서 st.bots에 넣는다(틱마다) */
  interpolate(nowSec: number): void {
    const passed = this.lastInterp === null ? 0 : Math.max(0, nowSec - this.lastInterp);
    this.lastInterp = nowSec;
    if (this.offset === null || this.buffer.length === 0) return;
    const rt = nowSec + this.offset - INTERP_DELAY;
    this.viewTime = rt;
    for (const b of this.st.bots) {
      let a: SnapFighter | undefined;
      let at = 0;
      let c: SnapFighter | undefined;
      let ct = 0;
      for (const snap of this.buffer) {
        const f = snap.fighters.get(b.id);
        if (!f) continue;
        if (snap.time <= rt) {
          a = f;
          at = snap.time;
        } else if (!c) {
          c = f;
          ct = snap.time;
        }
      }
      const from = a ?? c;
      if (!from) continue;
      const to = c ?? from;
      // 순간이동은 사이를 미끄러지지 않고 그 시각에 바로 옮긴다
      const far = a && c && Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z) > INTERP_JUMP;
      const t = far ? 0 : a && c && ct > at ? (rt - at) / (ct - at) : 1;
      const p = b.p;
      p.x = from.x + (to.x - from.x) * t;
      p.y = from.y + (to.y - from.y) * t;
      p.z = from.z + (to.z - from.z) * t;
      p.yaw = lerpAngle(from.yaw, to.yaw, t);
      p.pitch = from.pitch + (to.pitch - from.pitch) * t;
      p.vx = to.vx;
      p.vz = to.vz;
      p.crouched = to.crouched;
      p.grounded = to.grounded;
      p.gait = to.gait;
      // 남의 총은 무기 틱을 돌리지 않으므로 꺼내는 시간도 여기서 줄인다(안 줄이면 관전 화면에 이전 총이 계속 남는다)
      if (currentWeapon(b.loadout).id !== to.weapon) giveWeapon(b.loadout, to.weapon);
      else b.loadout.equipLeft = Math.max(0, b.loadout.equipLeft - passed);
    }
  }
}
