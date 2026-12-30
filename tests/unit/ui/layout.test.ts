import { describe, expect, it } from 'vitest';
import { bleed, fitDesign } from '../../../src/ui/layout';

describe('fitDesign', () => {
  it('Galaxy Tab S9 FE+ CSS 크기(1280×800)는 배율 1', () => {
    expect(fitDesign(1280, 800)).toEqual({ scale: 1, offsetX: 0, offsetY: 0 });
  });

  it('물리 해상도(2560×1600)는 배율 2', () => {
    expect(fitDesign(2560, 1600).scale).toBe(2);
  });

  it('더 넓은 화면은 좌우 여백으로 가운데 정렬', () => {
    const f = fitDesign(1920, 800);
    expect(f.scale).toBe(1);
    expect(f.offsetX).toBe(320);
    expect(f.offsetY).toBe(0);
  });

  it('더 높은 화면은 위아래 여백', () => {
    const f = fitDesign(1280, 1000);
    expect(f.scale).toBe(1);
    expect(f.offsetY).toBe(100);
  });
});

describe('bleed (화면을 덮는 효과를 설계 영역 밖까지 넓히는 폭, §F-3 F3-10)', () => {
  it('16:10이면 넓힐 것이 없다', () => {
    const f = fitDesign(1280, 800);
    expect(bleed(f.offsetX, f.scale)).toBe(0);
    expect(bleed(f.offsetY, f.scale)).toBe(0);
  });

  it.each([[1920, 1080], [2560, 1440], [2560, 1080], [1366, 768], [1024, 768]])('%i×%i 화면 끝까지 덮는다', (w, h) => {
    const f = fitDesign(w, h);
    for (const [offset, size, design] of [[f.offsetX, w, 1280], [f.offsetY, h, 800]] as const) {
      const b = bleed(offset, f.scale);
      expect(offset + b * f.scale).toBeLessThanOrEqual(0.001);
      expect(offset + (design - b) * f.scale).toBeGreaterThanOrEqual(size - 0.001);
      expect(offset + b * f.scale).toBeGreaterThan(-f.scale - 0.001);
    }
  });
});
