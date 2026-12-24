/**
 * 프라임 스킨 소리(L1): 총성·장전·처치음·에이스음을 샘플 단위로 굽는다. WebAudio에 기대지 않는 순수 함수.
 * 사용자가 준 참고 녹음에서 타격감·길이·밝기만 재어 따르고, 음정·박자·파형은 모두 새로 만든다(녹음은 쓰지 않는다).
 */
import { createRng, type Rng } from '../game/rng';
import { contact, finish, noiseInto, resonate } from './dsp';
import type { FoleyKind } from './foley';

const TAU = 2 * Math.PI;

/** 높은 음에서 순식간에 감겨 내려와 버티는 저음. 살짝 눌러 작은 스피커에서도 들리는 배음을 만든다 */
export function punch(out: Float32Array, rate: number, at: number, dur: number, from: number, to: number, fall: number, gain: number, env: (t: number) => number): void {
  const start = Math.floor(at * rate);
  const len = Math.min(out.length - start, Math.floor(dur * rate));
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / rate;
    phase += (TAU * (to + (from - to) * Math.exp(-t / fall))) / rate;
    out[start + i] = out[start + i]! + Math.tanh(Math.sin(phase) * 1.8) * gain * env(t) * Math.min(1, t / 0.0008);
  }
}

/** 한 발: '착' 하는 첫 타격 → 감겨 내려와 버티는 '둥' → 되감기는 '웝' → 낮은 여운. 거친 숨이 내내 깔린다 */
export function renderPrimeShot(rate: number, seed: number): Float32Array<ArrayBuffer> {
  const rng = createRng(seed);
  const out = new Float32Array(Math.floor(0.46 * rate));
  const j = rng.range(0.97, 1.03);
  noiseInto(out, rng, rate, 0, 0.06, 1800, 14000, (t) => 1.5 * Math.exp(-t / 0.009));
  noiseInto(out, rng, rate, 0, 0.4, 260, 2400, (t) => 0.75 * Math.exp(-t / 0.05) + 0.3 * Math.exp(-t / 0.13));
  noiseInto(out, rng, rate, 0, 0.3, 2500, 11000, (t) => 0.3 * Math.exp(-t / 0.06));
  punch(out, rate, 0, 0.2, 270 * j, 62 * j, 0.016, 1, (t) => 1 / (1 + (t / 0.088) ** 6));
  punch(out, rate, 0.012, 0.16, 330 * j, 150 * j, 0.03, 0.2, (t) => Math.exp(-t / 0.07));
  // 되감기는 소리와 노리쇠의 옅은 쇳바람
  punch(out, rate, 0.088, 0.1, 460 * j, 210 * j, 0.032, 0.26, (t) => Math.sin((Math.PI * t) / 0.1) ** 2);
  noiseInto(out, rng, rate, 0.066, 0.06, 1500, 11000, (t) => 0.22 * Math.sin((Math.PI * t) / 0.06) ** 2);
  // 가슴에 남는 여운
  punch(out, rate, 0.13, 0.17, 66 * j, 54 * j, 0.05, 0.3, (t) => Math.sin((Math.PI * t) / 0.17) ** 2);
  finish(out, rate, 1.5, 0.08);
  return out;
}

/** 짧고 단단한 쇠 부딪힘 */
function clack(out: Float32Array, rng: Rng, rate: number, at: number, power: number): void {
  const hit = new Float32Array(out.length);
  contact(hit, rng, rate, at, power * 3);
  contact(hit, rng, rate, at + 0.004, power * 1.6);
  for (const [hz, tau, g] of [[950, 0.008, 5], [1780, 0.014, 6], [2650, 0.01, 5], [4300, 0.008, 5], [6100, 0.006, 4]] as const) {
    resonate(hit, out, rate, hz * rng.range(0.97, 1.03), tau, g);
  }
}

/** 재생 음량(총성·처치음과 균형) */
export const PRIME_FOLEY_GAIN: Record<FoleyKind, number> = { magOut: 0.24, magTap: 0.3, magIn: 0.42, boltBack: 0.34, boltForward: 0.5, shell: 0.4 };

/** 가운데가 at인 봉우리(폭 width초). 부드러운 기계음의 크기를 그린다 */
const hump = (t: number, at: number, width: number): number => Math.exp(-(((t - at) / width) ** 2));

/** 장전: 거친 숨 같은 기계음이 두툼하게 이어지고 끝은 단단히 잠긴다 */
export function renderPrimeFoley(kind: FoleyKind, rate: number, seed: number): Float32Array<ArrayBuffer> {
  const rng = createRng(seed);
  const length: Record<FoleyKind, number> = { magOut: 0.42, magTap: 0.14, magIn: 0.62, boltBack: 0.2, boltForward: 0.36, shell: 0.2 };
  const out = new Float32Array(Math.floor(length[kind] * rate));
  /** 두툼한 기계음: 중간 음역(mid)과 높은 바람(high)을 따로 섞는다 */
  const breath = (dur: number, mid: number, high: number, env: (t: number) => number): void => {
    noiseInto(out, rng, rate, 0, dur, 220, 2200, (t) => mid * env(t));
    noiseInto(out, rng, rate, 0, dur, 2200, 13000, (t) => high * env(t));
  };
  if (kind === 'magOut') {
    // 걸쇠가 풀리며 '치익' 빠져나온다
    breath(0.32, 0.75, 0.62, (t) => Math.min(1, t / 0.006) * (0.42 + 0.7 * Math.exp(-t / 0.045)) * Math.min(1, Math.max(0, (0.32 - t) / 0.05)));
    noiseInto(out, rng, rate, 0, 0.09, 1200, 4500, (t) => 0.5 * Math.min(1, t / 0.004) * Math.exp(-t / 0.03));
    clack(out, rng, rate, 0.002, 0.3);
    clack(out, rng, rate, 0.155, 0.16);
    punch(out, rate, 0, 0.2, 190, 95, 0.02, 0.14, (t) => Math.exp(-t / 0.09));
    // 빠져나온 탄창의 낮은 무게
    punch(out, rate, 0.085, 0.2, 130, 80, 0.03, 0.2, (t) => Math.min(1, t / 0.012) * Math.exp(-t / 0.07));
  } else if (kind === 'magTap') {
    // 새 탄창이 입구에 '톡'
    breath(0.13, 0.5, 0.5, (t) => hump(t, 0.026, 0.014) + 0.13 * Math.exp(-t / 0.06));
    clack(out, rng, rate, 0.022, 0.6);
  } else if (kind === 'magIn') {
    // 스치며 들어가고('츠츽') → 단단히 박히고('철컥') → 낮게 차오르며 바람이 가라앉는다
    breath(0.6, 1.05, 0.58, (t) => 0.55 * hump(t, 0.045, 0.024) + 0.34 * hump(t, 0.1, 0.035) + 0.85 * hump(t, 0.176, 0.036) + 0.24 * Math.min(1, t / 0.18) * Math.exp(-Math.max(0, t - 0.18) / 0.22));
    noiseInto(out, rng, rate, 0, 0.6, 3000, 12000, (t) => 0.3 * hump(t, 0.19, 0.022) + 0.17 * hump(t, 0.29, 0.06) + 0.07 * hump(t, 0.44, 0.06));
    clack(out, rng, rate, 0.036, 0.55);
    clack(out, rng, rate, 0.15, 0.8);
    clack(out, rng, rate, 0.178, 0.45);
    punch(out, rate, 0.142, 0.42, 620, 165, 0.03, 0.17, (t) => Math.min(1, t / 0.01) * (0.65 * Math.exp(-t / 0.05) + 0.35 * Math.exp(-t / 0.2)));
  } else if (kind === 'boltBack') {
    breath(0.14, 0.9, 0.6, (t) => Math.min(1, t / 0.003) * (0.6 + 0.4 * Math.exp(-t / 0.02)) * Math.min(1, (0.14 - t) / 0.03));
    clack(out, rng, rate, 0.002, 0.55);
    punch(out, rate, 0.022, 0.12, 170, 78, 0.012, 0.36, (t) => Math.exp(-t / 0.03));
  } else if (kind === 'boltForward') {
    // 차오르다 꽉 잠기고 바로 뚝 멎는다
    breath(0.3, 0.85, 0.72, (t) => 0.34 * Math.min(1, t / 0.004) * Math.exp(-t / 0.05) + 0.8 * hump(t, 0.079, 0.031) + 0.26 * Math.min(1, t / 0.08) * Math.exp(-Math.max(0, t - 0.08) / 0.036) + 0.03 * Math.exp(-t / 0.2));
    noiseInto(out, rng, rate, 0, 0.14, 1500, 6000, (t) => 0.34 * Math.exp(-t / 0.014) + 0.45 * hump(t, 0.08, 0.022));
    noiseInto(out, rng, rate, 0.08, 0.2, 200, 900, (t) => 0.2 * Math.min(1, t / 0.01) * Math.exp(-t / 0.07));
    clack(out, rng, rate, 0.05, 0.6);
    clack(out, rng, rate, 0.07, 1);
    punch(out, rate, 0.062, 0.24, 240, 62, 0.012, 0.36, (t) => 0.8 * Math.exp(-t / 0.03) + 0.2 * Math.exp(-t / 0.1));
  } else {
    clack(out, rng, rate, 0, 0.6);
    clack(out, rng, rate, 0.06, 0.9);
  }
  finish(out, rate, 1.4, 0.04);
  return out;
}

/** 1~5킬 뿌리음과 에이스의 두 뿌리음(Hz) */
const KILL_NOTES = [98, 110, 130.81, 146.83, 164.81] as const;
const ACE_NOTES = [146.83, 196] as const;

/** 울림: 뿌리음의 배음들이 저마다 조금씩 일렁이며 어두워진다 */
function choir(out: Float32Array, rng: Rng, rate: number, at: number, dur: number, note: number, gain: number, env: (t: number) => number): void {
  const start = Math.floor(at * rate);
  const len = Math.min(out.length - start, Math.floor(dur * rate));
  for (const [mul, g] of [[1, 1], [1.5, 0.32], [2, 0.6], [3, 0.36], [4, 0.26], [6, 0.17], [8, 0.13], [12, 0.07]] as const) {
    const step = (TAU * note * mul) / rate;
    const wob = TAU * rng.range(3, 7);
    const [p0, p1] = [rng.range(0, TAU), rng.range(0, TAU)];
    let [vol, next] = [0, 0];
    for (let i = 0; i < len; i++) {
      // 크기는 32표본마다 정하고 그 사이는 곧게 잇는다(굽는 시간을 줄이게)
      if (i % 32 === 0) {
        const t = (i + 32) / rate;
        next = g * gain * Math.max(0, env(t)) * Math.exp((-t * mul) / 5) * (0.75 + 0.25 * Math.sin(wob * t + p1));
      }
      vol += (next - vol) / (32 - (i % 32));
      out[start + i] = out[start + i]! + Math.sin(step * i + p0) * vol;
    }
  }
}

/** 처치 타격: 높은 데서 꽂히는 '쫩' + 가슴을 누르는 '쿵' + 터지는 바람 */
function slam(out: Float32Array, rng: Rng, rate: number, at: number, power: number): void {
  punch(out, rate, at, 0.09, 3000, 95, 0.0095, 0.9 * power, (t) => Math.exp(-t / 0.035));
  punch(out, rate, at + 0.02, 0.6, 150, 47, 0.05, 1.05 * power, (t) => Math.exp(-((t / 0.24) ** 1.6)));
  noiseInto(out, rng, rate, at, 0.12, 900, 9000, (t) => 1.3 * power * Math.min(1, t / 0.006) * Math.exp(-t / 0.022));
}

/** 처치음. n = 1~5 */
export function renderPrimeKill(n: number, rate: number): Float32Array<ArrayBuffer> {
  const rng = createRng(5200 + n);
  const out = new Float32Array(Math.floor(1.5 * rate));
  const note = KILL_NOTES[Math.max(1, Math.min(5, n)) - 1]!;
  const body = (t: number): number => Math.exp(-((t / 0.36) ** 1.4));
  slam(out, rng, rate, 0, 1);
  // 바람은 킬이 쌓일수록 조금씩 밝아진다
  const air = 1 + (n - 1) * 0.1;
  noiseInto(out, rng, rate, 0, 1.4, 700, 5200 * air, (t) => 0.62 * air * Math.exp(-((t / 0.3) ** 1.5)) * Math.min(1, t / 0.02));
  noiseInto(out, rng, rate, 0, 1.4, 900, 3000, (t) => 0.4 * air * Math.exp(-t / 0.24) * Math.min(1, t / 0.02));
  noiseInto(out, rng, rate, 0, 0.9, 200, 900, (t) => 0.7 * body(t) * Math.min(1, t / 0.02));
  choir(out, rng, rate, 0.02, 1.45, note, 0.34, (t) => Math.min(1, t / 0.02) * Math.exp(-((t / 0.48) ** 1.3)));
  finish(out, rate, 1.6, 0.15);
  return out;
}

/** 에이스 타격 시각(초) */
const ACE_HITS = [0, 0.26, 0.52, 0.84] as const;

/** 에이스음: 몰아치는 네 번의 타격 → 꽉 찬 포효 → 위로 옮겨 가 길게 스러진다 */
export function renderPrimeAce(rate: number): Float32Array<ArrayBuffer> {
  const rng = createRng(5299);
  const out = new Float32Array(Math.floor(3.9 * rate));
  ACE_HITS.forEach((at, i) => slam(out, rng, rate, at, [1, 0.6, 0.7, 1.1][i]!));
  const roar = (t: number): number => Math.min(1, 0.55 + t * 0.6) * (t < 0.95 ? 1 : Math.exp(-(((t - 0.95) / 1.25) ** 1.4)));
  noiseInto(out, rng, rate, 0, 3.8, 900, 4200, (t) => 0.72 * roar(t));
  noiseInto(out, rng, rate, 0.3, 1.8, 4000, 13000, (t) => 0.34 * Math.sin((Math.PI * Math.min(t, 1.8)) / 1.8) ** 2);
  noiseInto(out, rng, rate, 0, 3.8, 120, 800, (t) => 0.8 * roar(t) * Math.min(1, t / 0.02));
  choir(out, rng, rate, 0.02, 1.3, ACE_NOTES[0], 0.45, (t) => Math.min(1, t / 0.02) * Math.min(1, (1.28 - t) / 0.4));
  choir(out, rng, rate, 0.84, 3, ACE_NOTES[1], 0.42, (t) => Math.min(1, t / 0.05) * Math.exp(-((t / 1.7) ** 1.8)));
  choir(out, rng, rate, 0.84, 3, ACE_NOTES[1] / 2, 0.36, (t) => Math.min(1, t / 0.05) * Math.exp(-((t / 1.5) ** 1.8)));
  finish(out, rate, 1.8, 0.4);
  return out;
}
