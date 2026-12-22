import { describe, expect, it } from 'vitest';
import { renderImpact, type ImpactKind } from '../../../src/audio/impacts';

const RATE = 32000;
const KINDS: ImpactKind[] = ['body', 'head', 'swing', 'stab', 'explosion', 'step'];
const energy = (x: Float32Array, from: number, to: number): number => {
  let s = 0;
  for (let i = Math.floor(from * RATE); i < Math.min(x.length, to * RATE); i++) s += x[i]! ** 2;
  return s;
};
/** 이웃 샘플 차이의 비율: 클수록 밝은(높은) 소리 */
const brightness = (x: Float32Array): number => {
  let d = 0;
  for (let i = 1; i < x.length; i++) d += (x[i]! - x[i - 1]!) ** 2;
  return d / energy(x, 0, 9);
};

describe('명중·칼·폭발·발소리 굽기(L1)', () => {
  it('찢어지지 않고 끝이 조용히 닫힌다', () => {
    for (const k of KINDS) {
      const x = renderImpact(k, RATE, 901);
      expect(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.951), k).toBe(true);
      expect(Math.abs(x[x.length - 1]!), k).toBeLessThan(0.01);
    }
  });

  it('머리 명중은 몸 명중보다 훨씬 날카로워 귀로 구분된다', () => {
    expect(brightness(renderImpact('head', RATE, 901))).toBeGreaterThan(brightness(renderImpact('body', RATE, 901)) * 2);
  });

  it('명중음은 짧고(연사에 뭉개지지 않게) 폭발은 여운이 길다', () => {
    for (const k of ['body', 'head'] as const) {
      const x = renderImpact(k, RATE, 901);
      expect(energy(x, 0, 0.08) / energy(x, 0, 9), k).toBeGreaterThan(0.95);
    }
    expect(energy(renderImpact('explosion', RATE, 901), 0.4, 3)).toBeGreaterThan(1);
  });

  it('같은 씨앗이면 같고, 다른 씨앗이면 다르다(발소리가 되풀이되지 않게)', () => {
    expect(renderImpact('step', RATE, 901)).toEqual(renderImpact('step', RATE, 901));
    expect(renderImpact('step', RATE, 901)).not.toEqual(renderImpact('step', RATE, 978));
  });
});
