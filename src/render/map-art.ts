/**
 * 맵 벽·바닥 그림과 소품 모델(v1.8.0). tools/blender/의 코드로 직접 만든 것이다.
 * 게임을 켜면 뒤에서 받아 오고, 못 받으면 코드로 그린 예전 무늬·상자가 그대로 나온다.
 */
import * as THREE from 'three';
import type { Aabb } from '../game/map';
import { propMaterial, SUN_POS, sunProbe } from './sun-bake';

const TEXTURES = {
  wallSand: new URL('../assets/map/wall-sand.webp', import.meta.url).href,
  wallMoss: new URL('../assets/map/wall-moss.webp', import.meta.url).href,
  wallTide: new URL('../assets/map/wall-tide.webp', import.meta.url).href,
  wallForge: new URL('../assets/map/wall-forge.webp', import.meta.url).href,
  wallCoral: new URL('../assets/map/wall-coral.webp', import.meta.url).href,
  wallSage: new URL('../assets/map/wall-sage.webp', import.meta.url).href,
  wallTower: new URL('../assets/map/wall-tower.webp', import.meta.url).href,
  floorRoad: new URL('../assets/map/floor-road.webp', import.meta.url).href,
  floorSand: new URL('../assets/map/floor-sand.webp', import.meta.url).href,
  floorTemple: new URL('../assets/map/floor-temple.webp', import.meta.url).href,
  floorTide: new URL('../assets/map/floor-tide.webp', import.meta.url).href,
  floorForge: new URL('../assets/map/floor-forge.webp', import.meta.url).href,
  skyDay: new URL('../assets/map/sky-day.webp', import.meta.url).href,
  skyDesert: new URL('../assets/map/sky-desert.webp', import.meta.url).href,
  skyTemple: new URL('../assets/map/sky-temple.webp', import.meta.url).href,
  skyTide: new URL('../assets/map/sky-tide.webp', import.meta.url).href,
  skyForge: new URL('../assets/map/sky-forge.webp', import.meta.url).href,
} as const;
export type MapTexture = keyof typeof TEXTURES;
const MODELS_URL = new URL('../assets/map/props.bin', import.meta.url).href;

const textures = new Map<MapTexture, THREE.Texture>();

/** 받아 둔 맵 그림. 아직 없으면 null */
export function mapTexture(name: MapTexture): THREE.Texture | null {
  return textures.get(name) ?? null;
}

interface Model {
  pos: Float32Array;
  nor: Float32Array;
  col: Uint16Array;
  index: Uint16Array;
}
let models: Map<string, Model> | null = null;

/** tools/blender/pack.py가 묶은 파일을 푼다 */
export function unpackModels(data: ArrayBuffer): Map<string, Model> {
  const headLen = new DataView(data).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, headLen))) as Record<string, {
    v: number; i: number; min: number[]; max: number[]; pos: number; nor: number; col: number; idx: number;
  }>;
  const at = 4 + headLen;
  const out = new Map<string, Model>();
  for (const [name, m] of Object.entries(head)) {
    const pos = Float32Array.from(new Uint16Array(data, at + m.pos, m.v * 3), (q, i) => m.min[i % 3]! + (q / 65535) * (m.max[i % 3]! - m.min[i % 3]!));
    const nor = Float32Array.from(new Int8Array(data, at + m.nor, m.v * 3), (q) => q / 127);
    // 어두운 색이 뭉개지지 않게 제곱근으로 담아 두었다
    const col = Uint16Array.from(new Uint8Array(data, at + m.col, m.v * 3), (q) => Math.round((q / 255) ** 2 * 65535));
    out.set(name, { pos, nor, col, index: new Uint16Array(data, at + m.idx, m.i) });
  }
  return out;
}

export function hasMapModels(): boolean {
  return models !== null;
}

let loading: Promise<void> | null = null;

/** 그림과 모델을 한 번만 받는다. 일부를 못 받아도 끝난다 */
export function loadMapArt(): Promise<void> {
  loading ??= (async () => {
    const loader = new THREE.TextureLoader();
    await Promise.all([
      ...(Object.keys(TEXTURES) as MapTexture[]).map(async (k) => {
        const tex = await loader.loadAsync(TEXTURES[k]).catch(() => null);
        if (!tex) return;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        textures.set(k, tex);
      }),
      (async () => {
        const res = await fetch(MODELS_URL).catch(() => null);
        if (res?.ok) models = unpackModels(await res.arrayBuffer());
      })().catch(() => undefined),
    ]);
  })();
  return loading;
}

const GLOW_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });

interface Placed {
  model: string;
  at: readonly [number, number, number];
  scale: readonly [number, number, number];
  turn: number;
  /** 이 소품이 채우는 충돌 상자(안 보이는 면을 찾을 때 자기 자신은 뺀다) */
  own?: Aabb;
  /** 쌓인 상자: 위·아래에 다른 상자가 있으면 맞닿은 면을 뺀다 */
  above?: boolean;
  below?: boolean;
}

/** 모아 붙일 도형 조각. 색의 네 번째 값은 햇빛이 닿는 정도 */
interface Part {
  pos: Float32Array;
  nor: Int8Array;
  col: Uint16Array;
  index: ArrayLike<number>;
}

/** 놓인 소품들을 모아 한 번에 그린다. 네 구역으로 나눠 안 보이는 쪽은 그리지 않는다 */
export class PropBatch {
  private readonly items: Placed[] = [];
  private readonly shapes: { g: THREE.BufferGeometry; color: THREE.Color; flat: boolean }[] = [];

  add(model: string, at: Placed['at'], scale: number | Placed['scale'] = 1, turn = 0, more: Pick<Placed, 'own' | 'above' | 'below'> = {}): void {
    const s = typeof scale === 'number' ? [scale, scale, scale] as const : scale;
    this.items.push({ model, at, scale: s, turn, ...more });
    if (models?.has(`${model}_glow`)) this.items.push({ model: `${model}_glow`, at, scale: s, turn });
  }

  /** 코드로 만든 한 가지 색 도형(이미 제자리에 놓인 것) */
  addShape(g: THREE.BufferGeometry, color: THREE.Color, flat: boolean): void {
    this.shapes.push({ g, color, flat });
  }

  build(boxes: readonly Aabb[]): THREE.Mesh[] {
    const lit = sunProbe(boxes);
    const groups = new Map<string, Part[]>();
    const put = (key: string, part: Part): void => {
      const list = groups.get(key) ?? [];
      list.push(part);
      groups.set(key, list);
    };
    const zone = (x: number, z: number): string => `${x < 0 ? 0 : 1}${z < 0 ? 0 : 1}`;
    for (const p of this.items) {
      const m = models?.get(p.model);
      if (!m) continue;
      const glow = p.model.endsWith('_glow');
      const part = placeModel(m, p);
      if (!glow) {
        shade(part, lit);
        part.index = visibleFaces(part, p, boxes);
      }
      put(glow ? 'glow' : zone(p.at[0], p.at[2]), part);
    }
    for (const { g, color, flat } of this.shapes) {
      const part = shapePart(g, color, flat);
      shade(part, lit);
      g.computeBoundingBox();
      const c = g.boundingBox!.getCenter(new THREE.Vector3());
      put(zone(c.x, c.z), part);
      g.dispose();
    }
    return [...groups].map(([key, list]) => {
      const mesh = new THREE.Mesh(joinParts(list), key === 'glow' ? GLOW_MAT : propMaterial());
      mesh.castShadow = key !== 'glow';
      mesh.name = `art:${key}`;
      return mesh;
    });
  }
}

function placeModel(m: Model, p: Placed): Part {
  const n = m.pos.length / 3;
  const pos = new Float32Array(n * 3);
  const nor = new Int8Array(n * 4);
  const col = new Uint16Array(n * 4).fill(65535);
  const [sx, sy, sz] = p.scale;
  const c = Math.cos(p.turn);
  const s = Math.sin(p.turn);
  for (let i = 0; i < n; i++) {
    const x = m.pos[i * 3]! * sx;
    const z = m.pos[i * 3 + 2]! * sz;
    pos[i * 3] = p.at[0] + x * c + z * s;
    pos[i * 3 + 1] = p.at[1] + m.pos[i * 3 + 1]! * sy;
    pos[i * 3 + 2] = p.at[2] - x * s + z * c;
    // 한쪽으로만 늘린 모델은 법선을 거꾸로 줄여야 빛이 맞는다
    const nx = m.nor[i * 3]! / sx;
    const ny = m.nor[i * 3 + 1]! / sy;
    const nz = m.nor[i * 3 + 2]! / sz;
    const l = 127 / Math.max(1e-6, Math.hypot(nx, ny, nz));
    nor[i * 4] = Math.round((nx * c + nz * s) * l);
    nor[i * 4 + 1] = Math.round(ny * l);
    nor[i * 4 + 2] = Math.round((nz * c - nx * s) * l);
    for (let k = 0; k < 3; k++) col[i * 4 + k] = m.col[i * 3 + k]!;
  }
  return { pos, nor, col, index: m.index };
}

function shapePart(g: THREE.BufferGeometry, color: THREE.Color, flat: boolean): Part {
  const src = flat && g.index ? g.toNonIndexed() : g;
  if (flat) src.computeVertexNormals();
  const n = src.getAttribute('position').count;
  const normal = src.getAttribute('normal');
  const nor = new Int8Array(n * 4);
  const col = new Uint16Array(n * 4).fill(65535);
  for (let i = 0; i < n; i++) {
    nor.set([Math.round(normal.getX(i) * 127), Math.round(normal.getY(i) * 127), Math.round(normal.getZ(i) * 127)], i * 4);
    col.set([color.r * 65535, color.g * 65535, color.b * 65535], i * 4);
  }
  return { pos: src.getAttribute('position').array as Float32Array, nor, col, index: src.index ? src.index.array : Array.from({ length: n }, (_, i) => i) };
}

/** 꼭짓점마다 햇빛이 닿는지 적는다(해를 등진 면은 어차피 0이라 건너뛴다) */
function shade(p: Part, lit: (x: number, y: number, z: number) => number): void {
  const [dx, dy, dz] = SUN_POS;
  for (let i = 0; i < p.pos.length / 3; i++) {
    const nx = p.nor[i * 4]! / 127;
    const ny = p.nor[i * 4 + 1]! / 127;
    const nz = p.nor[i * 4 + 2]! / 127;
    if (nx * dx + ny * dy + nz * dz <= 0) continue;
    // 상자 겉면보다 살짝 들어간 판자도 제 상자에 가려지지 않게 바깥에서 잰다
    p.col[i * 4 + 3] = 65535 * lit(p.pos[i * 3]! + nx * 0.1, p.pos[i * 3 + 1]! + ny * 0.1, p.pos[i * 3 + 2]! + nz * 0.1);
  }
}

/** 벽·바닥·다른 상자에 파묻혀 절대 보이지 않는 삼각형을 뺀다 */
function visibleFaces(p: Part, placed: Placed, boxes: readonly Aabb[]): number[] {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.pos.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3]!, p.pos[i]!);
    hi[i % 3] = Math.max(hi[i % 3]!, p.pos[i]!);
  }
  const near = boxes.filter((b) => b !== placed.own && [0, 1, 2].every((k) => b.min[k]! < hi[k]! + 0.1 && b.max[k]! > lo[k]! - 0.1));
  const h = hi[1]! - lo[1]!;
  const out: number[] = [];
  for (let t = 0; t < p.index.length; t += 3) {
    const tri = [p.index[t]!, p.index[t + 1]!, p.index[t + 2]!];
    const joint = tri.every((i) => {
      const up = p.nor[i * 4 + 1]! / 127;
      const y = (p.pos[i * 3 + 1]! - lo[1]!) / h;
      return (placed.above && up > 0.9 && y > 0.93) || (placed.below && up < -0.9 && y < 0.07);
    });
    const buried = near.some((b) => tri.every((i) => [0, 1, 2].every((k) => {
      const v = p.pos[i * 3 + k]! + (p.nor[i * 4 + k]! / 127) * 0.05;
      return v > b.min[k]! && v < b.max[k]!;
    })));
    if (!joint && !buried) out.push(...tri);
  }
  return out;
}

function joinParts(parts: readonly Part[]): THREE.BufferGeometry {
  // 안 쓰는 꼭짓점은 버린다
  let verts = 0;
  let count = 0;
  const maps = parts.map((p) => {
    const to = new Int32Array(p.pos.length / 3).fill(-1);
    for (let i = 0; i < p.index.length; i++) if (to[p.index[i]!]! < 0) to[p.index[i]!] = verts++;
    count += p.index.length;
    return to;
  });
  const pos = new Float32Array(verts * 3);
  const nor = new Int8Array(verts * 4);
  const col = new Uint16Array(verts * 4);
  const index = new Uint32Array(count);
  let at = 0;
  parts.forEach((p, k) => {
    const to = maps[k]!;
    to.forEach((v, i) => {
      if (v < 0) return;
      for (let j = 0; j < 3; j++) pos[v * 3 + j] = p.pos[i * 3 + j]!;
      for (let j = 0; j < 4; j++) {
        nor[v * 4 + j] = p.nor[i * 4 + j]!;
        col[v * 4 + j] = p.col[i * 4 + j]!;
      }
    });
    for (let i = 0; i < p.index.length; i++) index[at++] = to[p.index[i]!]!;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

export interface CratePart {
  model: 'crate' | 'crate_long' | 'crate_cloth';
  at: [number, number, number];
  scale: [number, number, number];
  turn: number;
}

/** 상자 모델의 몸통 크기(m). 천은 몸통 밖으로 나온다 */
const CRATE_BODY = { crate: [1.2, 1.2, 1.2], crate_long: [2.4, 1.2, 1.2], crate_cloth: [1.4, 1.4, 1.4] } as const;

/** 충돌 상자 하나를 상자 모델로 꽉 채운다. 높은 것은 쌓은 모양이 되고, 겉 크기는 충돌 상자와 같다 */
export function cratesFor(b: Aabb, seed: number): CratePart[] {
  const w = b.max[0] - b.min[0];
  const h = b.max[1] - b.min[1];
  const d = b.max[2] - b.min[2];
  const side = Math.min(w, d);
  const layers = Math.max(1, Math.round(h / Math.max(side * 0.85, 0.9)));
  const lh = h / layers;
  const long = Math.max(w, d) / side >= 1.5;
  return Array.from({ length: layers }, (_, i) => {
    const cloth = !long && i === layers - 1 && lh >= 0.9 && seed % 3 === 0;
    const model = long ? 'crate_long' : cloth ? 'crate_cloth' : 'crate';
    // 쌓인 상자가 똑같아 보이지 않게 층마다 돌린다
    const quarter = long ? (d > w ? 1 : 0) + 2 * ((seed + i) % 2) : (seed + i) % 4;
    const [bw, bh, bd] = CRATE_BODY[model];
    const [fw, fd] = quarter % 2 ? [d, w] : [w, d];
    return {
      model,
      at: [(b.min[0] + b.max[0]) / 2, b.min[1] + i * lh, (b.min[2] + b.max[2]) / 2],
      scale: [fw / bw, lh / bh, fd / bd],
      turn: (quarter * Math.PI) / 2,
    };
  });
}
