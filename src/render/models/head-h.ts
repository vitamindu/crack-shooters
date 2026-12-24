/**
 * AGENT H의 머리: 각진(로우폴리) 얼굴, 짧게 선 검은 머리, 이마 위로 올린 노란 고글(§P).
 * 치수는 얼굴 단위(턱 끝 y=0, 정수리 약 3.1, 반폭 1, 앞 +z)로 쓰고, 마지막에 머리 중심 기준 m로 옮긴다(앞 -z).
 * 모든 면은 평평하게 칠한다. 색마다 메시 하나로 모으고 operator.ts의 bake가 다시 하나로 합친다.
 */
import * as THREE from 'three';
import { HITBOX } from '../../data/hitbox';

type V = THREE.Vector3;
const v3 = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);

/** 얼굴 단위 → m, 턱 끝 높이(머리 중심 기준) */
const SCALE = 0.094;
const CHIN = -HITBOX.head.radius - 0.004;

/** 높이마다 [반폭, 앞 깊이, 뒤 깊이] */
const RINGS: readonly (readonly [number, number, number, number])[] = [
  [0, 0.34, 0.62, -0.1], [0.09, 0.58, 0.8, 0.12], [0.33, 0.81, 0.9, 0.4], [0.7, 0.96, 0.93, 0.68], [1.1, 1.02, 0.95, 0.9],
  [1.5, 1.01, 0.93, 1], [1.95, 0.99, 0.95, 1.08], [2.35, 0.95, 0.9, 1.08], [2.7, 0.82, 0.74, 0.98], [2.95, 0.56, 0.46, 0.7], [3.05, 0.02, 0.02, 0.02],
];

function ring(y: number): [number, number, number] {
  let i = 0;
  while (i < RINGS.length - 2 && y > RINGS[i + 1]![0]) i++;
  const a = RINGS[i]!;
  const b = RINGS[i + 1]!;
  const t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}

const spow = (v: number, p: number): number => Math.sign(v) * Math.abs(v) ** p;

/** 높이 y, 각도 a(앞이 0)의 머리 겉면. g만큼 띄운다 */
function at(y: number, a: number, g = 0): V {
  const [w, f, b] = ring(y);
  const c = spow(Math.cos(a), 0.8);
  return v3((w + g) * spow(Math.sin(a), 0.86), y, ((c > 0 ? f : b) + g) * c);
}

/** 얼굴 앞면의 (x, y) 자리. g만큼 앞으로 */
function face(x: number, y: number, g = 0): V {
  const [w, f] = ring(y);
  const s = Math.min(0.98, Math.abs(x) / w) ** (1 / 0.86);
  return v3(x, y, f * (1 - s * s) ** 0.4 + g);
}

const SKIN = 0xd9a37e;
const HAIR = [0x17171b, 0x24242b] as const;

/** 색마다 삼각형을 모은다. 면은 늘 머리 바깥을 보게 뒤집어 넣는다 */
class Faces {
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

  meshes(part: (color: number) => THREE.Material): THREE.Mesh[] {
    return [...this.byColor].map(([color, tris]) => {
      const g = new THREE.BufferGeometry();
      // 앞을 -z로 돌린다(180도 회전)
      g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap((p) => [-p.x * SCALE, p.y * SCALE + CHIN, -p.z * SCALE]), 3));
      g.computeVertexNormals();
      return new THREE.Mesh(g, part(color));
    });
  }
}

/** 피부색을 k만큼 밝게(+)·어둡게(-) */
function shade(k: number, tint?: number, amount = 0): number {
  const c = new THREE.Color(SKIN);
  if (tint !== undefined) c.lerp(new THREE.Color(tint), amount);
  return c.offsetHSL(0, 0, k).getHex();
}

function skull(f: Faces): void {
  const n = 14;
  const o = (k: number): number => (k * Math.PI * 2) / n;
  for (let i = 0; i < RINGS.length - 1; i++) {
    // 이마선 위는 머리카락 껍질에 가려진다
    if (RINGS[i]![0] >= 2.7) break;
    for (let j = 0; j < n; j++) {
      const p = [at(RINGS[i]![0], o(j)), at(RINGS[i]![0], o(j + 1)), at(RINGS[i + 1]![0], o(j + 1)), at(RINGS[i + 1]![0], o(j))] as const;
      const tris = (i + j) % 2 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
      tris.forEach((q, k) => {
        const [a, b, c] = q.map((x) => p[x]!) as [V, V, V];
        const y = (a.y + b.y + c.y) / 3;
        const x = Math.abs(a.x + b.x + c.x) / 3;
        const cheek = a.z + b.z + c.z > 1.2 && y > 0.85 && y < 1.5 && x > 0.45;
        const tone = (((i * 5 + j * 3 + k) % 3) - 1) * 0.012;
        f.tri(cheek ? shade(tone, 0xdc917a, 0.3) : shade(tone), a, b, c);
      });
    }
  }
}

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
  type P2 = readonly (readonly [number, number])[];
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

/** 이마 위로 올린 고글과 머리끈: 보는 방향이 멀리서도 보인다(v1.0.11 규칙) */
function goggles(f: Faces): void {
  const tilt = (y: number, a: number, g: number): V => {
    // 뒤로 갈수록 내려가는 띠
    const p = at(y, a, g);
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

/** AGENT H 머리 조각(머리 중심 기준 m, 앞 -z) */
export function headH(part: (color: number) => THREE.Material): THREE.Mesh[] {
  const f = new Faces();
  skull(f);
  nose(f);
  eyes(f);
  mouth(f);
  hair(f);
  goggles(f);
  for (const s of [-1, 1]) {
    const ear = new THREE.DodecahedronGeometry(0.17, 0).scale(0.45, 1.45, 0.8).translate(s, 1.28, -0.08).getAttribute('position');
    const p = (i: number): V => new THREE.Vector3().fromBufferAttribute(ear, i);
    for (let i = 0; i < ear.count; i += 3) f.tri(0xc88b66, p(i), p(i + 1), p(i + 2), v3(s, 1.28, -0.08));
  }
  // 눈 밑·이마의 점
  for (const [x, y] of [[0.46, 1.4], [-0.18, 2.24]] as const) f.fan(0x33201a, [face(x - 0.016, y, 0.02), face(x, y - 0.016, 0.02), face(x + 0.016, y, 0.02), face(x, y + 0.016, 0.02)]);
  // 목(짧고 가늘게: 옷깃 안으로 들어간다)
  const neck = (y: number, r: number): V[] => Array.from({ length: 11 }, (_, i) => v3(Math.sin((i * Math.PI) / 5) * r, y, Math.cos((i * Math.PI) / 5) * r - 0.12));
  f.strip(0xc48f6b, neck(-0.55, 0.62), neck(0.75, 0.58));
  return f.meshes(part);
}
