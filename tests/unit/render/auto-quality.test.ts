import { describe, expect, it } from 'vitest';
import { AutoQuality } from '../../../src/render/auto-quality';

/** fpsOf(배율)대로 seconds초 돌린다 */
function run(q: AutoQuality, seconds: number, fpsOf: (pr: number) => number, t0 = 1): { t: number; changes: number } {
  let t = t0;
  let changes = 0;
  while (t < t0 + seconds * 1000) {
    t += 1000 / fpsOf(q.pixelRatio);
    if (q.frame(t)) changes++;
  }
  return { t, changes };
}

describe('자동 그래픽 (F2-8)', () => {
  it('60프레임이 나오면 선명한 채로 둔다', () => {
    const q = new AutoQuality();
    expect(run(q, 60, () => 60).changes).toBe(0);
    expect(q.pixelRatio).toBe(1.5);
  });

  it('그리는 픽셀 때문에 끊기면 60프레임이 나올 때까지만 낮추고, 오르내리기를 되풀이하지 않는다', () => {
    const q = new AutoQuality();
    const fps = (pr: number): number => Math.min(60, 75 / pr ** 2 * 1.0);
    const { t } = run(q, 120, fps);
    expect(fps(q.pixelRatio)).toBeGreaterThanOrEqual(54);
    expect(q.pixelRatio).toBeGreaterThanOrEqual(1);
    expect(run(q, 120, fps, t).changes).toBe(0);
  });

  it('잠깐 끊겼다가 여유가 생기면 다시 선명해진다', () => {
    const q = new AutoQuality();
    const { t } = run(q, 5, () => 50);
    expect(q.pixelRatio).toBeLessThan(1.5);
    run(q, 90, () => 60, t);
    expect(q.pixelRatio).toBe(1.5);
  });

  it('낮춰도 안 빨라지는 기기(절전 30Hz)에서는 가장 흐린 채로 두지 않는다', () => {
    const q = new AutoQuality();
    run(q, 60, () => 30);
    expect(q.pixelRatio).toBe(1.2);
  });
});
