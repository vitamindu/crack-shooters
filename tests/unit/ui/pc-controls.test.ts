import { describe, expect, it } from 'vitest';
import { PC_KEYS, PC_KEY_HELP } from '../../../src/data/controls';
import { DEFAULT_SETTINGS } from '../../../src/data/settings';
import { moveFrom, wantsPc } from '../../../src/ui/pc-controls';
import { sanitize } from '../../../src/ui/settings-store';

describe('컴퓨터 조작(§F-3)', () => {
  it('사용자가 정한 키: 능력 E, 궁극기 X, 주무기 1, 권총 2, 칼 3', () => {
    expect(PC_KEYS).toMatchObject({ skill: 'KeyE', ult: 'KeyX', primary: 'Digit1', secondary: 'Digit2', knife: 'Digit3' });
  });
  it('한 키에 두 가지를 두지 않는다', () => {
    const codes = Object.values(PC_KEYS);
    expect(new Set(codes).size).toBe(codes.length);
    expect(PC_KEY_HELP.length).toBeGreaterThan(15);
  });
  it('방향키는 대각선도 같은 빠르기, 반대 키는 상쇄, Shift는 걷기', () => {
    expect(moveFrom(new Set(['KeyW']))).toEqual({ x: 0, y: 1 });
    const d = moveFrom(new Set(['KeyW', 'KeyD']));
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1);
    expect(moveFrom(new Set(['KeyA', 'KeyD']))).toEqual({ x: 0, y: 0 });
    expect(moveFrom(new Set(['KeyS', 'ShiftLeft'])).y).toBeGreaterThan(-0.45);
  });
  it('조작 방식 설정: 직접 고른 것이 먼저, 모르는 값은 자동', () => {
    expect(wantsPc('pc')).toBe(true);
    expect(wantsPc('touch')).toBe(false);
    expect(sanitize({ input: 'joypad', mouseSens: 9 })).toMatchObject({ input: DEFAULT_SETTINGS.input, mouseSens: 0.3 });
  });
});
