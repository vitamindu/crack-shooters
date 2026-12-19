import { describe, expect, it } from 'vitest';
import { isFree, moveVertical, slideHorizontal } from '../../../src/game/collision';
import { box } from '../../../src/game/map';

const R = 0.4;
const H = 1.8;
const wall = box(1, 0, -5, 2, 3, 5, 'wall');

describe('충돌', () => {
  it('맞닿음은 겹침이 아니다', () => {
    expect(isFree([wall], 1 - R, 0, 0, R, H)).toBe(true);
    expect(isFree([wall], 1 - R + 0.01, 0, 0, R, H)).toBe(false);
  });

  it('수평 이동은 벽 앞에서 멈춘다', () => {
    const [x] = slideHorizontal([wall], 0, 0, 0, R, H, 5, 0);
    expect(x).toBeCloseTo(1 - R, 5);
  });

  it('비스듬히 부딪히면 벽을 따라 미끄러진다', () => {
    const [x, z] = slideHorizontal([wall], 0, 0, 0, R, H, 2, 2);
    expect(x).toBeCloseTo(1 - R, 5);
    expect(z).toBeGreaterThan(1.5);
  });

  it('빠르게 떨어져도 얇은 바닥을 뚫지 않는다', () => {
    const thin = box(-1, 4.9, -1, 1, 5, 1, 'floor');
    const v = moveVertical([thin], 0, 6, 0, R, H, -3);
    expect(v.hitFloor).toBe(true);
    expect(v.y).toBe(5);
  });

  it('위로 올라가다 천장에서 멈춘다', () => {
    const ceil = box(-1, 3, -1, 1, 3.2, 1, 'trim');
    const v = moveVertical([ceil], 0, 0.5, 0, R, H, 2);
    expect(v.hitCeiling).toBe(true);
    expect(v.y).toBeCloseTo(3 - H, 6);
  });

  it('얇은 벽(0.1m)을 빠르게 지나가도 뚫지 않는다', () => {
    const thinWall = box(1, 0, -5, 1.1, 3, 5, 'wall');
    const [x] = slideHorizontal([thinWall], 0, 0, 0, R, H, 3, 0);
    expect(x).toBeLessThanOrEqual(1 - R + 1e-6);
  });
});
