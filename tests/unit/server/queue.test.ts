import { describe, expect, it } from 'vitest';
import { MatchQueue, type QueueEntry } from '../../../server/src/queue';

let t = 0;
const e = (lobbyId: number, size: number, n: number, points = 0): QueueEntry => ({
  lobbyId, size, since: t++, keys: Array.from({ length: n }, (_, i) => `${lobbyId}-${i}`), points,
});
const ids = (l: QueueEntry[]) => l.map((x) => x.lobbyId).sort();

describe('자동 매칭 줄(O-14)', () => {
  it('1대1: 두 명이 모이면 바로, 인원이 다른 줄과는 섞이지 않는다', () => {
    const q = new MatchQueue();
    q.join(e(1, 1, 1));
    q.join(e(2, 2, 1));
    expect(q.take(1)).toBeNull();
    q.join(e(3, 1, 1));
    const m = q.take(1)!;
    expect([ids(m.a), ids(m.b)]).toEqual([[1], [3]]);
    expect(q.waiting(1)).toBe(0);
    expect(q.waiting(2)).toBe(1);
  });
  it('일행은 갈라지지 않고 같은 팀이 된다', () => {
    const q = new MatchQueue();
    q.join(e(1, 3, 2));
    q.join(e(2, 3, 2));
    q.join(e(3, 3, 2));
    // 2+2+2명은 3대3으로 나눌 수 없다
    expect(q.take(3)).toBeNull();
    q.join(e(4, 3, 1));
    q.join(e(5, 3, 1));
    const m = q.take(3)!;
    expect(ids([...m.a, ...m.b])).toEqual([1, 2, 4, 5]);
    expect(m.a.reduce((n, x) => n + x.keys.length, 0)).toBe(3);
    expect(q.waiting(3)).toBe(2);
  });
  it('같은 사람들이면 두 팀의 점수 합이 비슷하게 나눈다', () => {
    const q = new MatchQueue();
    q.join(e(1, 2, 1, 1000));
    q.join(e(2, 2, 1, 900));
    q.join(e(3, 2, 1, 100));
    q.join(e(4, 2, 1, 0));
    const m = q.take(2)!;
    expect(ids(m.a)).toEqual([1, 4]);
    expect(ids(m.b)).toEqual([2, 3]);
  });
  it('취소하면 줄에서 빠진다', () => {
    const q = new MatchQueue();
    q.join(e(1, 1, 1));
    expect(q.leave(1)).toBe(true);
    expect(q.leave(1)).toBe(false);
    q.join(e(2, 1, 1));
    expect(q.take(1)).toBeNull();
  });
});
