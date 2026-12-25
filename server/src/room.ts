/**
 * 서버 경기 방(§J-3): 공유 엔진(src/game/match.ts)을 60Hz로 돌리고, 사람마다 입력 큐를 하나씩 둔다.
 * 스냅샷은 2틱마다(30Hz) 보낸다. 모든 선수를 보낸다(0.9.0부터 visibility 거르기 없음: 적이 깜빡이지 않게).
 */
import { wireDistance, type Trap } from '../../src/game/trap';
import { AGENTS, AGENT_ORDER, type AgentId } from '../../src/data/agents';
import { SIM } from '../../src/data/movement';
import { TWINROOF_MAP } from '../../src/data/maps/twinroof';
import type { Bot } from '../../src/game/bots';
import {
  canChooseWeapon, createMatch, matchWorlds, removeFighter, stepMatch,
  type MatchEvent, type MatchInput, type MatchMode, type MatchState, type MatchWorlds,
} from '../../src/game/match';
import type { MapData } from '../../src/game/map';
import type { Team } from '../../src/game/score';
import { currentWeapon, giveWeapon } from '../../src/game/weapons';
import { sellableItems } from '../../src/game/economy';
import { performance, rankDelta, type RankResult } from '../../src/game/rank';
import { mvpOf } from '../../src/game/stats';
import {
  REJOIN_SEC, decodeInput, type MatchDetail, type MatchRecord, type MatchStartInfo, type NetInput, type ServerMsg, type SnapFighter, type Snapshot,
} from '../../src/net/protocol';

export const NET = {
  /** 시뮬레이션 틱(클라이언트와 같다) */
  tickRate: SIM.tickRate,
  /** 몇 틱마다 스냅샷을 보내나(60/2 = 30Hz, J3) */
  snapEvery: 2,
  /** 입력 큐가 이보다 길면 오래된 것을 버린다(지연이 쌓이지 않게). 전파가 잠깐 몰려 와도 버리지 않을 만큼(약 0.2초) */
  maxQueue: 12,
  /**
   * 입력이 늦어 빈 틱을 지난 입력으로 메운 횟수의 상한. 메운 만큼 나중에 온 입력을 건너뛴다
   * (같은 움직임을 두 번 하지 않게: 이게 없으면 늦게 온 입력이 한꺼번에 더해져 서버 위치가 앞서 나가고, 화면이 뒤로 튄다)
   */
  maxDebt: 15,
  /** 입력이 이만큼(틱) 안 오면 이어 쓰던 이동·사격을 멈춘다(연결이 막힌 사람이 계속 달리지 않게) */
  maxHold: 60,
  /** 경기가 끝나고 방을 닫기까지(초) */
  closeAfter: 8,
} as const;

export interface RoomMember {
  key: string;
  name: string;
  team: Team;
  /** 랭크 점수(로딩 화면에 보인다) */
  rank?: number;
}

interface Player extends RoomMember {
  id: number;
  queue: { seq: number; input: NetInput }[];
  last: NetInput;
  ack: number;
  /** 빈 틱을 지난 입력으로 메운 횟수(그만큼 늦게 온 입력을 건너뛴다) */
  debt: number;
  /** 건너뛴 입력의 한 번짜리 동작(다음에 처리할 입력에 더한다) */
  carry: NetInput | null;
  events: MatchEvent[];
  /** 아직 이 경기 사람인가(탈주하면 false) */
  connected: boolean;
  /** 연결이 끊겨 재접속을 기다리는 남은 시간(초). null이면 이어져 있다 */
  away: number | null;
  /** 입력이 안 온 틱 수 */
  starved: number;
  agent: AgentId;
  locked: boolean;
}

/** 한 번만 쓰는 입력(누른 순간)은 큐가 비었을 때 되풀이하지 않는다 */
function held(i: NetInput): NetInput {
  return {
    ...i, jump: false, reload: false, scope: false, switchWeapon: false, selectSlot: null, selectThrow: null, pick: null,
    buy: null, sell: null, drop: false, dropBomb: false, pickup: false, skill: false, recall: false, ult: false,
  };
}

function idle(yaw: number, pitch: number): NetInput {
  return {
    moveX: 0, moveY: 0, yaw, pitch, jump: false, crouch: false, fire: false, reload: false, switchWeapon: false,
    selectSlot: null, scope: false, throwHeld: false, selectThrow: null, bombHeld: false, pick: null,
    buy: null, sell: null, drop: false, dropBomb: false, pickup: false,
  };
}

/** 버리는 입력의 한 번짜리 동작은 다음 입력에 옮겨 담는다 */
function mergeOnce(into: NetInput, from: NetInput): NetInput {
  return {
    ...into,
    jump: into.jump || from.jump, reload: into.reload || from.reload, scope: into.scope || from.scope,
    switchWeapon: into.switchWeapon || from.switchWeapon,
    selectSlot: into.selectSlot ?? from.selectSlot, selectThrow: into.selectThrow ?? from.selectThrow, pick: into.pick ?? from.pick,
    buy: into.buy ?? from.buy, sell: into.sell ?? from.sell,
    drop: into.drop || from.drop, dropBomb: into.dropBomb || from.dropBomb, pickup: into.pickup || from.pickup,
    skill: into.skill || from.skill, recall: into.recall || from.recall, ult: into.ult || from.ult,
  };
}

export class MatchRoom {
  readonly st: MatchState;
  private readonly worlds: MatchWorlds;
  private readonly players = new Map<string, Player>();
  private ticks = 0;
  private overFor = 0;
  /** 점수판을 마지막으로 보낸 기록 판(§J-5) */
  private statsSent = -1;
  /** 전적을 기록한 사람(한 번만) */
  private readonly recorded = new Set<string>();
  closed = false;
  /** 요원을 고르는 남은 시간(초). null이면 고르는 중이 아니다(§P P-4) */
  private pickLeft: number | null = null;

  constructor(
    readonly mode: MatchMode,
    members: readonly RoomMember[],
    readonly seed: number,
    private readonly send: (key: string, msg: ServerMsg) => void,
    readonly map: MapData = TWINROOF_MAP,
    /** 한 사람의 경기 결과(경기가 끝나거나 나갈 때, §J-5 J5-4·J5-5) */
    private readonly onResult: (key: string, r: MatchRecord, rank: number | null) => void = () => undefined,
    /** 랭크전(§O O-12·O-13): 결과에 점수 변화를 같이 알린다 */
    readonly ranked = false,
    readonly matched = false,
  ) {
    // 팀 'us'가 먼저, 그 안에서는 들어온 순서. id는 1부터
    const ordered = [...members.filter((m) => m.team === 'us'), ...members.filter((m) => m.team === 'them')];
    this.worlds = matchWorlds(this.map);
    this.st = createMatch(this.map, mode, 'attack', seed, {
      online: true, ai: false, teamSize: Math.max(1, ordered.length / 2),
      roster: ordered.map((m) => ({ team: m.team, name: m.name })),
    });
    ordered.forEach((m, i) => {
      const id = i + 1;
      const b = this.bot(id)!;
      this.players.set(m.key, { ...m, id, queue: [], last: idle(b.p.yaw, 0), ack: -1, debt: 0, carry: null, events: [], connected: true, away: null, starved: 0, agent: AGENT_ORDER[0]!, locked: false });
    });
  }

  private bot(id: number): Bot | undefined {
    return this.st.bots.find((b) => b.id === id);
  }

  /** 요원 선택 창을 연다. 시간이 다 되거나 모두 확정하면 start가 불린다 */
  select(seconds: number): void {
    this.pickLeft = seconds;
    for (const p of this.players.values()) this.sendSelect(p);
  }

  /** 요원 고르기. 확정한 뒤나 경기가 시작된 뒤에는 바꾸지 못한다 */
  pickAgent(key: string, agent: AgentId, lock: boolean): void {
    const p = this.players.get(key);
    if (this.pickLeft === null || !p || !p.connected || p.locked) return;
    if (p.agent === agent && !lock) return;
    p.agent = agent;
    p.locked = lock;
    for (const q of this.players.values()) if (q.team === p.team) this.sendSelect(q);
  }

  private sendSelect(to: Player): void {
    const team = [...this.players.values()].filter((p) => p.team === to.team);
    this.send(to.key, {
      t: 'select',
      m: {
        mode: this.mode, map: this.map.id, size: team.length, ranked: this.ranked, matched: this.matched, left: this.pickLeft ?? 0, you: to.id,
        team: team.map((p) => ({ id: p.id, name: p.name, agent: p.agent, locked: p.locked })),
      },
    });
  }

  /** 시작 알림(각자 자기 id) */
  start(): void {
    this.pickLeft = null;
    for (const p of this.players.values()) this.bot(p.id)!.agent = p.agent;
    for (const p of this.players.values()) this.sendStart(p);
    this.broadcast();
    this.sendStats();
  }

  private sendStart(p: Player, resume = false): void {
    const roster = [...this.players.values()].map((q) => ({ id: q.id, name: q.name, team: q.team, rank: q.rank, agent: q.agent }));
    const m: MatchStartInfo = {
      mode: this.mode, map: this.map.id, startSide: this.st.startSide, seed: this.seed, you: p.id, roster, ranked: this.ranked, matched: this.matched,
      ...(resume ? { resume: true as const } : {}),
    };
    this.send(p.key, { t: 'start', m });
  }

  /** 연결이 끊겼다(§J-1): 자리를 REJOIN_SEC초 남겨 둔다. 그동안 가만히 서 있고, 데스매치에서는 죽으면 부활하지 않는다 */
  lose(key: string): void {
    const p = this.players.get(key);
    if (!p || !p.connected || p.away !== null) return;
    this.settle(p);
    p.away = REJOIN_SEC;
    this.sendAway();
  }

  /** 다시 이어졌다: 하던 경기(또는 요원 선택 창)를 처음부터 다시 보낸다 */
  resume(key: string): void {
    const p = this.players.get(key);
    if (this.closed || !p || !p.connected) return;
    this.settle(p);
    p.away = null;
    if (this.pickLeft !== null) this.sendSelect(p);
    else {
      this.sendStart(p, true);
      this.send(p.key, { t: 'snap', s: this.snapshot(p) });
      this.send(p.key, { t: 'stats', s: Object.values(this.st.stats.byId) });
    }
    this.sendAway();
  }

  /** 입력을 비우고 보던 쪽을 보고 선다. 입력 번호도 처음부터 */
  private settle(p: Player): void {
    const { yaw, pitch } = this.bot(p.id)!.p;
    Object.assign(p, { queue: [], last: idle(yaw, pitch), ack: -1, debt: 0, carry: null, events: [], starved: 0 });
  }

  private sendAway(): void {
    const list = [...this.players.values()].flatMap((p) => (p.connected && p.away !== null ? [{ name: p.name, left: p.away }] : []));
    for (const p of this.players.values()) if (p.connected && p.away === null) this.send(p.key, { t: 'away', list });
  }

  /** 자리를 기다려 주는 시간을 센다. 다 되면 탈주 */
  private countAway(dt: number): void {
    for (const p of this.players.values()) {
      if (!p.connected || p.away === null) continue;
      p.away -= dt;
      if (p.away <= 0) this.leave(p.key);
    }
  }

  has(key: string): boolean {
    const p = this.players.get(key);
    return !!p && p.connected;
  }

  keys(): string[] {
    return [...this.players.keys()];
  }

  /** 경기 채팅(§J-6): team이면 같은 팀에게만, all이면 모두에게. 죽은 사람 글은 '사망'이 붙는다 */
  chat(key: string, ch: 'team' | 'all', text: string, at: number): boolean {
    const p = this.players.get(key);
    if (!p || !p.connected) return false;
    const dead = !(this.bot(p.id)?.p.alive ?? false);
    for (const q of this.players.values()) {
      if (!q.connected || (ch === 'team' && q.team !== p.team)) continue;
      this.send(q.key, { t: 'chat', m: { ch, from: p.name, text, at, ally: q.team === p.team, dead } });
    }
    return true;
  }

  input(key: string, wires: unknown): void {
    const p = this.players.get(key);
    if (this.pickLeft !== null || !p || !p.connected || !Array.isArray(wires) || wires.length > 30) return;
    for (const w of wires) {
      const d = decodeInput(w);
      if (!d || d.seq <= p.ack || p.queue.some((q) => q.seq === d.seq)) continue;
      p.queue.push(d);
    }
    p.queue.sort((a, b) => a.seq - b.seq);
    // 늦게 온 입력: 그 틱은 이미 지난 입력으로 메웠으니 건너뛴다(누름 같은 한 번짜리 동작과 마지막 상태는 살린다)
    while (p.debt > 0 && p.queue.length > 0) {
      const skip = p.queue.shift()!;
      p.debt--;
      p.ack = skip.seq;
      p.last = skip.input;
      p.carry = p.carry ? mergeOnce(skip.input, p.carry) : skip.input;
    }
    while (p.queue.length > NET.maxQueue) {
      const drop = p.queue.shift()!;
      p.queue[0]!.input = mergeOnce(p.queue[0]!.input, drop.input);
      p.ack = drop.seq;
    }
  }

  /** 나감(탈주, J7. 직접 나갔거나 재접속 시간이 지났다): 다시 들어오지 못한다 */
  leave(key: string): void {
    const p = this.players.get(key);
    if (!p || !p.connected) return;
    p.connected = false;
    p.queue = [];
    removeFighter(this.st, p.id);
    if (p.away !== null) {
      p.away = null;
      this.sendAway();
    }
    if (this.pickLeft !== null) {
      // 고르는 중에 나가면 경기를 취소한다. 랭크전이면 나간 사람만 탈주로 친다
      if (this.ranked) this.record(p, 'loss');
      this.close('dodge');
      return;
    }
    // 끝나기 전에 나가면 패배(나간 순간까지의 K/D/A)
    if (this.st.phase !== 'over') this.record(p, 'loss');
  }

  private record(p: Player, forced?: MatchRecord['result']): void {
    if (this.recorded.has(p.key)) return;
    this.recorded.add(p.key);
    const st = this.st;
    const s = st.stats.byId[p.id];
    const result = forced ?? (st.winner === 'draw' ? 'draw' : st.winner === p.team ? 'win' : 'loss');
    const mvpId = forced ? null : mvpOf(Object.values(st.stats.byId), st.winner);
    this.onResult(p.key, {
      at: Date.now(), mode: this.mode, map: this.map.id, result,
      kills: s?.kills ?? 0, deaths: s?.deaths ?? 0, assists: s?.assists ?? 0, headKills: s?.headKills ?? 0, mvp: mvpId === p.id,
      detail: this.detail(p, mvpId),
    }, this.ranked ? this.rankChange(p, forced ? 'leave' : result) : null);
  }

  private rankChange(p: Player, result: RankResult): number {
    const list = Object.values(this.st.stats.byId);
    const teamLeaver = list.some((s) => s.left && s.team === p.team && s.id !== p.id);
    return rankDelta(result, performance(list, p.id), teamLeaver);
  }

  /** 전적 상세(O-10): p가 보는 쪽으로 팀을 맞춘다 */
  private detail(p: Player, mvp: number | null): MatchDetail {
    const st = this.st;
    const flip = p.team === 'them';
    const side = (t: Team): Team => (flip ? (t === 'us' ? 'them' : 'us') : t);
    return {
      score: flip ? { us: st.score.them, them: st.score.us } : { us: st.score.us, them: st.score.them },
      time: Math.round(st.time),
      me: p.id,
      mvp,
      players: Object.values(st.stats.byId).map((x) => ({ ...x, team: side(x.team), damage: Math.round(x.damage) })),
      weapons: Object.entries(st.stats.weapons[p.id] ?? {})
        .map(([id, w]) => ({ id, kills: w.kills, damage: Math.round(w.damage) }))
        .sort((a, b) => b.damage - a.damage || b.kills - a.kills),
    };
  }

  private sendStats(): void {
    const v = this.st.stats.version;
    if (v === this.statsSent) return;
    this.statsSent = v;
    const s = Object.values(this.st.stats.byId);
    for (const p of this.players.values()) if (p.connected) this.send(p.key, { t: 'stats', s });
  }

  /** 한 틱 */
  step(dt = 1 / NET.tickRate): void {
    if (this.closed) return;
    this.countAway(dt);
    if (this.closed) return;
    if (this.pickLeft !== null) {
      this.pickLeft -= dt;
      const all = [...this.players.values()];
      const away = all.filter((p) => p.away !== null);
      // 끊긴 사람은 고르는 시간 안에 돌아와야 한다. 못 돌아오면 나간 것으로 보고 취소한다(P-4)
      if (this.pickLeft <= 0 && away.length > 0) for (const p of away) this.leave(p.key);
      else if (this.pickLeft <= 0 || (away.length === 0 && all.every((p) => p.locked))) this.start();
      return;
    }
    const remote = new Map<number, MatchInput>();
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      const next = p.queue.shift();
      let inp: NetInput;
      if (next) {
        inp = next.input;
        p.ack = next.seq;
        p.last = inp;
        p.starved = 0;
      } else if (p.away !== null || ++p.starved > NET.maxHold) {
        inp = idle(p.last.yaw, p.last.pitch);
        if (p.away !== null) {
          // 폭탄은 팀원이 주울 수 있게 내려놓고, 데스매치에서는 돌아올 때까지 부활을 미룬다
          inp.dropBomb = true;
          const b = this.bot(p.id)!;
          if (!b.p.alive && b.respawnLeft > 0) b.respawnLeft = Math.max(b.respawnLeft, dt * 2);
        }
      } else {
        // 입력이 아직 안 왔다: 지난 입력을 이어 쓰고, 나중에 그 틱 몫의 입력을 건너뛴다
        inp = held(p.last);
        p.debt = Math.min(NET.maxDebt, p.debt + 1);
      }
      if (p.carry) {
        inp = mergeOnce(inp, p.carry);
        p.carry = null;
      }
      const b = this.bot(p.id);
      // 무기 선택 창(데스매치, D2-11). 죽어 있을 때 고르면 그 총을 들고 부활한다(D2-13)
      if (inp.pick && b && canChooseWeapon(this.st)) giveWeapon(b.loadout, inp.pick);
      remote.set(p.id, inp);
    }
    const nobody = idle(0, 0);
    const events = stepMatch(this.map, this.worlds, this.st, { ...nobody, bombHeld: false }, dt, remote);
    for (const p of this.players.values()) p.events.push(...events);
    this.ticks++;
    if (this.st.phase === 'over') {
      // 경기 끝: 남아 있는 사람 전적 기록
      if (this.overFor === 0) for (const p of this.players.values()) if (p.connected) this.record(p);
      this.overFor += dt;
    }
    if (this.ticks % NET.snapEvery === 0) {
      this.broadcast();
      this.sendStats();
    }
    if (this.overFor >= NET.closeAfter || ![...this.players.values()].some((p) => p.connected)) this.close();
  }

  close(why?: 'dodge'): void {
    if (this.closed) return;
    this.closed = true;
    for (const p of this.players.values()) if (p.connected) this.send(p.key, why ? { t: 'end', why } : { t: 'end' });
  }

  private broadcast(): void {
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      this.send(p.key, { t: 'snap', s: this.snapshot(p) });
      p.events = [];
    }
  }

  /** p에게 보낼 스냅샷 */
  snapshot(p: Player): Snapshot {
    const st = this.st;
    const me = this.bot(p.id)!;
    const fighters: SnapFighter[] = [];
    for (const b of st.bots) {
      if (b.id === p.id || b.gone) continue;
      fighters.push({
        id: b.id, x: b.p.x, y: b.p.y, z: b.p.z, yaw: b.p.yaw, pitch: b.p.pitch, vx: b.p.vx, vz: b.p.vz,
        crouched: b.p.crouched, alive: b.p.alive, grounded: b.p.grounded, weapon: currentWeapon(b.loadout).id, gait: b.p.gait,
        ...(b.p.anchor ? { anchor: b.p.anchor.pos } : {}),
        ...(b.p.shieldLeft > 0 ? { shield: true as const } : {}),
        ...(b.p.undying ? { mark: [b.p.undying.x, b.p.undying.y, b.p.undying.z] as const } : {}),
        ...(b.p.rebirth > 0 ? { rebirth: b.p.rebirth } : {}),
        ...(b.p.riftHeld ? { rift: true as const } : {}),
        ...(b.p.duel ? { duel: b.p.duel.slot } : {}),
        ...(b.p.snare ? { snare: b.p.snare } : {}),
        ...withTraps(b, me),
      });
    }
    return {
      time: st.time,
      ack: p.ack,
      game: {
        phase: st.phase, phaseLeft: st.phaseLeft, liveTime: st.liveTime, round: st.round, side: st.side,
        score: st.score, roundResult: st.roundResult, winner: st.winner, bomb: st.bomb, money: me.wallet.money, sellable: sellableItems(me),
        alive: st.bots.filter((b) => b.p.alive).map((b) => b.id),
        gone: st.bots.filter((b) => b.gone).map((b) => b.id),
      },
      me: {
        ult: me.wallet.ult,
        p: me.p, l: me.loadout, flashLeft: me.flashLeft, flashTotal: me.flashLeft > 0 ? Math.max(me.flashLeft, 0.5) : 0,
        respawnLeft: me.respawnLeft, killedBy: me.killedBy,
      },
      fighters,
      projectiles: st.projectiles,
      smokes: st.smokes,
      fires: st.fires.map((f) => ({ id: f.id, pos: f.pos, left: f.left, owner: f.owner })),
      waves: st.waves,
      duels: st.duels,
      fields: st.fields,
      scans: st.scans,
      corpses: me.agent === 'museong' ? st.corpses.filter((c) => c.team !== me.team) : [],
      heals: st.heals.map((h) => ({ id: h.id, pos: h.pos })),
      drops: st.drops.map((d) => ({ id: d.id, weapon: d.weapon.id, pos: d.pos, owner: d.owner, lockLeft: d.lockLeft })),
      events: p.events.filter((e) => this.forPlayer(p, me, e)).map((e) => (e.type === 'flash' ? { ...e, duration: me.flashLeft } : e)),
    };
  }

  /** 이 이벤트를 p에게 보내나(맞힘·피해는 당사자에게만, 내 총소리는 내가 이미 예측했다) */
  private forPlayer(p: Player, me: Bot, e: MatchEvent): boolean {
    switch (e.type) {
      case 'hit':
        return e.by === p.id;
      case 'playerHurt':
        return e.id === p.id;
      case 'botShot':
      case 'dash':
      case 'anchor':
        return e.id !== p.id;
      case 'ult':
        // 준비 자세는 본인만 안다. 내가 쓴 것은 이미 예측했다
        return e.id !== p.id && e.act !== 'ready';
      case 'reveal':
        // 위치는 같은 팀에게만
        return e.team === me.team;
      case 'trap':
        // 어디에 쳤는지는 같은 팀만 안다(내가 친 것은 이미 예측했다)
        return e.act !== 'place' || (e.id !== p.id && this.bot(e.id)?.team === me.team);
      case 'shield':
        return e.act !== 'on' || e.id !== p.id;
      case 'shot':
      case 'swing':
      case 'throw':
      case 'death':
      case 'jump':
      case 'land':
      case 'step':
      case 'respawn':
        return false;
      default:
        return true;
    }
  }
}

/** b의 트랩 중 me에게 알려도 되는 것: 아군 것은 모두, 상대 것은 가까이 있는 것만(멀리서는 화면을 뜯어봐도 알 수 없게) */
function withTraps(b: Bot, me: Bot): { traps?: Trap[] } {
  const near = AGENTS.museong.trap!.near + 1;
  const traps = b.team === me.team ? b.p.traps : b.p.traps.filter((t) => wireDistance(t, me.p.x, me.p.z) < near);
  return traps.length > 0 ? { traps } : {};
}
