/** 소리를 샘플 단위로 구울 때 같이 쓰는 도구(L1). WebAudio에 기대지 않는 순수 함수 */
import type { Rng } from '../game/rng';

/** 두드리면 우는 울림통 하나(2차 공명). tau초 만에 1/e로 줄어든다 */
export function resonate(input: Float32Array, out: Float32Array, rate: number, hz: number, tau: number, gain: number): void {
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
export function contact(buf: Float32Array, rng: Rng, rate: number, at: number, power: number): void {
  const start = Math.floor(at * rate);
  const len = Math.floor(rng.range(0.0002, 0.0006) * rate) + 1;
  for (let i = 0; i < len && start + i < buf.length; i++) buf[start + i] = buf[start + i]! + (rng.next() * 2 - 1) * power * (1 - i / len);
}

/** 모양을 정한 잡음: lp Hz 아래, hp Hz 위만 남긴다. env(0~1 진행) = 세기 */
export function noiseInto(out: Float32Array, rng: Rng, rate: number, at: number, dur: number, hp: number, lp: number, env: (t: number) => number): void {
  const start = Math.floor(at * rate);
  const len = Math.floor(dur * rate);
  const kl = 1 - Math.exp((-2 * Math.PI * lp) / rate);
  const kh = 1 - Math.exp((-2 * Math.PI * hp) / rate);
  let [a, b, c] = [0, 0, 0];
  for (let i = 0; i < len && start + i < out.length; i++) {
    a += (rng.next() * 2 - 1 - a) * kl;
    b += (a - b) * kl;
    c += (b - c) * kh;
    out[start + i] = out[start + i]! + (b - c) * env(i / rate);
  }
}

/** 눌러 단단하게 하고 가장 큰 값을 0.95로 맞춘다. 끝은 부드럽게 닫는다 */
export function finish(out: Float32Array, rate: number, drive: number, fade: number): void {
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]!));
  if (peak === 0) return;
  const top = Math.tanh(drive);
  for (let i = 0; i < out.length; i++) {
    out[i] = (Math.tanh((out[i]! / peak) * drive) / top) * 0.95 * Math.min(1, (out.length - i) / (rate * fade));
  }
}
