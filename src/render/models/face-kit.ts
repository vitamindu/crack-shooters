/**
 * 캐릭터 얼굴을 만드는 도구(§P): 각진(로우폴리) 머리 겉면, 삼각형 모으기, 이마 위 고글.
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
