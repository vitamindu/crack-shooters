/**
 * GANGDU의 머리: 가운데 가르마로 갈라 이마 양옆으로 내린 머리, 곧은 눈매, 도톰한 입술, 갸름한 턱(§P). 도구는 face-kit.ts.
 */
import type * as THREE from 'three';
import { Faces, HeadShape, ears, goggles, mole, neck, shadeOf, skull, v3, type P2, type V } from './face-kit';

/** 얼굴 단위 → m(머리숱이 있어 조금 작게) */
const SCALE = 0.09;

const shape = new HeadShape([
  [0, 0.34, 0.66, -0.1], [0.1, 0.55, 0.82, 0.12], [0.34, 0.75, 0.91, 0.4], [0.7, 0.89, 0.94, 0.66], [1.1, 0.98, 0.95, 0.88],
  [1.5, 1, 0.93, 1], [1.95, 1, 0.95, 1.08], [2.4, 0.97, 0.93, 1.08], [2.8, 0.86, 0.8, 0.98], [3.08, 0.56, 0.46, 0.7], [3.18, 0.02, 0.02, 0.02],
]);
/** 머리카락 겉면: 옆과 위에 숱이 많다 */
const volume = new HeadShape([
  [0.8, 0.96, 0.95, 0.92], [1.3, 1.03, 1, 1.08], [1.75, 1.14, 1.05, 1.18], [2.15, 1.24, 1.1, 1.25], [2.55, 1.25, 1.15, 1.26],
  [2.95, 1.13, 1.05, 1.16], [3.25, 0.87, 0.8, 0.9], [3.44, 0.52, 0.46, 0.55], [3.52, 0.05, 0.05, 0.05],
]);
/** 고글을 거는 목둘레 */
const collar = new HeadShape([[-1, 0.95, 1.02, 0.8], [0.2, 0.72, 0.92, 0.62]]);
const face = (x: number, y: number, g = 0): V => shape.face(x, y, g);
const shade = shadeOf(0xdca982);
const HAIR = [0x19191d, 0x2d2d35, 0x212127] as const;

function nose(f: Faces): void {
  const bridge = face(0, 1.84);
  const low = face(0, 1.5, 0.09);
  const tip = v3(0, 1.21, 1.19);
  const under = face(0, 1.035, 0.02);
  for (const s of [-1, 1]) {
    const side = face(s * 0.12, 1.66);
    const wingTop = face(s * 0.19, 1.34, 0.01);
    const ballTop = v3(s * 0.08, 1.31, 1.13);
    const ball = v3(s * 0.12, 1.17, 1.15);
    const wing = v3(s * 0.225, 1.16, 1.03);
    const wingOut = face(s * 0.275, 1.12);
    const base = face(s * 0.21, 1.04, 0.01);
    f.tri(shade(0.025), bridge, side, low);
    f.tri(shade(-0.015), side, wingTop, low);
    f.tri(shade(0.01), low, wingTop, ballTop);
    f.tri(shade(0.045), low, ballTop, tip);
    f.tri(shade(0.03), ballTop, ball, tip);
    f.tri(shade(0), ballTop, wingTop, wing);
    f.tri(shade(0.005), ballTop, wing, ball);
    f.tri(shade(-0.03), wingTop, wingOut, wing);
    f.tri(shade(-0.07), wing, wingOut, base);
    f.tri(shade(-0.07), ball, wing, base);
    f.tri(shade(-0.07), ball, base, under);
    f.tri(shade(-0.05), tip, ball, under);
    const nz = (x: number, y: number): V => v3(s * x, y, 1.02 + (y - 1.05) * 0.95 + 0.045);
    f.fan(0x5d3324, [nz(0.065, 1.075), nz(0.105, 1.105), nz(0.16, 1.11), nz(0.185, 1.085), nz(0.14, 1.065)]);
  }
}

/** 곧고 또렷한 눈: 눈동자가 가운데 있고 양옆에 흰자가 보인다. 얕은 쌍꺼풀 선 */
function eyes(f: Faces): void {
  const Y = 1.68;
  const up: P2 = [[0.26, -0.02], [0.32, 0.026], [0.4, 0.058], [0.49, 0.062], [0.58, 0.042], [0.68, 0]];
  const dn: P2 = [[0.26, -0.02], [0.33, -0.036], [0.41, -0.046], [0.5, -0.045], [0.59, -0.03], [0.68, 0]];
  const lash = [0.004, 0.016, 0.022, 0.024, 0.026, 0.014];
  const top = up.map(([x, y], k) => [x, y + lash[k]!] as const);
  const fold: P2 = [[0.25, 0.03], [0.32, 0.075], [0.41, 0.108], [0.5, 0.112], [0.6, 0.09], [0.71, 0.035]];
  const lid: P2 = [[0.2, 0.17], [0.3, 0.2], [0.41, 0.22], [0.52, 0.215], [0.64, 0.2], [0.77, 0.12]];
  const bag: P2 = [[0.25, -0.05], [0.33, -0.09], [0.42, -0.11], [0.52, -0.105], [0.61, -0.08], [0.69, -0.03]];
  for (const s of [-1, 1]) {
    const on = (l: P2, g: number): V[] => l.map(([x, y]) => face(s * x, Y + y, g));
    f.strip(0xd9c6ba, on(dn, 0.03), on(up, 0.03));
    f.fan(0x2e1c14, on([[0.41, -0.044], [0.5, -0.044], [0.54, -0.012], [0.546, 0.025], [0.532, 0.054], [0.455, 0.063], [0.383, 0.052], [0.368, 0.025], [0.374, -0.012]], 0.045));
    f.fan(0x0d0908, on([[0.43, -0.004], [0.458, -0.014], [0.486, -0.004], [0.493, 0.018], [0.486, 0.038], [0.458, 0.046], [0.43, 0.038], [0.423, 0.018]], 0.052));
    f.strip(0x2e1d18, on(up.map(([x, y]) => [x, y - 0.004] as const), 0.058), on(top, 0.064));
    f.strip(shade(-0.03), on(top, 0.056), on(fold, 0.054));
    f.strip(0xb98766, on(fold, 0.056), on(fold.map(([x, y]) => [x, y + 0.012] as const), 0.058));
    f.strip(shade(-0.012), on(fold.map(([x, y]) => [x, y + 0.012] as const), 0.056), on(lid, 0.012));
    f.strip(shade(-0.035), on(bag, 0.012), on(dn, 0.034));
    // 눈썹: 안쪽이 낮고 바깥으로 완만하게 올라간다
    f.strip(0x3a302c, on([[0.17, 0.235], [0.3, 0.265], [0.46, 0.295], [0.62, 0.285], [0.82, 0.21]], 0.03),
      on([[0.15, 0.33], [0.3, 0.385], [0.46, 0.41], [0.63, 0.38], [0.84, 0.24]], 0.045));
  }
}

/** 도톰한 입술: 아랫입술이 분홍빛으로 더 두껍다 */
function mouth(f: Faces): void {
  const xs = [-0.34, -0.21, -0.08, 0, 0.08, 0.21, 0.34];
  const row = (ys: readonly number[], gs: readonly number[]): V[] => xs.map((x, i) => face(x, ys[i]!, gs[i]!));
  const line = row([0.71, 0.705, 0.7, 0.69, 0.7, 0.705, 0.71], [0.01, 0.045, 0.065, 0.067, 0.065, 0.045, 0.01]);
  f.strip(0xad7a68, line, row([0.72, 0.8, 0.86, 0.845, 0.86, 0.8, 0.72], [0.01, 0.02, 0.035, 0.035, 0.035, 0.02, 0.01]));
  const full = row([0.705, 0.632, 0.605, 0.6, 0.605, 0.632, 0.705], [0.01, 0.06, 0.082, 0.085, 0.082, 0.06, 0.01]);
  f.strip(0xcf8a7f, line, full);
  f.strip(0xbf7c6e, full, row([0.7, 0.575, 0.535, 0.53, 0.535, 0.575, 0.7], [0.01, 0.01, 0.015, 0.015, 0.015, 0.01, 0.01]));
  f.strip(0x6d3630, line.map((p) => v3(p.x, p.y - 0.007, p.z + 0.008)), line.map((p) => v3(p.x, p.y + 0.009, p.z + 0.008)));
}

/** 머리카락 아래 끝(앞 가르마 0 → 이마 옆으로 내려온 앞머리 → 구레나룻 → 귀 위 → 뒷목) */
const EDGE: readonly (readonly [number, number])[] = [
  [0, 2.86], [0.21, 2.72], [0.42, 2.5], [0.63, 2.24], [0.84, 1.94], [1.1, 1.72], [1.27, 1.36], [1.4, 1.62], [1.62, 1.76], [1.9, 1.5], [2.3, 1.0], [3.15, 0.82],
];
function edge(a: number): number {
  const t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  let i = 0;
  while (i < EDGE.length - 2 && t > EDGE[i + 1]![0]) i++;
  const [a0, y0] = EDGE[i]!;
  const [a1, y1] = EDGE[i + 1]!;
  return y0 + ((y1 - y0) * (t - a0)) / (a1 - a0);
}

function hair(f: Faces): void {
  const n = 30;
  const rows = 6;
  const ang = (j: number): number => ((j % n) * Math.PI * 2) / n;
  const pt = (j: number, k: number): V => {
    const a = ang(j);
    const front = Math.max(0, Math.cos(a));
    // 가르마: 앞 가운데 골이 정수리까지 이어진다
    const part = j % n === 0 ? 1 : 0;
    if (k === rows) return v3(0, 3.36, -0.12);
    const y0 = edge(a) + (j % 2 ? 0.03 : -0.03) * (part ? 0 : 1);
    const t = k / rows;
    const p = volume.at(y0 + (3.46 - y0) * t ** 0.9, a, k === 0 ? -0.09 : ((j * 7 + k * 3) % 4) * 0.012);
    if (part) {
      p.y -= 0.17 * t;
      p.z -= 0.03 + 0.1 * t;
    } else p.y += 0.13 * t * front;
    return p;
  };
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < rows; k++) {
      const c = HAIR[(j * 2 + (k >> 2)) % 3]!;
      f.tri(c, pt(j, k), pt(j + 1, k), pt(j + 1, k + 1));
      if (k < rows - 1) f.tri(c, pt(j, k), pt(j + 1, k + 1), pt(j, k + 1));
    }
    // 아래 끝과 살 사이를 막는다
    const inner = (q: number): V => {
      const p = pt(q, 0);
      return shape.at(Math.min(p.y + 0.1, 2.95), ang(q), -0.02);
    };
    f.strip(HAIR[0], [pt(j, 0), pt(j + 1, 0)], [inner(j), inner(j + 1)]);
  }
  // 이마로 흘러내린 가닥: [뿌리 x, y, 끝 x, y, 굵기]
  const locks = [
    [0.1, 2.74, 0.2, 2.1, 0.05], [0.24, 2.62, 0.42, 2.0, 0.07], [0.44, 2.4, 0.66, 1.86, 0.09], [0.64, 2.16, 0.84, 1.72, 0.09],
    [-0.3, 2.56, -0.5, 2.06, 0.07], [-0.5, 2.32, -0.72, 1.86, 0.09], [-0.68, 2.12, -0.86, 1.7, 0.09],
  ] as const;
  locks.forEach(([x0, y0, x1, y1, w], i) => {
    const root = face(x0, y0 + 0.28, 0.02);
    const mid = face(x0 + (x1 - x0) * 0.6, y0 + (y1 - y0) * 0.5, 0.11);
    const tip = face(x1, y1, 0.06);
    const l = (p: V, d: number, z = 0): V => v3(p.x + d, p.y, p.z + z);
    const c = HAIR[i % 3]!;
    f.strip(c, [l(root, -w), l(mid, -w * 0.8), tip], [l(root, 0, 0.04), l(mid, 0, 0.04), tip]);
    f.strip(c, [l(root, 0, 0.04), l(mid, 0, 0.04), tip], [l(root, w), l(mid, w * 0.8), tip]);
  });
}

/** GANGDU 머리 조각(머리 중심 기준 m, 앞 -z) */
export function headGangdu(part: (color: number) => THREE.Material): THREE.Mesh[] {
  const f = new Faces();
  skull(f, shape, shade, 3.1, 0xe09a86);
  nose(f);
  eyes(f);
  mouth(f);
  hair(f);
  // 고글은 목에 건다(가르마가 보이게)
  goggles(f, collar, -2.78, 0);
  ears(f, 0xd08a72, 1.03, 1.42, 1.75);
  mole(f, shape, -0.5, 1.47);
  mole(f, shape, -0.62, 0.74);
  mole(f, shape, -0.28, 0.45);
  neck(f, 0xc8946f);
  return f.meshes(part, SCALE);
}
