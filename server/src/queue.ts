/**
 * 자동 매칭(§O O-14): 인원(1대1~5대5)별 대기 줄. 로비 하나(일행)가 한 덩어리로 줄을 선다.
 * 오래 기다린 순서대로 두 팀을 채우고, 같은 사람들로 나누는 방법이 여럿이면 두 팀의 랭크 점수 합이 가장 비슷하게.
 */
export interface QueueEntry {
  lobbyId: number;
  size: number;
  /** 줄 선 시각(ms) */
  since: number;
  keys: string[];
  /** 일행의 랭크 점수 합 */
  points: number;
}

/** 한 번에 살펴볼 일행 수(조합이 폭발하지 않게) */
const LOOK = 14;

export class MatchQueue {
  private readonly entries = new Map<number, QueueEntry>();

  join(e: QueueEntry): void {
    this.entries.set(e.lobbyId, e);
  }

  /** 줄에서 빠진다. 서 있었으면 true */
  leave(lobbyId: number): boolean {
    return this.entries.delete(lobbyId);
  }

  get(lobbyId: number): QueueEntry | null {
    return this.entries.get(lobbyId) ?? null;
  }

  /** 이 인원 줄에서 기다리는 사람 수 */
  waiting(size: number): number {
    let n = 0;
    for (const e of this.entries.values()) if (e.size === size) n += e.keys.length;
    return n;
  }

  /** 줄 서 있는 로비들(같은 인원) */
  lobbies(size: number): number[] {
    return [...this.entries.values()].filter((e) => e.size === size).map((e) => e.lobbyId);
  }

  /** 맞는 경기가 있으면 줄에서 빼서 돌려준다 */
  take(size: number): { a: QueueEntry[]; b: QueueEntry[] } | null {
    const list = [...this.entries.values()].filter((e) => e.size === size).sort((x, y) => x.since - y.since).slice(0, LOOK);
    const found = pick(list, size);
    if (!found) return null;
    for (const e of [...found.a, ...found.b]) this.entries.delete(e.lobbyId);
    return found;
  }
}

/** 앞사람부터 넣어 보며 두 팀을 정확히 채울 수 있는 첫 묶음을 찾는다 */
function pick(list: QueueEntry[], size: number): { a: QueueEntry[]; b: QueueEntry[] } | null {
  const chosen: QueueEntry[] = [];
  const go = (i: number, need: number): { a: QueueEntry[]; b: QueueEntry[] } | null => {
    if (need === 0) return split(chosen, size);
    if (i >= list.length) return null;
    const e = list[i]!;
    if (e.keys.length <= need) {
      chosen.push(e);
      const r = go(i + 1, need - e.keys.length);
      if (r) return r;
      chosen.pop();
    }
    return go(i + 1, need);
  };
  return go(0, size * 2);
}

/** 고른 일행들을 반으로 나눈다(점수 합 차이가 가장 작게). 안 나뉘면 null */
function split(list: readonly QueueEntry[], size: number): { a: QueueEntry[]; b: QueueEntry[] } | null {
  let best: { a: QueueEntry[]; b: QueueEntry[] } | null = null;
  let gap = Infinity;
  // 첫 일행은 늘 A(대칭 제거)
  for (let bits = 0; bits < 1 << (list.length - 1); bits++) {
    const a = [list[0]!];
    const b: QueueEntry[] = [];
    for (let i = 1; i < list.length; i++) ((bits >> (i - 1)) & 1 ? a : b).push(list[i]!);
    if (a.reduce((n, e) => n + e.keys.length, 0) !== size) continue;
    const sum = (l: QueueEntry[]): number => l.reduce((n, e) => n + e.points, 0);
    const d = Math.abs(sum(a) - sum(b));
    if (d < gap) {
      gap = d;
      best = { a, b };
    }
  }
  return best;
}
