import { describe, expect, it } from 'vitest';
import { GUN_VOICES, GUNSHOT_RATE, renderGunshot, type GunId } from '../../../src/audio/gunshot';
import { WEAPONS } from '../../../src/data/weapons';

const rms = (x: Float32Array, a: number, b: number): number => {
  let s = 0;
  const [i0, i1] = [Math.floor(a * GUNSHOT_RATE), Math.min(x.length, Math.floor(b * GUNSHOT_RATE))];
  for (let i = i0; i < i1; i++) s += x[i]! ** 2;
  return Math.sqrt(s / Math.max(1, i1 - i0));
};
const guns = Object.keys(GUN_VOICES) as GunId[];
const shots = new Map(guns.map((g) => [g, renderGunshot(GUN_VOICES[g], 'default', GUNSHOT_RATE, 7001)]));

describe('총성 굽기(L1)', () => {
  it('칼을 뺀 모든 무기에 총성이 있다', () => {
    expect([...guns].sort()).toEqual(Object.values(WEAPONS).filter((w) => w.cls !== 'knife').map((w) => w.id).sort());
  });

  it('찢어지지 않고, 바로 터지고, 끝은 조용히 사라진다', () => {
    for (const [g, x] of shots) {
      expect(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.951), g).toBe(true);
      expect(rms(x, 0, 0.005), g).toBeGreaterThan(0.2);
      expect(rms(x, 0, 0.05), g).toBeGreaterThan(rms(x, 0.15, 0.3) * 2);
      expect(Math.abs(x[x.length - 1]!), g).toBeLessThan(0.01);
    }
  });

  it('저격총은 기관단총보다 훨씬 길게 울린다', () => {
    expect(rms(shots.get('longshot')!, 0.2, 0.45)).toBeGreaterThan(rms(shots.get('buzz')!, 0.2, 0.45) * 4);
  });

  it('같은 씨앗은 같은 소리, 스킨마다 다른 소리', () => {
    const v = GUN_VOICES.viper;
    const base = shots.get('viper')!;
    expect(renderGunshot(v, 'default', GUNSHOT_RATE, 7001)).toEqual(base);
    for (const preset of ['funky_cyber', 'milicon', 'prime'] as const) {
      const skin = renderGunshot(v, preset, GUNSHOT_RATE, 7001);
      expect(skin.every((x) => Number.isFinite(x) && Math.abs(x) <= 0.951), preset).toBe(true);
      // 덧입힌 정도가 아니라 확실히 다른 소리: 기본과 닮은 정도(상관)가 낮다
      let [ab, aa, bb] = [0, 0, 0];
      for (let i = 0; i < 3200; i++) {
        ab += skin[i]! * base[i]!;
        aa += skin[i]! ** 2;
        bb += base[i]! ** 2;
      }
      expect(Math.abs(ab) / Math.sqrt(aa * bb), preset).toBeLessThan(0.7);
    }
  });
});
