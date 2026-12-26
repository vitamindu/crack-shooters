/**
 * 맵 벽·바닥 그림과 소품 모델(v1.8.0). tools/blender/의 코드로 직접 만든 것이다.
 * 게임을 켜면 뒤에서 받아 오고, 못 받으면 코드로 그린 예전 무늬·상자가 그대로 나온다.
 */
import * as THREE from 'three';
import type { Aabb } from '../game/map';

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

const PROP_MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
const GLOW_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });

interface Placed {
  model: string;
  at: readonly [number, number, number];
  scale: readonly [number, number, number];
  turn: number;
}

/** 놓인 소품들을 모아 한 번에 그린다. 네 구역으로 나눠 안 보이는 쪽은 그리지 않는다 */
export class PropBatch {
  private readonly items: Placed[] = [];

  add(model: string, at: Placed['at'], scale: number | Placed['scale'] = 1, turn = 0): void {
    const s = typeof scale === 'number' ? [scale, scale, scale] as const : scale;
    this.items.push({ model, at, scale: s, turn });
    if (models?.has(`${model}_glow`)) this.items.push({ model: `${model}_glow`, at, scale: s, turn });
  }

  build(): THREE.Mesh[] {
    if (!models) return [];
    const groups = new Map<string, Placed[]>();
    for (const p of this.items) {
      const glow = p.model.endsWith('_glow');
      const key = glow ? 'glow' : `${p.at[0] < 0 ? 0 : 1}${p.at[2] < 0 ? 0 : 1}`;
      const list = groups.get(key) ?? [];
      list.push(p);
      groups.set(key, list);
    }
    return [...groups].map(([key, list]) => {
      const mesh = new THREE.Mesh(mergePlaced(list, models!), key === 'glow' ? GLOW_MAT : PROP_MAT);
      mesh.castShadow = mesh.receiveShadow = key !== 'glow';
      mesh.name = `art:${key}`;
      return mesh;
    });
  }
}

function mergePlaced(list: readonly Placed[], from: Map<string, Model>): THREE.BufferGeometry {
  const parts = list.map((p) => ({ p, m: from.get(p.model)! }));
  const verts = parts.reduce((n, { m }) => n + m.pos.length / 3, 0);
  const pos = new Float32Array(verts * 3);
  const nor = new Int8Array(verts * 4);
  const col = new Uint16Array(verts * 4).fill(65535);
  const index = new Uint32Array(parts.reduce((n, { m }) => n + m.index.length, 0));
  let v = 0;
  let k = 0;
  for (const { p, m } of parts) {
    const [sx, sy, sz] = p.scale;
    const c = Math.cos(p.turn);
    const s = Math.sin(p.turn);
    const n = m.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const x = m.pos[i * 3]! * sx;
      const z = m.pos[i * 3 + 2]! * sz;
      pos.set([p.at[0] + x * c + z * s, p.at[1] + m.pos[i * 3 + 1]! * sy, p.at[2] - x * s + z * c], (v + i) * 3);
      // 한쪽으로만 늘린 모델은 법선을 거꾸로 줄여야 빛이 맞는다
      const nx = m.nor[i * 3]! / sx;
      const ny = m.nor[i * 3 + 1]! / sy;
      const nz = m.nor[i * 3 + 2]! / sz;
      const l = 127 / Math.max(1e-6, Math.hypot(nx, ny, nz));
      nor.set([Math.round((nx * c + nz * s) * l), Math.round(ny * l), Math.round((nz * c - nx * s) * l)], (v + i) * 4);
      col.set(m.col.subarray(i * 3, i * 3 + 3), (v + i) * 4);
    }
    for (let i = 0; i < m.index.length; i++) index[k + i] = v + m.index[i]!;
    v += n;
    k += m.index.length;
  }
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
