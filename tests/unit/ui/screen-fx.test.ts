import { describe, expect, it } from 'vitest';
import { flashOrigin } from '../../../src/ui/screen-fx';

describe('섬광 광원 자리(O-8)', () => {
  it('화면 안이면 그 자리', () => {
    expect(flashOrigin(0, 0, false)).toEqual({ x: 0.5, y: 0.5 });
    expect(flashOrigin(0.5, 0.5, false)).toEqual({ x: 0.75, y: 0.25 });
  });
  it('화면 밖이면 그쪽 가장자리', () => {
    expect(flashOrigin(4, 0, false)).toEqual({ x: 1, y: 0.5 });
  });
  it('등 뒤면 뒤집힌 투영을 되돌려 가장자리에 둔다', () => {
    // 오른쪽 뒤: 투영하면 왼쪽(-)으로 나온다
    expect(flashOrigin(-0.5, 0, true).x).toBe(1);
    const back = flashOrigin(0, 0, true);
    expect([back.x, back.y]).toEqual([0.5, 0]);
  });
});
