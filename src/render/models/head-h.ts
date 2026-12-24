/**
 * AGENT H의 머리: 각진(로우폴리) 얼굴, 짧게 선 검은 머리, 이마 위로 올린 노란 고글(§P). 도구는 face-kit.ts.
 */
import type * as THREE from 'three';
import { Faces, HeadShape, ears, goggles, mole, neck, shadeOf, skull, v3, type P2, type V } from './face-kit';

/** 얼굴 단위 → m */
const SCALE = 0.094;

/** 높이마다 [반폭, 앞 깊이, 뒤 깊이] */
const RINGS: readonly (readonly [number, number, number, number])[] = [
  [0, 0.34, 0.62, -0.1], [0.09, 0.58, 0.8, 0.12], [0.33, 0.81, 0.9, 0.4], [0.7, 0.96, 0.93, 0.68], [1.1, 1.02, 0.95, 0.9],
  [1.5, 1.01, 0.93, 1], [1.95, 0.99, 0.95, 1.08], [2.35, 0.95, 0.9, 1.08], [2.7, 0.82, 0.74, 0.98], [2.95, 0.56, 0.46, 0.7], [3.05, 0.02, 0.02, 0.02],
];

const shape = new HeadShape(RINGS);
const at = (y: number, a: number, g = 0): V => shape.at(y, a, g);
const face = (x: number, y: number, g = 0): V => shape.face(x, y, g);
const shade = shadeOf(0xd9a37e);
const HAIR = [0x17171b, 0x24242b] as const;

/** 낮고 둥근 코끝, 도톰한 콧볼 */
function nose(f: Faces): void {
  const bridge = face(0, 1.76);
  const low = face(0, 1.48, 0.07);
  const tip = v3(0, 1.2, 1.17);
  const under = face(0, 1.04, 0.01);
  for (const s of [-1, 1]) {
    const side = face(s * 0.13, 1.6);
    const wingTop = face(s * 0.22, 1.32, 0.01);
    const ballTop = v3(s * 0.085, 1.29, 1.13);
    const ball = v3(s * 0.12, 1.17, 1.14);
    const wing = v3(s * 0.235, 1.18, 1.03);
    const wingOut = face(s * 0.29, 1.15);
    const base = face(s * 0.22, 1.055, 0.01);
    f.tri(shade(0.02), bridge, side, low);
    f.tri(shade(-0.01), side, wingTop, low);
    f.tri(shade(0.01), low, wingTop, ballTop);
    f.tri(shade(0.035), low, ballTop, tip);
    f.tri(shade(0.025), ballTop, ball, tip);
    f.tri(shade(0), ballTop, wingTop, wing);
    f.tri(shade(0.005), ballTop, wing, ball);
    f.tri(shade(-0.03), wingTop, wingOut, wing);
    f.tri(shade(-0.07), wing, wingOut, base);
    f.tri(shade(-0.07), ball, wing, base);
    f.tri(shade(-0.07), ball, base, under);
    f.tri(shade(-0.05), tip, ball, under);
    // 콧구멍
    const nz = (x: number, y: number): V => v3(s * x, y, 1.0 + (y - 1.05) * 0.95 + 0.045);
    f.fan(0x5d3324, [nz(0.07, 1.085), nz(0.11, 1.115), nz(0.17, 1.12), nz(0.195, 1.095), nz(0.15, 1.075)]);
  }
}

/** 가는 눈: 눈동자가 코 쪽으로 붙고 눈꼬리가 길게 내려간다. 쌍꺼풀 없는 도톰한 눈두덩 */
function eyes(f: Faces): void {
  const Y = 1.585;
  const up: P2 = [[0.27, 0], [0.31, 0.058], [0.4, 0.09], [0.5, 0.08], [0.6, 0.043], [0.72, 0]];
  const dn: P2 = [[0.27, 0], [0.33, -0.012], [0.43, -0.01], [0.52, -0.002], [0.61, 0.012], [0.72, 0]];
  const lash = [0.006, 0.016, 0.02, 0.022, 0.022, 0.006];
  const mid: P2 = [[0.22, 0.1], [0.29, 0.16], [0.4, 0.195], [0.53, 0.185], [0.67, 0.135], [0.79, 0.05]];
  const browIn: P2 = [[0.2, 0.3], [0.3, 0.33], [0.42, 0.36], [0.55, 0.35], [0.69, 0.27], [0.82, 0.17]];
  const bag: P2 = [[0.26, -0.03], [0.34, -0.06], [0.44, -0.08], [0.54, -0.076], [0.63, -0.045], [0.72, -0.012]];
  const top = up.map(([x, y], k) => [x, y + lash[k]!] as const);
  for (const s of [-1, 1]) {
    const on = (l: P2, g: number): V[] => l.map(([x, y]) => face(s * x, Y + y, g));
    f.strip(0xc3a89c, on(dn, 0.03), on(up, 0.03));
    f.strip(0x8a6455, on(dn.slice(3), 0.036), on(up.slice(3), 0.036));
    f.fan(0x1d1613, on([[0.345, -0.008], [0.45, -0.006], [0.485, 0.02], [0.492, 0.05], [0.48, 0.083], [0.4, 0.09], [0.33, 0.068], [0.317, 0.03]], 0.045));
    f.strip(0x33201a, on(up.map(([x, y]) => [x, y - 0.006] as const), 0.058), on(top, 0.064));
    f.strip(0xd69f7a, on(top, 0.056), on(mid, 0.06));
    f.strip(0xd39b76, on(mid, 0.06), on(browIn, 0.005));
    f.strip(0xd39d79, on(bag, 0.022), on(dn, 0.034));
    // 눈썹
    f.strip(0x4a3d37, on([[0.17, 0.285], [0.3, 0.31], [0.46, 0.34], [0.62, 0.305], [0.79, 0.21]], 0.03),
      on([[0.16, 0.365], [0.3, 0.42], [0.46, 0.445], [0.63, 0.39], [0.8, 0.228]], 0.045));
  }
}

/** 다문 입: 웃지 않고, 가장자리는 얼굴에 붙고 가운데만 살짝 나온다 */
function mouth(f: Faces): void {
  const xs = [-0.33, -0.2, -0.08, 0, 0.08, 0.2, 0.33];
  const row = (ys: readonly number[], gs: readonly number[]): V[] => xs.map((x, i) => face(x, ys[i]!, gs[i]!));
  const line = row([0.7, 0.692, 0.69, 0.684, 0.69, 0.692, 0.7], [0.01, 0.035, 0.05, 0.052, 0.05, 0.035, 0.01]);
  f.strip(0xa06a5e, line, row([0.71, 0.765, 0.808, 0.795, 0.808, 0.765, 0.71], [0.01, 0.015, 0.03, 0.03, 0.03, 0.015, 0.01]));
  const full = row([0.695, 0.64, 0.622, 0.62, 0.622, 0.64, 0.695], [0.01, 0.045, 0.062, 0.065, 0.062, 0.045, 0.01]);
  f.strip(0xc48479, line, full);
  f.strip(0xb87a6b, full, row([0.69, 0.595, 0.565, 0.56, 0.565, 0.595, 0.69], [0.01, 0.01, 0.015, 0.015, 0.015, 0.01, 0.01]));
  f.strip(0x6d3d33, line.map((p) => v3(p.x, p.y - 0.008, p.z + 0.008)), line.map((p) => v3(p.x, p.y + 0.01, p.z + 0.008)));
}

/** 이마선 높이(앞 0 → 옆머리 → 귀 위 → 뒷목) */
const HAIRLINE: readonly (readonly [number, number])[] = [
  [0, 2.68], [0.35, 2.66], [0.7, 2.52], [0.98, 2.15], [1.2, 1.72], [1.34, 1.28], [1.48, 1.3], [1.62, 1.5], [1.9, 1.2], [2.4, 0.85], [3.15, 0.75],
];
function hairline(a: number): number {
  const t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  let i = 0;
  while (i < HAIRLINE.length - 2 && t > HAIRLINE[i + 1]![0]) i++;
  const [a0, y0] = HAIRLINE[i]!;
  const [a1, y1] = HAIRLINE[i + 1]!;
  return y0 + ((y1 - y0) * (t - a0)) / (a1 - a0);
}

function hair(f: Faces): void {
  const n = 22;
  const rows = 5;
  const pt = (j: number, k: number): V => {
    if (k === rows) return v3(0, 3.22, -0.1);
    const a = ((j % n) * Math.PI * 2) / n;
    const y0 = hairline(a);
    const p = at(Math.min(y0 + (3.04 - y0) * (k / rows), 3.03), a, k === 0 ? 0.03 : 0.13 + (((j % n) * 7 + k * 3) % 5) * 0.012);
    p.y += 0.17 * (k / rows);
    return p;
  };
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < rows; k++) {
      const c = HAIR[(j + k) % 3 ? 0 : 1]!;
      f.tri(c, pt(j, k), pt(j + 1, k), pt(j + 1, k + 1));
      if (k < rows - 1) f.tri(c, pt(j, k), pt(j + 1, k + 1), pt(j, k + 1));
    }
  }
  // 짧게 선 가닥(밑면 없는 삼각뿔). 자리는 늘 같다
  let seed = 7;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spike = (p: V, dir: V, len: number, w: number): void => {
    const u = v3(0, 1, 0).cross(dir).normalize();
    const s = dir.clone().cross(u);
    const tip = p.clone().addScaledVector(dir, len);
    const foot = [0, 1, 2].map((k) => {
      const t = (k * Math.PI * 2) / 3 + 0.5;
      return p.clone().addScaledVector(u, Math.cos(t) * w).addScaledVector(s, Math.sin(t) * w).addScaledVector(dir, -0.05);
    });
    const c = HAIR[rnd() > 0.35 ? 0 : 1]!;
    for (let k = 0; k < 3; k++) f.tri(c, foot[k]!, foot[(k + 1) % 3]!, tip, p);
  };
  for (let i = 0; i < 64; i++) {
    const a = rnd() * Math.PI * 2;
    const y = Math.max(hairline(a) + 0.25, 2.2 + rnd() * 0.8);
    if (y > 3) continue;
    const p = at(y, a, 0.1);
    spike(p, v3(p.x * 0.55, 0.75 + (y - 2.2) * 0.9, p.z * 0.5).normalize(), 0.24 + rnd() * 0.1, 0.16 + rnd() * 0.07);
  }
}

/** AGENT H 머리 조각(머리 중심 기준 m, 앞 -z) */
export function headH(part: (color: number) => THREE.Material): THREE.Mesh[] {
  const f = new Faces();
  skull(f, shape, shade, 2.7, 0xdc917a);
  nose(f);
  eyes(f);
  mouth(f);
  hair(f);
  goggles(f, shape);
  ears(f, 0xc88b66, 1, 1.28);
  // 눈 밑·이마의 점
  mole(f, shape, 0.46, 1.4);
  mole(f, shape, -0.18, 2.24);
  neck(f, 0xc48f6b);
  return f.meshes(part, SCALE);
}
