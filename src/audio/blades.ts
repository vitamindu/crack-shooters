/**
 * 칼바람(§P-1 PU-4) 던지는 소리(L1): 화약 소리 없이 칼날이 바람을 가르는 '쉭'.
 * 하나면 '쉭', 한꺼번에 던지면 높이가 조금씩 다른 '쉭'이 잇달아 '쉭쉭쉭' 난다(사용자).
 */
import { createRng, type Rng } from '../game/rng';
import { finish } from './dsp';

const TAU = 2 * Math.PI;
/** 잇달아 날 때 사이(초) */
const GAP = 0.082;

/** 쉭: 좁은 바람 소리가 높이 솟았다가 내려가며 멀어진다. 끝에 얇은 쇳소리가 스친다 */
function swish(out: Float32Array, rng: Rng, rate: number, at: number, pitch: number, power: number, first: boolean, fade: number): void {
  const start = Math.floor(at * rate);
  const len = Math.min(out.length - start, Math.floor(0.24 * rate));
  let [low, band, low2, band2, f, f2] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < len; i++) {
    const t = i / rate;
    if (i % 8 === 0) {
      const hz = pitch * (1900 + 3300 * Math.exp(-(((t - 0.03) / 0.05) ** 2)));
      f = 2 * Math.sin((Math.PI * Math.min(hz, rate / 6.5)) / rate);
      f2 = 2 * Math.sin((Math.PI * Math.min(hz * 0.45, rate / 6.5)) / rate);
    }
    const w = rng.next() * 2 - 1;
    low += f * band;
    band += f * (w - low - 0.55 * band);
    low2 += f2 * band2;
    band2 += f2 * (w - low2 - 0.8 * band2);
    const env = t < 0.024 ? (first ? 0.35 + 0.65 * (t / 0.024) : (t / 0.024) ** 1.6) : Math.exp(-(((t - 0.024) / fade) ** 1.3));
    const steel = (Math.sin(TAU * 5230 * pitch * t) + 0.7 * Math.sin(TAU * 7410 * pitch * t)) * 0.07 * Math.exp(-t / 0.045);
    out[start + i] = out[start + i]! + ((band + band2 * 0.7) * env * Math.min(1, t / 0.002) + steel) * power;
  }
}

export function renderBladeThrow(count: number, rate: number, seed: number): Float32Array<ArrayBuffer> {
  const rng = createRng(seed);
  const out = new Float32Array(Math.floor((0.3 + (count - 1) * GAP) * rate));
  for (let i = 0; i < count; i++) swish(out, rng, rate, i * GAP * (i === 0 ? 1 : rng.range(0.93, 1.07)), rng.range(0.86, 1.16), 1 - i * 0.06, i === 0, count > 1 ? 0.03 : 0.062);
  finish(out, rate, 1.5, 0.04);
  return out;
}
