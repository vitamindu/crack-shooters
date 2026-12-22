import { describe, expect, it } from 'vitest';
import { renderImpact, type ImpactKind } from '../../../src/audio/impacts';

const RATE = 32000;
const KINDS: ImpactKind[] = ['body', 'head', 'swing', 'stab', 'explosion', 'step'];
const energy = (x: Float32Array, from: number, to: number): number => {
  let s = 0;
  for (let i = Math.floor(from * RATE); i < Math.min(x.length, to * RATE); i++) s += x[i]! ** 2;
  return s;
};
describe('명중·칼·폭발·발소리 굽기(L1)', () => {
  it('찢어지지 않고 끝이 조용히 닫힌다', () => {
    for (const k of KINDS) {
      const x = renderImpact(k, RATE, 901);
      expect(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.951), k).toBe(true);
      expect(Math.abs(x[x.length - 1]!), k).toBeLessThan(0.01);
    }
  });

  it('머리 명중만 쇠판처럼 울려서 몸 명중과 귀로 구분된다', () => {
    const ringing = (k: ImpactKind): number => energy(renderImpact(k, RATE, 901), 0.08, 0.3) / energy(renderImpact(k, RATE, 901), 0, 9);
    expect(ringing('head')).toBeGreaterThan(ringing('body') * 5);
  });

  it('몸 명중은 짧고, 머리 명중은 팅 울리되 1초 안에 사라지고, 폭발은 여운이 길다', () => {
    const body = renderImpact('body', RATE, 901);
    expect(energy(body, 0, 0.08) / energy(body, 0, 9)).toBeGreaterThan(0.95);
    const head = renderImpact('head', RATE, 901);
    expect(energy(head, 0.08, 0.3) / energy(head, 0, 9)).toBeGreaterThan(0.1);
    expect(energy(head, 0.5, 9) / energy(head, 0, 9)).toBeLessThan(0.01);
    expect(energy(renderImpact('explosion', RATE, 901), 0.4, 3)).toBeGreaterThan(1);
  });

  it('같은 씨앗이면 같고, 다른 씨앗이면 다르다(발소리가 되풀이되지 않게)', () => {
    expect(renderImpact('step', RATE, 901)).toEqual(renderImpact('step', RATE, 901));
    expect(renderImpact('step', RATE, 901)).not.toEqual(renderImpact('step', RATE, 978));
  });
});
