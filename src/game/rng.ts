/**
 * 시드 기반 난수(mulberry32). src/game/ 안에서는 Math.random을 쓰지 않고 이것만 쓴다.
 * 같은 시드 → 같은 수열이므로 서버와 클라이언트가 같은 결과를 낸다.
 */
export interface Rng {
  /** [0, 1) 실수 */
  next(): number;
  /** [min, max) 실수 */
  range(min: number, max: number): number;
  /** [0, n) 정수 */
  int(n: number): number;
  /** 현재 내부 상태(스냅샷 저장·복원용) */
  state(): number;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (n) => Math.floor(next() * n),
    state: () => s,
  };
}
