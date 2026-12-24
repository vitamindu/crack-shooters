/**
 * 캐릭터 얼굴을 만드는 도구(§P): 각진(로우폴리) 머리 겉면, 삼각형 모으기, 눈·코·입, 가르마 머리, 안경, 이마 위 고글.
 * 치수는 얼굴 단위(턱 끝 y=0, 반폭 1, 앞 +z)로 쓰고, 마지막에 머리 중심 기준 m로 옮긴다(앞 -z).
 * 모든 면은 평평하게 칠한다. 색마다 메시 하나로 모으고 operator.ts의 bake가 다시 하나로 합친다.
 */
import * as THREE from 'three';
import { HITBOX } from '../../data/hitbox';

export type V = THREE.Vector3;
export type P2 = readonly (readonly [number, number])[];
export const v3 = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);

/** 턱 끝 높이(머리 중심 기준 m) */
const CHIN = -HITBOX.head.radius - 0.004;

const spow = (v: number, p: number): number => Math.sign(v) * Math.abs(v) ** p;

/** 높이마다 [y, 반폭, 앞 깊이, 뒤 깊이]로 정한 둥근 겉면 */
export class HeadShape {
  constructor(readonly rings: readonly (readonly [number, number, number, number])[]) {}

  private ring(y: number): [number, number, number] {
    const R = this.rings;
    let i = 0;
    while (i < R.length - 2 && y > R[i + 1]![0]) i++;
    const a = R[i]!;
    const b = R[i + 1]!;
    const t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
    return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
  }

  /** 높이 y, 각도 a(앞이 0)의 겉면. g만큼 띄운다 */
  at(y: number, a: number, g = 0): V {
    const [w, f, b] = this.ring(y);
    const c = spow(Math.cos(a), 0.8);
    return v3((w + g) * spow(Math.sin(a), 0.86), y, ((c > 0 ? f : b) + g) * c);
  }

  /** 앞면의 (x, y) 자리. g만큼 앞으로 */
  face(x: number, y: number, g = 0): V {
    const [w, f] = this.ring(y);
    const s = Math.min(0.98, Math.abs(x) / w) ** (1 / 0.86);
    return v3(x, y, f * (1 - s * s) ** 0.4 + g);
  }
}

/** 색마다 삼각형을 모은다. 면은 늘 머리 바깥을 보게 뒤집어 넣는다 */
export class Faces {
  private byColor = new Map<number, V[]>();

  tri(color: number, a: V, b: V, c: V, from: V = v3(0, 1.5, 0)): void {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const out = a.clone().add(b).add(c).divideScalar(3).sub(from);
    let list = this.byColor.get(color);
    if (!list) this.byColor.set(color, (list = []));
    if (n.dot(out) >= 0) list.push(a, b, c);
    else list.push(a, c, b);
  }

  fan(color: number, pts: readonly V[]): void {
    for (let i = 1; i < pts.length - 1; i++) this.tri(color, pts[0]!, pts[i]!, pts[i + 1]!);
  }

  /** 두 줄 사이를 띠로 잇는다 */
  strip(color: number, a: readonly V[], b: readonly V[]): void {
    for (let i = 0; i < a.length - 1; i++) {
      this.tri(color, a[i]!, a[i + 1]!, b[i + 1]!);
      this.tri(color, a[i]!, b[i + 1]!, b[i]!);
    }
  }

  /** scale: 얼굴 단위 → m */
  meshes(part: (color: number) => THREE.Material, scale: number): THREE.Mesh[] {
    return [...this.byColor].map(([color, tris]) => {
      const g = new THREE.BufferGeometry();
      // 앞을 -z로 돌린다(180도 회전)
      g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap((p) => [-p.x * scale, p.y * scale + CHIN, -p.z * scale]), 3));
      g.computeVertexNormals();
      return new THREE.Mesh(g, part(color));
    });
  }
}

/** 피부색을 k만큼 밝게(+)·어둡게(-) */
export type Shade = (k: number, tint?: number, amount?: number) => number;
export function shadeOf(skin: number): Shade {
  return (k, tint, amount = 0) => {
    const c = new THREE.Color(skin);
    if (tint !== undefined) c.lerp(new THREE.Color(tint), amount);
    return c.offsetHSL(0, 0, k).getHex();
  };
}

/** 얼굴 살. top 위는 머리카락 껍질에 가려져 만들지 않는다. cheek은 볼 색 */
export function skull(f: Faces, shape: HeadShape, shade: Shade, top: number, cheek: number): void {
  const R = shape.rings;
  const n = 14;
  const o = (k: number): number => (k * Math.PI * 2) / n;
  for (let i = 0; i < R.length - 1; i++) {
    if (R[i]![0] >= top) break;
    for (let j = 0; j < n; j++) {
      const p = [shape.at(R[i]![0], o(j)), shape.at(R[i]![0], o(j + 1)), shape.at(R[i + 1]![0], o(j + 1)), shape.at(R[i + 1]![0], o(j))] as const;
      const tris = (i + j) % 2 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
      tris.forEach((q, k) => {
        const [a, b, c] = q.map((x) => p[x]!) as [V, V, V];
        const y = (a.y + b.y + c.y) / 3;
        const x = Math.abs(a.x + b.x + c.x) / 3;
        const rosy = a.z + b.z + c.z > 1.2 && y > 0.85 && y < 1.5 && x > 0.45;
        const tone = (((i * 5 + j * 3 + k) % 3) - 1) * 0.012;
        f.tri(rosy ? shade(tone, cheek, 0.3) : shade(tone), a, b, c);
      });
    }
  }
}

/** 코. dy만큼 올리고 w배로 넓힌다 */
export function nose(f: Faces, shape: HeadShape, shade: Shade, dy = 0, w = 1): void {
  const face = (x: number, y: number, g = 0): V => shape.face(x * w, y + dy, g);
  const at = (x: number, y: number, z: number): V => v3(x * w, y + dy, z);
  const bridge = face(0, 1.84);
  const low = face(0, 1.5, 0.09);
  const tip = at(0, 1.21, 1.19);
  const under = face(0, 1.035, 0.02);
  for (const s of [-1, 1]) {
    const side = face(s * 0.12, 1.66);
    const wingTop = face(s * 0.19, 1.34, 0.01);
    const ballTop = at(s * 0.08, 1.31, 1.13);
    const ball = at(s * 0.12, 1.17, 1.15);
    const wing = at(s * 0.225, 1.16, 1.03);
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
    const nz = (x: number, y: number): V => at(s * x, y, 1.02 + (y - 1.05) * 0.95 + 0.045);
    f.fan(0x5d3324, [nz(0.065, 1.075), nz(0.105, 1.105), nz(0.16, 1.11), nz(0.185, 1.085), nz(0.14, 1.065)]);
  }
}

/** 머리카락 아래 끝: [앞에서 잰 각도(음수는 얼굴 왼쪽), 높이] 표를 잇는다. 음수 각도가 없으면 좌우 대칭 */
export function edgeOf(table: P2): (a: number) => number {
  const both = table[0]![0] < 0;
  return (a) => {
    const w = Math.atan2(Math.sin(a), Math.cos(a));
    const t = both ? w : Math.abs(w);
    let i = 0;
    while (i < table.length - 2 && t > table[i + 1]![0]) i++;
    const [a0, y0] = table[i]!;
    const [a1, y1] = table[i + 1]!;
    return y0 + ((y1 - y0) * (t - a0)) / (a1 - a0);
  };
}

export interface CurtainHair {
  shape: HeadShape;
  /** 머리카락 겉면 */
  volume: HeadShape;
  edge: (a: number) => number;
  /** 가르마 자리(30칸 중, 앞 가운데 0). 음수면 가르마 없음 */
  part: number;
  colors: readonly [number, number, number];
  /** 이마로 흘러내린 가닥: [뿌리 x, y, 끝 x, y, 굵기] */
  locks: readonly (readonly [number, number, number, number, number])[];
}

/** 가르마를 타서 이마 양옆으로 내린 머리 */
export function curtainHair(f: Faces, o: CurtainHair): void {
  const { shape, volume, edge, colors: HAIR } = o;
  const face = (x: number, y: number, g = 0): V => shape.face(x, y, g);
  const n = 30;
  const rows = 6;
  const ang = (j: number): number => ((j % n) * Math.PI * 2) / n;
  const pt = (j: number, k: number): V => {
    const a = ang(j);
    const front = Math.max(0, Math.cos(a));
    // 가르마: 앞 가운데 골이 정수리까지 이어진다
    const part = j % n === o.part ? 1 : 0;
    if (k === rows) return v3(0, 3.36, -0.12);
    const y0 = edge(a) + (j % 2 ? 0.03 : -0.03) * (part ? 0 : 1);
    const t = k / rows;
    const p = volume.at(y0 + (3.46 - y0) * t ** 0.9, a, k === 0 ? -0.09 : (((j % n) * 7 + k * 3) % 4) * 0.012);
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
  o.locks.forEach(([x0, y0, x1, y1, w], i) => {
    const root = face(x0, y0 + 0.28, 0.02);
    const mid = face(x0 + (x1 - x0) * 0.6, y0 + (y1 - y0) * 0.5, 0.11);
    const tip = face(x1, y1, 0.06);
    const l = (p: V, d: number, z = 0): V => v3(p.x + d, p.y, p.z + z);
    const c = HAIR[i % 3]!;
    f.strip(c, [l(root, -w), l(mid, -w * 0.8), tip], [l(root, 0, 0.04), l(mid, 0, 0.04), tip]);
    f.strip(c, [l(root, 0, 0.04), l(mid, 0, 0.04), tip], [l(root, w), l(mid, w * 0.8), tip]);
  });
}

/** 가늘고 긴 홑꺼풀 눈. tilt: 눈꼬리를 올리는 정도, open: 뜬 정도, brow: 눈썹 높이(더하기, null이면 앞머리에 가려 없음) */
export function narrowEyes(f: Faces, shape: HeadShape, shade: Shade, o: { y: number; tilt?: number; open?: number; brow?: number | null }): void {
  const { y: Y, tilt = 0, open = 1, brow = 0 } = o;
  const up: P2 = [[0.25, -0.03], [0.32, 0.016], [0.41, 0.045], [0.5, 0.048], [0.6, 0.03], [0.69, -0.008]];
  const dn: P2 = [[0.25, -0.03], [0.33, -0.044], [0.42, -0.052], [0.51, -0.05], [0.6, -0.036], [0.69, -0.008]];
  const lash = [0.004, 0.014, 0.02, 0.022, 0.022, 0.01];
  const top = up.map(([x, y], k) => [x, y + lash[k]!] as const);
  const lid: P2 = [[0.2, 0.13], [0.3, 0.17], [0.41, 0.19], [0.52, 0.185], [0.64, 0.16], [0.77, 0.09]];
  const bag: P2 = [[0.24, -0.06], [0.33, -0.1], [0.42, -0.12], [0.52, -0.115], [0.62, -0.09], [0.71, -0.04]];
  for (const s of [-1, 1]) {
    const on = (l: P2, g: number): V[] => l.map(([x, y]) => shape.face(s * x, Y + y * open + tilt * (x - 0.46), g));
    f.strip(0xd6c5ba, on(dn, 0.03), on(up, 0.03));
    f.fan(0x2a201c, on([[0.42, -0.05], [0.51, -0.049], [0.545, -0.018], [0.55, 0.018], [0.535, 0.042], [0.46, 0.049], [0.39, 0.04], [0.375, 0.015], [0.382, -0.02]], 0.045));
    f.fan(0x0d0908, on([[0.436, -0.014], [0.463, -0.024], [0.49, -0.014], [0.497, 0.006], [0.49, 0.026], [0.463, 0.034], [0.436, 0.026], [0.429, 0.006]], 0.052));
    f.strip(0x33211a, on(up.map(([x, y]) => [x, y - 0.004] as const), 0.058), on(top, 0.064));
    f.strip(shade(-0.02), on(top, 0.056), on(lid, 0.014));
    f.strip(shade(-0.035), on(bag, 0.012), on(dn, 0.034));
    if (brow === null) continue;
    const b = (l: P2, g: number): V[] => l.map(([x, y]) => shape.face(s * x, Y + y + brow, g));
    f.strip(0x40322c, b([[0.16, 0.25], [0.3, 0.29], [0.46, 0.315], [0.62, 0.3], [0.8, 0.22]], 0.03), b([[0.15, 0.34], [0.3, 0.39], [0.46, 0.41], [0.63, 0.38], [0.82, 0.26]], 0.04));
  }
}

/** 가운데부터 입꼬리까지 네 점의 높이 */
type Half4 = readonly [number, number, number, number];
export interface Lips {
  /** 입 반폭 */
  half: number;
  /** 다문 선, 윗입술 위, 아랫입술 가장 두꺼운 곳, 아랫입술 아래 */
  line: Half4;
  upper: Half4;
  lower: Half4;
  under: Half4;
  /** 윗입술, 아랫입술, 아랫입술 그늘 */
  colors: readonly [number, number, number];
  /** 살짝 벌린 틈(이가 보인다): 가운데 높이 */
  gap?: number;
}

/** 입술 */
export function lips(f: Faces, shape: HeadShape, o: Lips): void {
  const xs = [0, 0.08, 0.21, 0.35].map((x) => (x * o.half) / 0.35);
  const row = (ys: Half4, gs: Half4): V[] => [-3, -2, -1, 0, 1, 2, 3].map((k) => shape.face(Math.sign(k) * xs[Math.abs(k)]!, ys[Math.abs(k)]!, gs[Math.abs(k)]!));
  const gap = o.gap ?? 0;
  const open = (up: number): Half4 => o.line.map((y, i) => y + up * gap * [1, 0.95, 0.6, 0][i]!) as unknown as Half4;
  const [top, low] = [row(open(0.5), [0.075, 0.075, 0.05, 0.01]), row(open(-0.5), [0.075, 0.075, 0.05, 0.01])];
  f.strip(o.colors[0], top, row(o.upper, [0.04, 0.045, 0.025, 0.01]));
  const full = row(o.lower, [0.093, 0.09, 0.065, 0.01]);
  f.strip(o.colors[1], low, full);
  f.strip(o.colors[2], full, row(o.under, [0.015, 0.015, 0.01, 0.01]));
  const LINE = 0x6d302b;
  const edge = (l: readonly V[], d: number): V[] => l.map((p) => v3(p.x, p.y + d, p.z + 0.008));
  if (gap > 0) {
    f.strip(0xe9e2d6, row(open(-0.5), [0.05, 0.05, 0.03, 0.005]), row(open(0.5), [0.05, 0.05, 0.03, 0.005]));
    f.strip(LINE, edge(top, -0.008), edge(top, 0.005));
  } else f.strip(LINE, edge(top, -0.007), edge(top, 0.009));
}

export interface GlassesSpec {
  /** 렌즈 가운데 */
  cx: number;
  cy: number;
  /** 렌즈 테두리(가운데 기준, 바깥이 +x) */
  rim: P2;
  /** 렌즈 테 / 코다리와 다리 색 */
  frame: number;
  metal: number;
}

/** 가는 테 안경: 렌즈 두 개, 코다리, 귀까지 가는 다리. 렌즈는 비워 둔다(눈이 보이게) */
export function glasses(f: Faces, o: GlassesSpec): void {
  const { cx: CX, cy: CY, rim, frame, metal } = o;
  // 얼굴을 따라 살짝 휜 면 위
  const z = (x: number): number => 1.17 - 0.24 * x * x;
  const outer = Math.max(...rim.map(([x]) => x)) * 1.09;
  const inner = Math.min(...rim.map(([x]) => x));
  for (const s of [-1, 1]) {
    const loop = (k: number, dz: number): V[] => [...rim, rim[0]!].map(([x, y]) => v3(s * (CX + x * k), CY + y * k, z(CX + x * k) + dz));
    const out = loop(1.12, 0);
    f.strip(frame, loop(1.045, 0), out);
    // 두께(옆에서도 보이게)
    f.strip(frame, out, loop(1.12, -0.05));
    // 유리에 비친 빛 한 줄
    f.fan(0xeadfd6, [[0.12, 0.2], [0.17, 0.2], [0.06, 0.06], [0.03, 0.06]].map(([x, y]) => v3(s * CX + x!, CY + y!, z(CX) - 0.01)));
    // 다리
    const a = v3(s * (CX + outer), CY + 0.1, z(CX + outer));
    const bar = (dy: number): V[] => [v3(a.x, a.y + dy, a.z), v3(s * 1.05, CY + 0.1 + dy, 0.62), v3(s * 1.09, CY + 0.06 + dy, -0.05)];
    f.strip(metal, bar(-0.02), bar(0.02));
  }
  // 코다리
  const half = CX + inner * 1.08;
  const bridge = (dy: number): V[] => [-1, -0.5, 0, 0.5, 1].map((k) => v3(k * half, CY + 0.12 - (k * half) ** 2 * 2.4 + dy, 1.19));
  f.strip(metal, bridge(0), bridge(0.035));
}

/** 두 귀 */
export function ears(f: Faces, color: number, x: number, y: number, tall = 1.45): void {
  for (const s of [-1, 1]) {
    const ear = new THREE.DodecahedronGeometry(0.17, 0).scale(0.45, tall, 0.8).translate(s * x, y, -0.08).getAttribute('position');
    const p = (i: number): V => new THREE.Vector3().fromBufferAttribute(ear, i);
    for (let i = 0; i < ear.count; i += 3) f.tri(color, p(i), p(i + 1), p(i + 2), v3(s * x, y, -0.08));
  }
}

/** 작은 점 */
export function mole(f: Faces, shape: HeadShape, x: number, y: number, r = 0.016, color = 0x33201a): void {
  f.fan(color, [shape.face(x - r, y, 0.02), shape.face(x, y - r, 0.02), shape.face(x + r, y, 0.02), shape.face(x, y + r, 0.02)]);
}

/** 목(짧고 가늘게: 옷깃 안으로 들어간다) */
export function neck(f: Faces, color: number): void {
  const row = (y: number, r: number): V[] => Array.from({ length: 11 }, (_, i) => v3(Math.sin((i * Math.PI) / 5) * r, y, Math.cos((i * Math.PI) / 5) * r - 0.12));
  f.strip(color, row(-0.55, 0.62), row(0.75, 0.58));
}

/** 이마 위로 올린 고글과 머리끈(shape 겉면에 lift만큼 올리고 out만큼 띄운다): 보는 방향이 멀리서도 보인다(v1.0.11 규칙) */
export function goggles(f: Faces, shape: HeadShape, lift = 0, out = 0): void {
  const tilt = (y: number, a: number, g: number): V => {
    // 뒤로 갈수록 내려가는 띠
    const p = shape.at(y + lift, a, g + out);
    p.y -= (1 - Math.cos(a)) * 0.28;
    return p;
  };
  const arc = (y: number, a0: number, a1: number, g: number, n: number): V[] => Array.from({ length: n + 1 }, (_, i) => tilt(y, a0 + ((a1 - a0) * i) / n, g));
  const FRAME = 0x1f2226;
  // 머리끈
  f.strip(0x22272e, arc(2.42, -Math.PI, Math.PI, 0.21, 20), arc(2.62, -Math.PI, Math.PI, 0.21, 20));
  // 두꺼운 검은 테(앞면 + 위아래 두께)
  const [lo, hi] = [arc(2.24, -0.98, 0.98, 0.32, 10), arc(2.8, -0.98, 0.98, 0.32, 10)];
  f.strip(FRAME, lo, hi);
  f.strip(FRAME, arc(2.24, -0.98, 0.98, 0.05, 10), lo);
  f.strip(FRAME, hi, arc(2.8, -0.98, 0.98, 0.05, 10));
  // 노란 렌즈 두 짝: 바깥쪽 위아래 모서리를 깎고, 위쪽에 밝은 반사
  for (const s of [-1, 1]) {
    const p = (a: number, y: number, g = 0.36): V => tilt(y, s * a, g);
    f.fan(0xffb63d, [p(0.45, 2.52), p(0.1, 2.44), p(0.2, 2.33), p(0.5, 2.32), p(0.76, 2.36), p(0.86, 2.46), p(0.86, 2.6), p(0.76, 2.7), p(0.5, 2.72), p(0.2, 2.71), p(0.1, 2.62), p(0.1, 2.44)]);
    f.strip(0xffdf9a, [p(0.24, 2.62, 0.37), p(0.5, 2.64, 0.37), p(0.66, 2.63, 0.37)], [p(0.24, 2.67, 0.37), p(0.5, 2.69, 0.37), p(0.66, 2.67, 0.37)]);
  }
}
