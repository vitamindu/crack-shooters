import { describe, expect, it } from 'vitest';
import { HEAD_HIT_FX, headHitKick } from '../../../src/data/effects';

describe('머리를 맞았을 때 화면 흔들림', () => {
  it('맞은 순간 바로 가장 크게 젖혀지고, 정한 시간 뒤에는 정확히 제자리', () => {
    expect(headHitKick(0, 1)).toEqual({ pitch: HEAD_HIT_FX.pitch, roll: HEAD_HIT_FX.roll });
    for (let t = 0; t < HEAD_HIT_FX.time; t += 0.01) expect(Math.abs(headHitKick(t, 1).roll)).toBeLessThanOrEqual(HEAD_HIT_FX.roll);
    expect(headHitKick(HEAD_HIT_FX.time, 1)).toEqual({ pitch: 0, roll: 0 });
    expect(headHitKick(Infinity, 1)).toEqual({ pitch: 0, roll: 0 });
  });

  it('맞은 쪽에 따라 반대로 기운다', () => {
    expect(headHitKick(0.05, -1).roll).toBeCloseTo(-headHitKick(0.05, 1).roll);
  });
});
