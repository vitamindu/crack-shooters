import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../../src/data/settings';
import { SettingsStore, clampPlace, sanitize } from '../../../src/ui/settings-store';

function memory(): Pick<Storage, 'getItem' | 'setItem'> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('설정 저장 (F2-1)', () => {
  it('저장된 것이 없거나 깨졌으면 기본값', () => {
    expect(sanitize(null)).toEqual(DEFAULT_SETTINGS);
    const m = memory();
    m.data.set('cs.settings.v1', '{not json');
    expect(new SettingsStore(m).value).toEqual(DEFAULT_SETTINGS);
  });

  it('범위 밖 값은 잘라내고 모르는 값은 기본값', () => {
    const s = sanitize({ sensX: 9, sensY: -1, volume: 250, graphics: 'ultra', crosshair: { color: 'gold', length: 99, opacity: 0 } });
    expect(s.sensX).toBe(0.6);
    expect(s.sensY).toBe(0.05);
    expect(s.volume).toBe(100);
    expect(s.graphics).toBe('auto');
    expect(s.crosshair.color).toBe('white');
    expect(s.crosshair.length).toBe(20);
    expect(s.crosshair.opacity).toBe(0.2);
  });

  it('조준선 선 길이는 0까지(선 없이 점만, v0.10.5)', () => {
    expect(sanitize({ crosshair: { length: 0 } }).crosshair.length).toBe(0);
    expect(sanitize({ crosshair: { length: -3 } }).crosshair.length).toBe(0);
  });

  it('바꾸면 저장되고 다시 열어도 그대로, 듣는 쪽에 바로 알린다', () => {
    const m = memory();
    const a = new SettingsStore(m);
    const seen: number[] = [];
    a.subscribe((s) => seen.push(s.sensX));
    a.set({ sensX: 0.33, crosshair: { color: 'green' } });
    expect(seen).toEqual([0.2, 0.33]);
    const b = new SettingsStore(m);
    expect(b.value.sensX).toBe(0.33);
    expect(b.value.crosshair.color).toBe('green');
    // 조준선은 일부만 바꿔도 나머지는 유지
    expect(b.value.crosshair.length).toBe(DEFAULT_SETTINGS.crosshair.length);
  });

  it('버튼은 화면 밖으로 못 나가고 크기는 60~160%', () => {
    const p = clampPlace('fire', { x: 1300, y: -50, scale: 3 });
    expect(p.scale).toBe(1.6);
    // 발사 반지름 72 × 1.6
    expect(p.x).toBeCloseTo(1280 - 72 * 1.6);
    expect(p.y).toBeCloseTo(72 * 1.6);
    expect(sanitize({ buttons: { fire: { x: 'a', y: 1 }, jump: { x: 600, y: 400, scale: 0.1 } } }).buttons).toEqual({ jump: { x: 600, y: 400, scale: 0.6 } });
  });

  it('적 테두리 색(F2-12): 기본 빨강, 빨강·노랑·보라만 받고 저장된다', () => {
    expect(DEFAULT_SETTINGS.enemyOutline).toBe('red');
    expect(sanitize({ enemyOutline: 'blue' }).enemyOutline).toBe('red');
    expect(sanitize({ enemyOutline: 'purple' }).enemyOutline).toBe('purple');
    const m = memory();
    new SettingsStore(m).set({ enemyOutline: 'yellow' });
    expect(new SettingsStore(m).value.enemyOutline).toBe('yellow');
  });
});
