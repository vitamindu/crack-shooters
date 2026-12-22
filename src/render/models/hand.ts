/**
 * 매끈한 손(코드로 만든다): 뼈마디마다 끝이 둥근 원뿔을 두고 서로 부드럽게 이어 붙인 거리장(SDF)을 면으로 바꾼다.
 * 손 좌표(오른손, 미터): 원점 = 손목, +Y 손가락 쪽, +X 새끼손가락 쪽, +Z 손등 쪽.
 */
import * as THREE from 'three';

type P3 = readonly [number, number, number];

type HandZone = 'glove' | 'skin';

interface Bone {
  a: P3;
  b: P3;
  ra: number;
  rb: number;
  zone: HandZone;
}

/** 손가락 하나의 굽힘(도): 첫·둘째·셋째 마디 */
export type Curl = readonly [number, number, number];

export interface HandPose {
  index: Curl;
  middle: Curl;
  ring: Curl;
  pinky: Curl;
  /** 엄지 마디 자리(뿌리 다음 관절, 끝 관절, 끝) */
  thumb: readonly [P3, P3, P3];
}

export interface HandStyle {
  /** true면 손가락 끝 두 마디가 맨살인 반장갑 */
  fingerless: boolean;
}

const DEG = Math.PI / 180;

const FINGERS = {
  index: { root: [-0.027, 0.092, 0] as P3, len: [0.043, 0.026, 0.02], r: [0.0104, 0.0092, 0.0084, 0.0072], spread: -2 },
  middle: { root: [-0.006, 0.096, 0.002] as P3, len: [0.046, 0.03, 0.021], r: [0.0107, 0.0095, 0.0086, 0.0074], spread: 0 },
  ring: { root: [0.0145, 0.091, 0.0005] as P3, len: [0.042, 0.028, 0.021], r: [0.0102, 0.009, 0.0082, 0.0071], spread: 2 },
  pinky: { root: [0.033, 0.082, -0.004] as P3, len: [0.033, 0.021, 0.018], r: [0.0092, 0.008, 0.0072, 0.0063], spread: 5 },
} as const;
type FingerId = keyof typeof FINGERS;

/** 손가락 관절 네 점(뿌리 … 끝) */
export function fingerPoints(id: FingerId, curl: Curl): P3[] {
  const f = FINGERS[id];
  const out: P3[] = [f.root];
  let at: P3 = f.root;
  let bend = 0;
  const s = Math.sin(f.spread * DEG);
  for (let i = 0; i < 3; i++) {
    bend += curl[i]! * DEG;
    const l = f.len[i]!;
    at = [at[0] + s * Math.cos(bend) * l, at[1] + Math.cos(bend) * l, at[2] - Math.sin(bend) * l];
    out.push(at);
  }
  return out;
}

function fingerBones(id: FingerId, curl: Curl, style: HandStyle): Bone[] {
  const p = fingerPoints(id, curl);
  const r = FINGERS[id].r;
  return [0, 1, 2].map((i) => ({
    a: p[i]!, b: p[i + 1]!, ra: r[i]!, rb: r[i + 1]!, zone: style.fingerless && i > 0 ? 'skin' : 'glove',
  }));
}

/** 손바닥·손목·엄지 */
function bodyBones(pose: HandPose, style: HandStyle): Bone[] {
  const g: HandZone = 'glove';
  const [t1, t2, t3] = pose.thumb;
  const tipZone: HandZone = style.fingerless ? 'skin' : 'glove';
  return [
    { a: [-0.012, 0.004, 0], b: FINGERS.index.root, ra: 0.0195, rb: 0.0125, zone: g },
    { a: [-0.004, 0.004, 0.001], b: FINGERS.middle.root, ra: 0.0195, rb: 0.013, zone: g },
    { a: [0.006, 0.004, 0.001], b: FINGERS.ring.root, ra: 0.0195, rb: 0.0122, zone: g },
    { a: [0.013, 0.004, 0], b: FINGERS.pinky.root, ra: 0.019, rb: 0.0112, zone: g },
    // 새끼 쪽 두툼한 살
    { a: [0.018, 0.02, -0.01], b: [0.027, 0.06, -0.011], ra: 0.0145, rb: 0.0125, zone: g },
    // 엄지 뿌리 살과 엄지
    { a: [-0.014, 0.014, -0.008], b: t1, ra: 0.0185, rb: 0.0135, zone: g },
    { a: t1, b: t2, ra: 0.0128, rb: 0.0108, zone: g },
    { a: t2, b: t3, ra: 0.0106, rb: 0.0088, zone: tipZone },
    // 손목·팔
    { a: [-0.0085, 0, -0.001], b: [-0.011, -0.075, -0.002], ra: 0.0185, rb: 0.0215, zone: 'skin' },
    { a: [0.0085, 0, -0.001], b: [0.011, -0.075, -0.002], ra: 0.0185, rb: 0.0215, zone: 'skin' },
  ];
}

/** 점과 끝이 둥근 원뿔 사이의 거리와 뼈 위의 자리(0~1) */
function boneDist(b: Bone, x: number, y: number, z: number): number {
  const dx = b.b[0] - b.a[0];
  const dy = b.b[1] - b.a[1];
  const dz = b.b[2] - b.a[2];
  const px = x - b.a[0];
  const py = y - b.a[1];
  const pz = z - b.a[2];
  const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  const ex = px - dx * t;
  const ey = py - dy * t;
  const ez = pz - dz * t;
  return Math.sqrt(ex * ex + ey * ey + ez * ez) - (b.ra + (b.rb - b.ra) * t);
}

/** 부드러운 합치기 */
function smin(a: number, b: number, k: number): number {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function groupDist(list: readonly Bone[], k: number, x: number, y: number, z: number): number {
  let d = Infinity;
  for (const b of list) {
    const e = boneDist(b, x, y, z);
    d = d === Infinity ? e : smin(d, e, k);
  }
  return d;
}

const COLOR = {
  glove: new THREE.Color(0x343944),
  pad: new THREE.Color(0x59616f),
  hem: new THREE.Color(0x1c1f27),
  skin: new THREE.Color(0xd8a380),
};

/** 격자 한 칸(미터) */
const CELL = 0.0042;
const MIN: P3 = [-0.075, -0.05, -0.075];
const MAX: P3 = [0.062, 0.2, 0.034];

const step = (lo: number, hi: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/** 표면 위 점의 색: 장갑, 손마디 덧댐, 손목 끝단. 경계는 조금 번지게 해서 톱니가 보이지 않는다 */
function shade(all: readonly Bone[], knuckles: readonly P3[], x: number, y: number, z: number, out: THREE.Color): void {
  // 가장 가까운 장갑 뼈와 살 뼈의 거리 차이로 섞는다
  let glove = Infinity;
  let skin = Infinity;
  for (const b of all) {
    const d = boneDist(b, x, y, z);
    if (b.zone === 'glove') glove = Math.min(glove, d);
    else skin = Math.min(skin, d);
  }
  // 손목은 높이로 자른다
  const covered = y < 0.05 ? step(0, 0.005, y) : step(-0.0025, 0.0025, skin - glove);
  out.copy(COLOR.glove);
  let pad = 0;
  for (const k of knuckles) pad = Math.max(pad, 1 - step(0.005, 0.0095, Math.hypot(x - k[0], y - k[1], z - k[2])));
  out.lerp(COLOR.pad, pad);
  if (y < 0.05) out.lerp(COLOR.hem, 1 - step(0.007, 0.012, y));
  out.lerp(COLOR.skin, 1 - covered);
}

/** 거리장을 면으로(Surface Nets): 부호가 바뀌는 칸마다 점 하나를 두고 이웃 칸끼리 잇는다 */
export function handGeometry(pose: HandPose, style: HandStyle): THREE.BufferGeometry {
  const body = bodyBones(pose, style);
  const ids = Object.keys(FINGERS) as FingerId[];
  const fingers = ids.map((id) => fingerBones(id, pose[id], style));
  const all = [...body, ...fingers.flat()];
  // 손가락 첫 관절과 둘째 관절의 등 쪽
  const knuckles: P3[] = ids.flatMap((id) => {
    const p = fingerPoints(id, pose[id]);
    const r = FINGERS[id].r;
    const half = (pose[id][0] / 2) * DEG;
    const mid = (pose[id][0] + pose[id][1] / 2) * DEG;
    return [
      [p[0]![0], p[0]![1] + Math.sin(half) * r[0]!, p[0]![2] + Math.cos(half) * r[0]! * 1.2] as P3,
      [p[1]![0], p[1]![1] + Math.sin(mid) * r[1]!, p[1]![2] + Math.cos(mid) * r[1]!] as P3,
    ];
  });
  const field = (x: number, y: number, z: number): number => {
    const core = groupDist(body, 0.012, x, y, z);
    let d = core;
    // 손가락끼리는 붙이지 않고(골이 보이게) 손바닥과만 부드럽게 잇는다
    for (const f of fingers) d = Math.min(d, smin(core, groupDist(f, 0.0035, x, y, z), 0.007));
    return d;
  };

  const n = [0, 1, 2].map((i) => Math.ceil((MAX[i]! - MIN[i]!) / CELL) + 1) as [number, number, number];
  const at = (i: number, j: number, k: number): number => i + n[0] * (j + n[1] * k);
  const v = new Float32Array(n[0] * n[1] * n[2]);
  // 4칸 덩어리의 가운데가 면에서 멀면 덩어리 전체를 그 값으로 채운다(계산을 크게 줄인다)
  const B = 4;
  const far = CELL * B * 0.5 * Math.sqrt(3) + CELL * 2 + 0.004;
  for (let k0 = 0; k0 < n[2]; k0 += B) for (let j0 = 0; j0 < n[1]; j0 += B) for (let i0 = 0; i0 < n[0]; i0 += B) {
    const mid = (B - 1) / 2;
    const c = field(MIN[0] + (i0 + mid) * CELL, MIN[1] + (j0 + mid) * CELL, MIN[2] + (k0 + mid) * CELL);
    const skip = Math.abs(c) > far;
    for (let k = k0; k < Math.min(k0 + B, n[2]); k++) for (let j = j0; j < Math.min(j0 + B, n[1]); j++) for (let i = i0; i < Math.min(i0 + B, n[0]); i++) {
      v[at(i, j, k)] = skip ? c : field(MIN[0] + i * CELL, MIN[1] + j * CELL, MIN[2] + k * CELL);
    }
  }

  const pos: number[] = [];
  const cell = new Int32Array(v.length).fill(-1);
  const corners = [0, 1].flatMap((c) => [0, 1].flatMap((b) => [0, 1].map((a) => [a, b, c] as const)));
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let mask = 0;
    corners.forEach(([a, b, c], q) => {
      if (v[at(i + a, j + b, k + c)]! < 0) mask |= 1 << q;
    });
    if (mask === 0 || mask === 255) continue;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let m = 0;
    for (let q = 0; q < 8; q++) for (const bit of [1, 2, 4]) {
      if (q & bit) continue;
      const w = q | bit;
      if (((mask >> q) & 1) === ((mask >> w) & 1)) continue;
      const [a0, b0, c0] = corners[q]!;
      const [a1, b1, c1] = corners[w]!;
      const d0 = v[at(i + a0, j + b0, k + c0)]!;
      const t = d0 / (d0 - v[at(i + a1, j + b1, k + c1)]!);
      sx += a0 + (a1 - a0) * t;
      sy += b0 + (b1 - b0) * t;
      sz += c0 + (c1 - c0) * t;
      m++;
    }
    cell[at(i, j, k)] = pos.length / 3;
    pos.push(MIN[0] + (i + sx / m) * CELL, MIN[1] + (j + sy / m) * CELL, MIN[2] + (k + sz / m) * CELL);
  }

  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c);
    else index.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = v[at(i, j, k)]! < 0;
    if (s !== v[at(i + 1, j, k)]! < 0) quad(cell[at(i, j - 1, k - 1)]!, cell[at(i, j, k - 1)]!, cell[at(i, j, k)]!, cell[at(i, j - 1, k)]!, !s);
    if (s !== v[at(i, j + 1, k)]! < 0) quad(cell[at(i - 1, j, k - 1)]!, cell[at(i - 1, j, k)]!, cell[at(i, j, k)]!, cell[at(i, j, k - 1)]!, !s);
    if (s !== v[at(i, j, k + 1)]! < 0) quad(cell[at(i - 1, j - 1, k)]!, cell[at(i, j - 1, k)]!, cell[at(i, j, k)]!, cell[at(i - 1, j, k)]!, !s);
  }

  const count = pos.length / 3;
  const normal = new Float32Array(pos.length);
  const color = new Float32Array(pos.length);
  const e = 0.0008;
  const c = new THREE.Color();
  for (let q = 0; q < count; q++) {
    const x = pos[q * 3]!;
    const y = pos[q * 3 + 1]!;
    const z = pos[q * 3 + 2]!;
    const nx = field(x + e, y, z) - field(x - e, y, z);
    const ny = field(x, y + e, z) - field(x, y - e, z);
    const nz = field(x, y, z + e) - field(x, y, z - e);
    const l = Math.hypot(nx, ny, nz) || 1;
    normal.set([nx / l, ny / l, nz / l], q * 3);
    shade(all, knuckles, x, y, z, c);
    color.set([c.r, c.g, c.b], q * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.setIndex(index);
  return geo;
}
