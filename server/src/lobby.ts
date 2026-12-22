/**
 * 로비(§J-2): 접속한 사람은 언제나 로비 하나에 있다(혼자면 혼자 로비). 메모리에만 둔다.
 * - 초대: 접속 중인 친구에게만, 2분 뒤 사라진다. 수락하면 지금 로비를 나와 그 로비로.
 * - 최대 10명(5대5). 들어오면 인원이 적은 팀(같으면 A).
 * - 방장: 팀 옮기기, 무작위 섞기, 모드 고르기, 시작(양 팀 인원이 같고 1명 이상).
 * - 방장이 나가면 다음 사람이 방장, 아무도 없으면 로비가 없어진다.
 */
import type { MatchMode } from '../../src/game/match';
import { DEFAULT_MAP_ID, mapForMode, type MatchMapId } from '../../src/data/maps/index';
import { INVITE_TTL_MS, LOBBY_MAX, type ErrorCode, type LobbyTeam } from '../../src/net/protocol';

export class LobbyError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

export interface Lobby {
  id: number;
  host: string;
  mode: MatchMode;
  map: MatchMapId;
  members: { key: string; team: LobbyTeam }[];
  inMatch: boolean;
  /** 랭크전으로 시작하나(§O O-14) */
  ranked: boolean;
}

interface Invite {
  from: string;
  lobbyId: number;
  at: number;
}

export class LobbyStore {
  private nextId = 1;
  private readonly lobbies = new Map<number, Lobby>();
  private readonly lobbyOf = new Map<string, number>();
  private readonly invites = new Map<string, Invite[]>();

  constructor(private readonly now: () => number = Date.now) {}

  /** 내 로비(없으면 혼자 로비를 만든다) */
  ensure(key: string): Lobby {
    const have = this.get(key);
    if (have) return have;
    const l: Lobby = { id: this.nextId++, host: key, mode: 'bomb', map: DEFAULT_MAP_ID, members: [{ key, team: 'A' }], inMatch: false, ranked: false };
    this.lobbies.set(l.id, l);
    this.lobbyOf.set(key, l.id);
    return l;
  }

  get(key: string): Lobby | null {
    const id = this.lobbyOf.get(key);
    return id === undefined ? null : this.lobbies.get(id) ?? null;
  }

  byId(id: number): Lobby | null {
    return this.lobbies.get(id) ?? null;
  }

  /** 받은 초대(오래되거나 로비가 없어진 것은 지운다) */
  invitesFor(key: string): Invite[] {
    const t = this.now();
    const live = (this.invites.get(key) ?? []).filter((i) => t - i.at < INVITE_TTL_MS && this.lobbies.has(i.lobbyId));
    if (live.length) this.invites.set(key, live);
    else this.invites.delete(key);
    return live.map((i) => ({ ...i }));
  }

  /** 초대 보내기. areFriends·online은 부르는 쪽(계정·접속)이 알려 준다 */
  invite(from: string, to: string, areFriends: boolean, online: boolean): void {
    if (from === to) throw new LobbyError('self');
    if (!areFriends) throw new LobbyError('not_friends');
    if (!online) throw new LobbyError('offline');
    const l = this.ensure(from);
    if (l.members.some((m) => m.key === to)) return;
    if (l.members.length >= LOBBY_MAX) throw new LobbyError('lobby_full');
    const list = this.invitesFor(to).filter((i) => i.from !== from);
    list.push({ from, lobbyId: l.id, at: this.now() });
    this.invites.set(to, list);
  }

  /** 초대 수락: 지금 로비를 나와 그 로비로. 경기 중인 사람은 못 옮긴다 */
  accept(key: string, from: string): Lobby {
    const inv = this.invitesFor(key).find((i) => i.from === from);
    if (!inv) throw new LobbyError('expired');
    const target = this.lobbies.get(inv.lobbyId);
    if (!target) throw new LobbyError('expired');
    const mine = this.get(key);
    if (mine?.inMatch) throw new LobbyError('in_match');
    if (target.members.length >= LOBBY_MAX) throw new LobbyError('lobby_full');
    this.decline(key, from);
    if (mine?.id === target.id) return target;
    this.leave(key);
    target.members.push({ key, team: smallerTeam(target) });
    this.lobbyOf.set(key, target.id);
    return target;
  }

  decline(key: string, from: string): void {
    const rest = (this.invites.get(key) ?? []).filter((i) => i.from !== from);
    if (rest.length) this.invites.set(key, rest);
    else this.invites.delete(key);
  }

  /** 로비에서 나간다(다시 혼자 로비가 필요하면 ensure). 나간 로비를 돌려준다 */
  leave(key: string): Lobby | null {
    const l = this.get(key);
    if (!l) return null;
    l.members = l.members.filter((m) => m.key !== key);
    this.lobbyOf.delete(key);
    if (l.members.length === 0) {
      this.lobbies.delete(l.id);
    } else if (l.host === key) {
      l.host = l.members[0]!.key;
    }
    return l;
  }

  /** 접속이 끊겼다: 로비에서 빠지고 받은 초대도 지운다 */
  disconnect(key: string): Lobby | null {
    this.invites.delete(key);
    return this.leave(key);
  }

  private hostLobby(key: string): Lobby {
    const l = this.get(key);
    if (!l) throw new LobbyError('not_found');
    if (l.host !== key) throw new LobbyError('not_host');
    if (l.inMatch) throw new LobbyError('in_match');
    return l;
  }

  setTeam(host: string, target: string, team: LobbyTeam): void {
    const l = this.hostLobby(host);
    const m = l.members.find((x) => x.key === target);
    if (!m) throw new LobbyError('not_found');
    m.team = team;
  }

  /** 무작위로 섞어 반씩 나눈다(홀수면 A가 1명 많다) */
  shuffle(host: string, rand: () => number = Math.random): void {
    const l = this.hostLobby(host);
    const order = l.members.map((m) => ({ m, r: rand() })).sort((a, b) => a.r - b.r);
    const half = Math.ceil(order.length / 2);
    order.forEach((o, i) => {
      o.m.team = i < half ? 'A' : 'B';
    });
  }

  /** 폭파로 바꿀 때 데스매치 전용 맵이면 기본 맵으로 돌린다 */
  setMode(host: string, mode: MatchMode): void {
    const l = this.hostLobby(host);
    l.mode = mode;
    l.map = mapForMode(l.map, mode);
  }

  setMap(host: string, map: MatchMapId): void {
    this.hostLobby(host).map = map;
  }

  setRanked(host: string, on: boolean): void {
    this.hostLobby(host).ranked = on;
  }

  /** 자동 매칭에 설 수 있으면 로비를, 아니면 오류. 일행은 한 팀(size명)보다 많을 수 없다 */
  queueable(host: string, size: number): Lobby {
    const l = this.hostLobby(host);
    if (l.members.length > size) throw new LobbyError('party_too_big');
    return l;
  }

  /** 시작할 수 있으면 로비를, 아니면 오류 */
  startable(host: string): Lobby {
    const l = this.hostLobby(host);
    const a = l.members.filter((m) => m.team === 'A').length;
    const b = l.members.length - a;
    if (a !== b || a < 1) throw new LobbyError('teams_uneven');
    return l;
  }

  setInMatch(id: number, on: boolean): void {
    const l = this.lobbies.get(id);
    if (l) l.inMatch = on;
  }
}

function smallerTeam(l: Lobby): LobbyTeam {
  const a = l.members.filter((m) => m.team === 'A').length;
  return a <= l.members.length - a ? 'A' : 'B';
}
