import { describe, expect, it } from 'vitest';
import { SUN_POS, sunProbe } from '../../src/render/sun-bake';

describe('소품 햇빛 계산(v1.8.2)', () => {
  const wall = { min: [0, 0, 0], max: [1, 4, 10] } as never;
  const lit = sunProbe([wall]);
  it('해 반대쪽 벽 밑은 그늘, 해 쪽과 벽 위는 햇빛', () => {
    expect(SUN_POS[0]).toBeGreaterThan(0);
    expect(lit(-0.5, 0.1, 5)).toBe(0);
    expect(lit(1.5, 0.1, 5)).toBe(1);
    expect(lit(0.5, 4.2, 5)).toBe(1);
  });
  it('벽에서 멀리 떨어지면 다시 햇빛', () => {
    expect(lit(-8, 0.1, 5)).toBe(1);
  });
});
