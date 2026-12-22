/**
 * 맞고 터지고 밟는 소리(L1): 명중·칼·수류탄·발소리. 총성처럼 미리 구워 재생한다.
 * 또렷한 음('띵')도, 길게 긁는 소리도 넣지 않는다(사용자 의견).
 * 예외는 머리 명중 하나: 사용자가 '프라이팬에 총알이 튕기는 팅'을 골랐다.
 */
import { createRng } from '../game/rng';
import { contact, finish, noiseInto, resonate } from './dsp';

export type ImpactKind = 'body' | 'head' | 'swing' | 'stab' | 'explosion' | 'step';

const LENGTH: Record<ImpactKind, number> = { body: 0.2, head: 0.75, swing: 0.26, stab: 0.26, explosion: 2.6, step: 0.2 };

/** 프라이팬: 바탕 높이(Hz)와 [배율, 세기, 남는 시간(초)]. 배율이 정수가 아니라서 종·악기가 아닌 쇠판으로 들린다 */
const PAN_HZ = 490;
const PAN_MODES = [
  [1, 0.75, 0.12], [1.73, 1, 0.145], [2.41, 0.8, 0.12], [3.37, 0.5, 0.08], [4.58, 0.32, 0.055], [6.13, 0.2, 0.035], [7.9, 0.12, 0.02],
] as const;

export function renderImpact(kind: ImpactKind, rate: number, seed: number): Float32Array<ArrayBuffer> {
  const rng = createRng(seed);
  const n = Math.floor(LENGTH[kind] * rate);
  const out = new Float32Array(n);
  const hitForce = new Float32Array(n);
  const vary = rng.range(0.94, 1.06);
  const fall = (tau: number, rise = 0.0005) => (t: number): number => Math.min(1, t / rise) * Math.exp(-t / tau);
  /** 여러 높이가 짧게 우는 단단한 물체 */
  const hard = (count: number, lo: number, hi: number, tau: number, gain: number): void => {
    for (let m = 0; m < count; m++) {
      const hz = lo * (hi / lo) ** ((m + rng.next()) / count);
      resonate(hitForce, out, rate, hz, tau * rng.range(0.7, 1.3) * Math.sqrt(lo / hz), gain * rng.range(0.6, 1.2) * Math.sin((2 * Math.PI * hz) / rate) ** 0.8);
    }
  };
  switch (kind) {
    case 'body':
      // '퍽': 옷과 살이 눌리는 짧은 타격 + 속에서 울리는 묵직함
      noiseInto(out, rng, rate, 0, 0.05, 500, 3200 * vary, (t) => 2.2 * fall(0.009)(t));
      noiseInto(out, rng, rate, 0, 0.12, 90, 620 * vary, (t) => 5.5 * fall(0.024, 0.002)(t));
      contact(hitForce, rng, rate, 0, 3);
      for (const [hz, tau, g] of [[118, 0.02, 0.5], [205, 0.015, 0.6]] as const) resonate(hitForce, out, rate, hz * vary, tau, g);
      finish(out, rate, 1.8, 0.03);
      break;
    case 'head':
      // '팅!': 총알이 무쇠 프라이팬을 때리고 튕겨 나간다. 날카로운 타격 → 배음이 어긋난 쇠판 울림
      // 판의 각 울림은 거의 같은 높이 둘이 겹쳐 '이잉' 하고 떨리며, 높을수록 먼저 죽는다
      for (const [ratio, level, tau] of PAN_MODES) {
        const hz = PAN_HZ * ratio * vary ** 0.4;
        for (const [detune, share] of [[1, 0.65], [1 + rng.range(0.002, 0.005), 0.35]] as const) {
          const w = (2 * Math.PI * hz * detune) / rate;
          const ph = rng.next() * 2 * Math.PI;
          for (let i = 0; i < n; i++) {
            const t = i / rate;
            out[i] = out[i]! + Math.sin(w * i + ph) * level * share * Math.min(1, t / 0.0004) * Math.exp(-t / tau);
          }
        }
      }
      noiseInto(out, rng, rate, 0, 0.03, 1200, 4500, (t) => 3.5 * fall(0.0035, 0.0002)(t));
      noiseInto(out, rng, rate, 0, 0.06, 200, 1100, (t) => 5 * fall(0.01, 0.0005)(t));
      finish(out, rate, 1.6, 0.08);
      break;
    case 'swing': {
      // '휙': 칼날이 공기를 가르며 다가왔다 지나감(가운데서 가장 밝고 세다)
      let [low, band] = [0, 0];
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const hump = Math.exp(-(((u - 0.42) / 0.17) ** 2));
        const f = 2 * Math.sin((Math.PI * (420 + 1900 * hump) * vary) / rate);
        low += f * band;
        band += f * (rng.next() * 2 - 1 - low - 0.75 * band);
        out[i] = band * hump * hump;
      }
      finish(out, rate, 1.2, 0.03);
      break;
    }
    case 'stab':
      // '푹': 얇게 파고드는 소리에 이어 손잡이까지 박히는 묵직함
      noiseInto(out, rng, rate, 0, 0.05, 1500, 6500, (t) => 1.3 * fall(0.012, 0.004)(t));
      noiseInto(out, rng, rate, 0.022, 0.14, 80, 750 * vary, (t) => 6.5 * fall(0.03, 0.003)(t));
      contact(hitForce, rng, rate, 0.022, 3);
      for (const [hz, tau, g] of [[95, 0.028, 0.6], [170, 0.02, 0.6]] as const) resonate(hitForce, out, rate, hz * vary, tau, g);
      finish(out, rate, 1.8, 0.04);
      break;
    case 'explosion': {
      // 찢어지는 첫 파열 → 땅이 울리는 폭압 → 멀어지는 우르릉 + 떨어지는 파편
      noiseInto(out, rng, rate, 0, 0.06, 900, 12000, (t) => 2.6 * fall(0.011, 0.0002)(t));
      noiseInto(out, rng, rate, 0, 0.7, 60, 2600, (t) => 5 * fall(0.1, 0.001)(t));
      noiseInto(out, rng, rate, 0, 1.4, 25, 380, (t) => 11 * fall(0.24, 0.004)(t));
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / rate;
        phase += (2 * Math.PI * (30 + 75 * Math.exp(-t / 0.05))) / rate;
        out[i] = out[i]! + Math.sin(phase) * 1.1 * fall(0.2, 0.002)(t);
      }
      // 폭압을 먼저 찌그러뜨려 크게 만든 뒤 여운을 얹는다
      finish(out, rate, 4.5, 0.4);
      const wobble = [rng.range(5, 7), rng.range(11, 14)] as const;
      noiseInto(out, rng, rate, 0.05, 2.5, 40, 520, (t) => 1.5 * fall(0.55, 0.06)(t) * (1 + 0.35 * Math.sin(t * wobble[0]) * Math.sin(t * wobble[1])));
      noiseInto(out, rng, rate, 0.02, 1.2, 500, 2600, (t) => 0.55 * fall(0.24, 0.02)(t));
      for (let t = 0.28; t < 1.5; t += rng.range(0.02, 0.13)) contact(hitForce, rng, rate, t, rng.next() * 1.5 * Math.exp(-(t - 0.28) / 0.45));
      hard(12, 700, 4200, 0.007, 1.3);
      finish(out, rate, 1.3, 0.4);
      break;
    }
    case 'step':
      // 군화: 뒤꿈치 '툭' 뒤에 앞꿈치가 작게 닿는다
      contact(hitForce, rng, rate, 0, 2.4);
      contact(hitForce, rng, rate, rng.range(0.052, 0.07), 1);
      for (const [hz, tau, g] of [[105, 0.016, 1.5], [190, 0.012, 1.7], [340, 0.008, 1.5]] as const) resonate(hitForce, out, rate, hz * vary, tau, g);
      hard(8, 700, 2600, 0.004, 1.6);
      noiseInto(out, rng, rate, 0, 0.05, 150, 1500 * vary, (t) => 1.7 * fall(0.011, 0.001)(t));
      noiseInto(out, rng, rate, 0.055, 0.06, 300, 2200 * vary, (t) => 0.55 * fall(0.014, 0.004)(t));
      finish(out, rate, 1.3, 0.03);
      break;
  }
  return out;
}
