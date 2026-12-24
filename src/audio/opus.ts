/**
 * 명품(§P-1 PU-5) 총성(L1): 다른 총과 한 번에 구별되게 전용으로 굽는다. 모두 직접 만든 파형이다.
 * 날카로운 '쩍' → 짧은 '쿵' → 레이저처럼 떨리며 내려가는 '지잉—'(소리의 중심, 사용자 의견) → 세 번 되돌아오며 사라진다.
 */
import { createRng } from '../game/rng';
import { finish, noiseInto } from './dsp';
import { punch } from './prime';

const TAU = 2 * Math.PI;

/** 끝에 옅게 남는 금판의 울림: [높이(Hz), 사그라지는 시간(초), 세기] */
const PLATE = [[1411, 0.3, 0.08], [1419, 0.3, 0.07], [2217, 0.22, 0.06], [3136, 0.15, 0.05]] as const;

/**
 * 지잉: 살짝 어긋난 톱니파 셋이 부딪혀 떨리고, 공명 필터가 높은 데서 닫히며 내려온다.
 * 음은 순식간에 떨어진 뒤 낮게 버티다 마지막에 한 번 더 처진다.
 */
function beam(out: Float32Array, rate: number, at: number, dur: number, tune: number, gain: number): void {
  const start = Math.floor(at * rate);
  const len = Math.min(out.length - start, Math.floor(dur * rate));
  const phase = [0, 0.37, 0.71];
  let [low, band, f] = [0, 0, 0];
  for (let i = 0; i < len; i++) {
    const t = i / rate;
    const note = tune * (174 + 1500 * Math.exp(-t / 0.022) + 120 * Math.exp(-t / 0.16) - 34 * Math.min(1, t / dur));
    let raw = 0;
    for (const [k, mul] of [1, 1.013, 2.006].entries()) {
      phase[k] = (phase[k]! + (note * mul) / rate) % 1;
      raw += (phase[k]! * 2 - 1) * (k === 2 ? 0.5 : 0.8);
    }
    // 필터 자리도 함께 떨려 '지지징' 하고 전기가 흐르는 듯 들린다
    if (i % 8 === 0) {
      const buzz = 1 + 0.28 * Math.sin(TAU * 31 * t) * Math.min(1, t / 0.05);
      f = 2 * Math.sin((Math.PI * Math.min(5200, (900 + 4600 * Math.exp(-t / 0.34)) * buzz)) / rate);
    }
    low += f * band;
    band += f * (raw - low - 0.3 * band);
    const env = Math.min(1, t / 0.004) * Math.exp(-((t / 0.55) ** 1.4)) * Math.min(1, (dur - t) / 0.05);
    const shake = 0.78 + 0.22 * Math.sin(TAU * 62 * t);
    out[start + i] = out[start + i]! + Math.tanh((band * 0.8 + low * 0.45) * 1.3) * env * shake * gain;
  }
}

/** 되돌아오는 소리: [늦는 시간(초), 세기] */
const RETURNS = [[0.11, 0.26], [0.235, 0.17], [0.39, 0.1]] as const;

export function renderOpusShot(rate: number, seed: number): Float32Array<ArrayBuffer> {
  const rng = createRng(seed);
  const n = Math.floor(1.9 * rate);
  const dry = new Float32Array(n);
  const j = rng.range(0.99, 1.01);
  // 쩍: 두 번 겹친 아주 짧은 파열
  noiseInto(dry, rng, rate, 0, 0.05, 2200, 14500, (t) => 5.5 * Math.exp(-t / 0.0075) + 0.9 * Math.exp(-t / 0.05));
  noiseInto(dry, rng, rate, 0.013, 0.05, 1500, 9000, (t) => 3 * Math.exp(-t / 0.011));
  // 쿵: 폭압과 감겨 내려오는 저음
  noiseInto(dry, rng, rate, 0, 0.5, 200, 3200, (t) => 1.4 * Math.exp(-t / 0.045) + 0.24 * Math.exp(-t / 0.16));
  punch(dry, rate, 0, 0.42, 340 * j, 48 * j, 0.018, 0.62, (t) => Math.exp(-((t / 0.17) ** 1.7)));
  // 지잉
  beam(dry, rate, 0.006, 1.3, j, 1.75);
  // 금판의 여운
  for (const [hz, tau, g] of PLATE) {
    const step = (TAU * hz * j) / rate;
    const p0 = rng.range(0, TAU);
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      dry[i] = dry[i]! + Math.sin(step * i + p0) * g * 2.3 * Math.min(1, t / 0.006) * Math.exp(-t / tau);
    }
  }
  // 넓은 곳의 여운: 어두워지며 사라진다
  noiseInto(dry, rng, rate, 0.03, 1.8, 220, 2600, (t) => 0.2 * Math.min(1, t / 0.04) * Math.exp(-t / 0.5));
  const out = new Float32Array(dry);
  for (const [at, g] of RETURNS) {
    const lag = Math.floor(at * rate);
    let soft = 0;
    for (let i = lag; i < n; i++) {
      soft += (dry[i - lag]! - soft) * 0.35;
      out[i] = out[i]! + soft * g;
    }
  }
  finish(out, rate, 1.9, 0.25);
  return out;
}
