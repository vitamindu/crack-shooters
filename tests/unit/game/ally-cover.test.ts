import { describe, expect, it } from 'vitest';
import type { Aabb } from '../../../src/game/map';
import { AllyCover, behindWall } from '../../../src/render/ally-cover';

const wall = (x0: number, x1: number, h: number): Aabb => ({ min: [x0, 0, -5.2], max: [x1, h, -5], thin: false }) as unknown as Aabb;

describe('아군 실루엣(O-6)', () => {
  it('다 보이면 끄고, 일부라도 벽에 가리면 켠다', () => {
    const cam: [number, number, number] = [0, 1.6, 0];
    expect(behindWall([], cam, 0, 0, -10)).toBe(false);
    expect(behindWall([wall(3, 8, 3)], cam, 0, 0, -10)).toBe(false);
    expect(behindWall([wall(-3, 3, 3)], cam, 0, 0, -10)).toBe(true);
    // 낮은 벽에 다리만, 옆 벽에 반쪽만 가려도
    expect(behindWall([wall(-3, 3, 0.9)], cam, 0, 0, -10)).toBe(true);
    expect(behindWall([wall(0.1, 3, 3)], cam, 0, 0, -10)).toBe(true);
    // 아군 뒤의 벽은 상관없다
    expect(behindWall([wall(-3, 3, 3)], cam, 0, 0, -4)).toBe(false);
  });
  it('연막은 바로, 벽은 0.1초쯤마다 다시 본다', () => {
    const c = new AllyCover();
    const cam: [number, number, number] = [0, 1.6, 0];
    const smoke = { id: 1, x: 0, y: 0, z: -5, radius: 3, left: 5 };
    expect(c.get(1, 0, [], [], cam, 0, 0, -10)).toBe('off');
    expect(c.get(1, 0.01, [wall(-3, 3, 3)], [], cam, 0, 0, -10)).toBe('off');
    expect(c.get(1, 0.2, [wall(-3, 3, 3)], [], cam, 0, 0, -10)).toBe('wall');
    expect(c.get(1, 0.21, [], [smoke], cam, 0, 0, -10)).toBe('smoke');
  });
});
