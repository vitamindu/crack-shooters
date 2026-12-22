import { describe, expect, it } from 'vitest';
import { FOLEY, type FoleyKind } from '../../../src/audio/foley';
import { GUNSHOT_RATE } from '../../../src/audio/gunshot';
import { renderPrimeAce, renderPrimeFoley, renderPrimeKill, renderPrimeShot } from '../../../src/audio/prime';

const rms = (x: Float32Array, a: number, b: number): number => {
  const y = x.slice(Math.floor(a * GUNSHOT_RATE), Math.floor(b * GUNSHOT_RATE));
  return Math.sqrt(y.reduce((s, v) => s + v * v, 0) / Math.max(1, y.length));
};
const clean = (x: Float32Array): boolean => x.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.951) && Math.abs(x[x.length - 1]!) < 0.01;

describe('프라임 소리 굽기(L1)', () => {
  it('총성은 0.1초 버티다 뚝 줄고, 낮은 여운은 0.4초 뒤 사라진다', () => {
    const x = renderPrimeShot(GUNSHOT_RATE, 7001);
    expect(clean(x)).toBe(true);
    expect(rms(x, 0, 0.08)).toBeGreaterThan(rms(x, 0.2, 0.3) * 3);
    expect(rms(x, 0, 0.08)).toBeGreaterThan(rms(x, 0.4, 0.46) * 50);
    expect(renderPrimeShot(GUNSHOT_RATE, 7001)).toEqual(x);
  });

  it('장전 소리가 모두 깨끗하다', () => {
    for (const k of Object.keys(FOLEY) as FoleyKind[]) {
      const x = renderPrimeFoley(k, GUNSHOT_RATE, 311);
      expect(clean(x), k).toBe(true);
      expect(rms(x, 0, 0.15), k).toBeGreaterThan(0.05);
    }
  });

  it('처치음은 1.5초 안에 사라지고, 에이스음은 2초 뒤에도 울린다', () => {
    const kills = [1, 2, 3, 4, 5].map((n) => renderPrimeKill(n, GUNSHOT_RATE));
    for (const x of kills) {
      expect(clean(x)).toBe(true);
      expect(rms(x, 0, 0.2)).toBeGreaterThan(rms(x, 0.9, 1.2) * 10);
    }
    const ace = renderPrimeAce(GUNSHOT_RATE);
    expect(clean(ace)).toBe(true);
    expect(rms(ace, 1.8, 2.2)).toBeGreaterThan(rms(kills[4]!, 0.9, 1.2) * 3);
  });
});
