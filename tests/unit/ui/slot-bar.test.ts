import { describe, expect, it } from 'vitest';
import { createLoadout } from '../../../src/game/weapons';
import { toggleTarget } from '../../../src/ui/slot-bar';

describe('무기 전환 버튼(E1-17)', () => {
  it('보조무기 키: 누르면 보조무기, 한 번 더 누르면 주무기', () => {
    const l = createLoadout('lancer', 'spark', false);
    l.current = 'primary';
    expect(toggleTarget(l, 'secondary', 'primary')).toBe('secondary');
    l.current = 'secondary';
    expect(toggleTarget(l, 'secondary', 'secondary')).toBe('primary');
    l.current = 'melee';
    expect(toggleTarget(l, 'secondary', 'primary')).toBe('secondary');
  });

  it('칼 버튼: 누르면 칼, 한 번 더 누르면 들고 있던 총', () => {
    const l = createLoadout('lancer', 'spark', false);
    l.current = 'secondary';
    expect(toggleTarget(l, 'melee', 'secondary')).toBe('melee');
    l.current = 'melee';
    expect(toggleTarget(l, 'melee', 'secondary')).toBe('secondary');
    expect(toggleTarget(l, 'melee', 'primary')).toBe('primary');
  });

  it('돌아갈 총이 없으면 남은 총으로, 둘 다 없으면 그대로', () => {
    const l = createLoadout('lancer', 'spark', false);
    l.primary = null;
    l.current = 'melee';
    expect(toggleTarget(l, 'melee', 'primary')).toBe('secondary');
    l.current = 'secondary';
    expect(toggleTarget(l, 'secondary', 'secondary')).toBeNull();
    l.secondary = null;
    l.current = 'melee';
    expect(toggleTarget(l, 'melee', 'primary')).toBeNull();
    expect(toggleTarget(l, 'secondary', 'primary')).toBeNull();
  });

  it('투척물을 들고 있으면 같은 무기라도 먼저 내려놓는다', () => {
    const l = createLoadout('lancer', 'spark', false);
    l.current = 'secondary';
    l.throwReady = true;
    expect(toggleTarget(l, 'secondary', 'secondary')).toBe('secondary');
  });
});
