import { describe, expect, it } from 'vitest';
import { aimOnTarget } from '../../../src/game/aim-assist';
import { box } from '../../../src/game/map';
import type { World } from '../../../src/game/map';

const OPEN: World = { boxes: [], ladders: [] };
const enemy = (x: number, z: number, crouched = false) => ({ x, y: 0, z, crouched, alive: true });
// 눈 (0, 1.62, 0)에서 -Z(yaw 0)를 본다
const look = (world: World, yaw: number, pitch: number, t: ReturnType<typeof enemy>[]) => aimOnTarget(world, 0, 1.62, 0, yaw, pitch, t, 0.25, 60);

describe('에임 어시스트 판정 (F2-6)', () => {
  it('정면 적 몸 위면 참', () => {
    expect(look(OPEN, 0, 0, [enemy(0, -10)])).toBe(true);
  });
  it('몸 판정보다 0.25m 넓게까지 참, 그 밖은 거짓', () => {
    expect(look(OPEN, 0, 0, [enemy(0.6, -10)])).toBe(true);
    expect(look(OPEN, 0, 0, [enemy(0.7, -10)])).toBe(false);
  });
  it('머리 위로 벗어나면 거짓, 뒤쪽 적은 거짓, 죽은 적은 거짓', () => {
    expect(look(OPEN, 0, 0.3, [enemy(0, -10)])).toBe(false);
    expect(look(OPEN, Math.PI, 0, [enemy(0, -10)])).toBe(false);
    expect(look(OPEN, 0, 0, [{ ...enemy(0, -10), alive: false }])).toBe(false);
  });
  it('벽에 가리면 거짓', () => {
    const wall: World = { boxes: [box(-3, 0, -5.2, 3, 3, -4.8, 'wall')], ladders: [] };
    expect(look(wall, 0, 0, [enemy(0, -10)])).toBe(false);
  });
});
