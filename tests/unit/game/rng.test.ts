import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/game/rng';

describe('createRng', () => {
  it('같은 시드는 같은 수열을 낸다', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('다른 시드는 다른 수열을 낸다', () => {
    const a = createRng(1);
    const b = createRng(2);
    const sa = Array.from({ length: 5 }, () => a.next());
    const sb = Array.from({ length: 5 }, () => b.next());
    expect(sa).not.toEqual(sb);
  });

  it('범위를 지킨다', () => {
    const r = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      const n = r.int(6);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(6);
      const y = r.range(-2, 3);
      expect(y).toBeGreaterThanOrEqual(-2);
      expect(y).toBeLessThan(3);
    }
  });

  it('state로 이어서 같은 수열을 재현한다', () => {
    const a = createRng(99);
    a.next();
    a.next();
    const b = createRng(a.state());
    expect(b.next()).toBe(a.next());
  });
});
