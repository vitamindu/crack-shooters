import { describe, expect, it } from 'vitest';
import { fitDesign } from '../../../src/ui/layout';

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
