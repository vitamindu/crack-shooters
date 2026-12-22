/**
 * 총 만지는 소리(L1): 탄창·노리쇠·펌프·탄. 총성처럼 샘플 단위로 미리 구워 재생한다.
 * '철컥' = 쇠가 맑게 부딪는 '철' → 짧은 정적 → 둔탁하게 잠기는 '컥'. 두 타격만 또렷하게 남긴다.
 * (사용자 의견: 또렷한 음을 얹으면 효과음 같고, 긁힘을 넣으면 거슬린다. 둘 다 넣지 말 것)
 */
import { createRng, type Rng } from '../game/rng';

export type FoleyKind = 'magOut' | 'magIn' | 'boltBack' | 'boltForward' | 'shell';

/** 타격: 때(초), '철'의 세기, '컥'의 세기, 손에 실리는 무게 */
type Knock = readonly [number, number, number, number];

interface FoleyDef {
  length: number;
  knocks: readonly Knock[];
  gain: number;
}

export const FOLEY: Record<FoleyKind, FoleyDef> = {
  // 멈치 '착' → 탄창이 빠지며 '탁'
  magOut: { length: 0.26, knocks: [[0, 0.5, 0.25, 0.1], [0.095, 0.2, 0.7, 0.5]], gain: 0.5 },
  // 탄창이 박히며 '철' → 멈치가 잠기며 '컥'
  magIn: { length: 0.32, knocks: [[0.02, 1.25, 0.35, 0.6], [0.098, 0.3, 1, 1]], gain: 0.72 },
  // 노리쇠를 당겨 끝에 닿는 '철'
  boltBack: { length: 0.24, knocks: [[0.05, 1, 0.3, 0.35]], gain: 0.62 },
  // 튀어 나가 잠기는 '컥'
  boltForward: { length: 0.26, knocks: [[0.03, 0.3, 1.1, 1]], gain: 0.78 },
  // 탄이 걸림쇠를 넘는 '찰칵'
  shell: { length: 0.22, knocks: [[0, 0.25, 0.5, 0.4], [0.062, 0.7, 0.55, 0.3]], gain: 0.55 },
};

/** 두드리면 우는 울림통 하나(2차 공명). tau초 만에 1/e로 줄어든다 */
function resonate(input: Float32Array, out: Float32Array, rate: number, hz: number, tau: number, gain: number): void {
  const r = Math.exp(-1 / (tau * rate));
  const a1 = 2 * r * Math.cos((2 * Math.PI * hz) / rate);
  const a2 = -r * r;
  const g = gain * (1 - r) * 2;
  let [y1, y2] = [0, 0];
  for (let i = 0; i < input.length; i++) {
    const y = input[i]! * g + a1 * y1 + a2 * y2;
    y2 = y1;
    y1 = y;
    out[i] = out[i]! + y;
  }
}

/** 0.2~0.6ms짜리 거친 접촉 하나 */
function contact(buf: Float32Array, rng: Rng, rate: number, at: number, power: number): void {
  const start = Math.floor(at * rate);
  const len = Math.floor(rng.range(0.0002, 0.0006) * rate) + 1;
  for (let i = 0; i < len && start + i < buf.length; i++) buf[start + i] = buf[start + i]! + (rng.next() * 2 - 1) * power * (1 - i / len);
}

export function renderFoley(kind: FoleyKind, rate: number, seed: number): Float32Array<ArrayBuffer> {
  const def = FOLEY[kind];
  const rng = createRng(seed);
  const n = Math.floor(def.length * rate);
  /** 맑게 우는 쇠('철'), 바로 죽는 쇠('컥'), 총 몸통에 실리는 힘 */
  const ring = new Float32Array(n);
  const lock = new Float32Array(n);
  const body = new Float32Array(n);
  for (const [at, clear, dull, weight] of def.knocks) {
    contact(ring, rng, rate, at, clear * 2.4);
    contact(lock, rng, rate, at, dull * 2.4);
    contact(body, rng, rate, at, weight * 3);
    // 쇠는 한두 번 되튄다. 많거나 길게 끌면 긁는 소리가 되므로 4ms 안에 끝낸다
    contact(ring, rng, rate, at + rng.range(0.0012, 0.002), clear * 0.9);
    contact(lock, rng, rate, at + rng.range(0.0025, 0.004), dull * 0.7);
  }
  const out = new Float32Array(n);
  /** lo~hi Hz에 count개를 흩뿌린 울림통 묶음 */
  const bank = (input: Float32Array, count: number, lo: number, hi: number, tau0: number, tau1: number, gain: number): void => {
    for (let m = 0; m < count; m++) {
      const hz = lo * (hi / lo) ** ((m + rng.next()) / count);
      resonate(input, out, rate, hz, rng.range(tau0, tau1) * Math.sqrt(lo / hz), rng.range(0.6, 1.2) * gain * Math.sin((2 * Math.PI * hz) / rate) ** 0.8);
    }
  };
  bank(ring, 14, 1500, 7000, 0.01, 0.017, 9);
  bank(lock, 16, 650, 3600, 0.005, 0.009, 7);
  for (const [hz, tau, g] of [[170, 0.01, 1.6], [300, 0.008, 1.9], [480, 0.007, 2.2]] as const) resonate(body, out, rate, hz * rng.range(0.95, 1.05), tau, g);
  // 손 가까이의 작은 공간감(마른 전자음처럼 들리지 않게)
  const dry = out.slice();
  for (const [d, a] of [[0.0073, 0.12], [0.0141, 0.07], [0.0252, 0.04]] as const) {
    const lag = Math.floor(d * rate);
    let lp = 0;
    for (let i = lag; i < n; i++) {
      lp += (dry[i - lag]! - lp) * 0.4;
      out[i] = out[i]! + lp * a;
    }
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]!));
  const k = peak > 0 ? 1.6 / peak : 0;
  let top = 0;
  for (let i = 0; i < n; i++) {
    out[i] = Math.tanh(out[i]! * k) * Math.min(1, (n - i) / (rate * 0.02));
    top = Math.max(top, Math.abs(out[i]!));
  }
  if (top > 0) for (let i = 0; i < n; i++) out[i] = out[i]! * (0.95 / top);
  return out;
}
