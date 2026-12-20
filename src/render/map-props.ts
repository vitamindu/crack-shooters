/**
 * 맵 비충돌 입체 건축 디테일 & 환경 소품(에셋 없음, 코드 생성 로우폴리).
 * 충돌 박스를 바꾸지 않고 상자 천 덮개·목재 프레임·건물 들보·창문·바닥 돌 타일·외곽 야자수를 재질별로 합쳐 그린다.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MapBox, MapData } from '../game/map';
import { createRng } from '../game/rng';

type Bucket =
  | 'darkWood'
  | 'tarp'
  | 'parapet'
  | 'windowDark'
  | 'stoneTile'
  | 'palmTrunk'
  | 'palmLeaf'
  | 'terracotta';

const MATS: Record<Bucket, THREE.MeshLambertMaterial> = {
  darkWood: new THREE.MeshLambertMaterial({ color: 0x5d371c }),
  tarp: new THREE.MeshLambertMaterial({ color: 0xd9b37c, flatShading: true }),
  parapet: new THREE.MeshLambertMaterial({ color: 0xc2b6a3 }),
  windowDark: new THREE.MeshLambertMaterial({ color: 0x2b231d }),
  stoneTile: new THREE.MeshLambertMaterial({ color: 0xc49c68 }),
  palmTrunk: new THREE.MeshLambertMaterial({ color: 0x7a4e2d, flatShading: true }),
  palmLeaf: new THREE.MeshLambertMaterial({ color: 0x5c8f35, flatShading: true }),
  terracotta: new THREE.MeshLambertMaterial({ color: 0xb85e3c }),
};

function pushBox(list: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number, ry = 0): void {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry !== 0) g.rotateY(ry);
  g.translate(x, y, z);
  list.push(g);
}

/** 목재 상자(crate)에 입체 모서리 프레임과 천 덮개(tarp)를 올린다 */
function decorateCrate(b: MapBox, buckets: Record<Bucket, THREE.BufferGeometry[]>, rng: ReturnType<typeof createRng>): void {
  const w = b.max[0] - b.min[0];
  const h = b.max[1] - b.min[1];
  const d = b.max[2] - b.min[2];
  const cx = (b.min[0] + b.max[0]) / 2;
  const cy = (b.min[1] + b.max[1]) / 2;
  const cz = (b.min[2] + b.max[2]) / 2;

  // 네 모서리 입체 목재 기둥
  const post = 0.07;
  const inset = 0.015;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushBox(
        buckets.darkWood,
        post, h + 0.01, post,
        cx + sx * (w / 2 - post / 2 + inset),
        cy,
        cz + sz * (d / 2 - post / 2 + inset),
      );
    }
  }
  // 상/하 테두리 띠
  const rim = 0.055;
  for (const ry of [b.min[1] + rim / 2, b.max[1] - rim / 2]) {
    pushBox(buckets.darkWood, w + 0.025, rim, rim, cx, ry, b.min[2] + rim / 2 - inset);
    pushBox(buckets.darkWood, w + 0.025, rim, rim, cx, ry, b.max[2] - rim / 2 + inset);
    pushBox(buckets.darkWood, rim, rim, d + 0.025, b.min[0] + rim / 2 - inset, ry, cz);
    pushBox(buckets.darkWood, rim, rim, d + 0.025, b.max[0] - rim / 2 + inset, ry, cz);
  }

  // 바닥 주변 돌 타일 조각
  if (b.min[1] <= 0.05) {
    for (let i = 0; i < 4; i++) {
      const tw = rng.range(0.35, 0.7);
      const td = rng.range(0.35, 0.7);
      const tx = cx + rng.range(-w * 0.7, w * 0.7);
      const tz = cz + rng.range(-d * 0.7, d * 0.7);
      pushBox(buckets.stoneTile, tw, 0.02, td, tx, 0.01, tz, rng.range(-0.15, 0.15));
    }
  }

  // 일정 크기 이상 상자 위에 로우폴리 베이지 천 덮개(tarp)
  if (w >= 0.9 && d >= 0.9 && h >= 0.9) {
    const topY = b.max[1] + 0.025;
    pushBox(buckets.tarp, w + 0.08, 0.05, d + 0.08, cx, topY, cz);
    const drape = Math.min(0.28, h * 0.25);
    const th = 0.04;
    // 네 면 스커트(살짝 처진 느낌)
    pushBox(buckets.tarp, w + 0.08, drape, th, cx, topY - drape / 2, b.min[2] - 0.03);
    pushBox(buckets.tarp, w + 0.08, drape, th, cx, topY - drape / 2, b.max[2] + 0.03);
    pushBox(buckets.tarp, th, drape, d + 0.08, b.min[0] - 0.03, topY - drape / 2, cz);
    pushBox(buckets.tarp, th, drape, d + 0.08, b.max[0] + 0.03, topY - drape / 2, cz);
  }
}

/** 대형 건물 블록(높이 ≥ 5m)에 돌출 들보·파라펫·창문·석재 장식을 붙인다 */
function decorateBuilding(b: MapBox, buckets: Record<Bucket, THREE.BufferGeometry[]>, rng: ReturnType<typeof createRng>): void {
  const w = b.max[0] - b.min[0];
  const h = b.max[1] - b.min[1];
  const d = b.max[2] - b.min[2];
  if (h < 5 || (w < 3 && d < 3)) return;
  const cx = (b.min[0] + b.max[0]) / 2;
  const cz = (b.min[2] + b.max[2]) / 2;
  const top = b.max[1];

  // 상단 파라펫 테두리(두께 0.18m, 높이 0.22m)
  const ph = 0.22;
  const pt = 0.18;
  pushBox(buckets.parapet, w + 0.08, ph, pt, cx, top + ph / 2, b.min[2] + pt / 2 - 0.02);
  pushBox(buckets.parapet, w + 0.08, ph, pt, cx, top + ph / 2, b.max[2] - pt / 2 + 0.02);
  pushBox(buckets.parapet, pt, ph, d + 0.08, b.min[0] + pt / 2 - 0.02, top + ph / 2, cz);
  pushBox(buckets.parapet, pt, ph, d + 0.08, b.max[0] - pt / 2 + 0.02, top + ph / 2, cz);

  // 상단 돌출 목재 들보 끝(레퍼런스 1의 갈색 들보 그림자)
  const beamY = top - 0.65;
  const beamStep = 2.4;
  if (w >= 4 && w <= 26) {
    for (let x = b.min[0] + 1.2; x <= b.max[0] - 1.2; x += beamStep) {
      pushBox(buckets.darkWood, 0.2, 0.24, 0.42, x, beamY, b.min[2] - 0.16);
      pushBox(buckets.darkWood, 0.2, 0.24, 0.42, x, beamY, b.max[2] + 0.16);
    }
  }
  if (d >= 4 && d <= 26) {
    for (let z = b.min[2] + 1.2; z <= b.max[2] - 1.2; z += beamStep) {
      pushBox(buckets.darkWood, 0.42, 0.24, 0.2, b.min[0] - 0.16, beamY, z);
      pushBox(buckets.darkWood, 0.42, 0.24, 0.2, b.max[0] + 0.16, beamY, z);
    }
  }

  // 장식 창문(지상 2.6m 위, 건물 크기에 따라 1~2개)
  const winY = 3.2;
  if (h >= 6 && w >= 6 && w <= 24) {
    for (const faceZ of [b.min[2] - 0.02, b.max[2] + 0.02]) {
      const count = w >= 14 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const wx = b.min[0] + ((i + 1) * w) / (count + 1);
        pushBox(buckets.windowDark, 1.0, 1.4, 0.08, wx, winY, faceZ);
        pushBox(buckets.darkWood, 1.18, 0.12, 0.14, wx, winY + 0.72, faceZ);
        pushBox(buckets.darkWood, 1.18, 0.12, 0.14, wx, winY - 0.72, faceZ);
        pushBox(buckets.darkWood, 0.1, 1.4, 0.12, wx - 0.54, winY, faceZ);
        pushBox(buckets.darkWood, 0.1, 1.4, 0.12, wx + 0.54, winY, faceZ);
      }
    }
  }
  // 간헐적 돌출 석재 악센트
  if (w >= 5 && w <= 24 && rng.next() > 0.35) {
    const sx = b.min[0] + rng.range(1.2, w - 1.2);
    const sy = rng.range(1.8, 4.6);
    pushBox(buckets.parapet, 0.55, 0.24, 0.1, sx, sy, b.max[2] + 0.04);
  }
}

/** 로우폴리 야자수 1그루(구부러진 다단 줄기 + 방사형 8갈래 잎) */
function addPalmTree(
  x: number, y: number, z: number, height: number, leanAngle: number,
  buckets: Record<Bucket, THREE.BufferGeometry[]>,
): void {
  const segs = 7;
  const stepH = height / segs;
  let cx = x;
  let cy = y;
  let cz = z;
  const lx = Math.cos(leanAngle);
  const lz = Math.sin(leanAngle);

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const rBot = 0.26 * (1 - t0 * 0.42);
    const rTop = 0.26 * (1 - t1 * 0.42);
    const cyl = new THREE.CylinderGeometry(rTop, rBot, stepH * 1.05, 6);
    const bend = 0.14 * (i + 0.5);
    const nx = cx + lx * bend * 0.12;
    const nz = cz + lz * bend * 0.12;
    cyl.rotateZ(-lx * 0.06 * i);
    cyl.rotateX(lz * 0.06 * i);
    cyl.translate((cx + nx) / 2, cy + stepH / 2, (cz + nz) / 2);
    buckets.palmTrunk.push(cyl);
    cx = nx;
    cy += stepH;
    cz = nz;
  }

  // 방사형 8갈래 로우폴리 잎사귀
  const frondCount = 8;
  for (let i = 0; i < frondCount; i++) {
    const a = (i / frondCount) * Math.PI * 2 + leanAngle;
    const len = 2.1 + (i % 2) * 0.4;
    // 2단으로 꺾이는 잎(안쪽 올라갔다 바깥쪽 처짐)
    const g1 = new THREE.BoxGeometry(0.42, 0.06, len * 0.55);
    g1.translate(0, 0, len * 0.275);
    g1.rotateX(-0.22);
    g1.rotateY(a);
    g1.translate(cx, cy + 0.05, cz);
    buckets.palmLeaf.push(g1);

    const midX = cx + Math.sin(a) * len * 0.5;
    const midY = cy + 0.05 + Math.sin(0.22) * len * 0.52;
    const midZ = cz + Math.cos(a) * len * 0.5;
    const g2 = new THREE.BoxGeometry(0.32, 0.05, len * 0.52);
    g2.translate(0, 0, len * 0.26);
    g2.rotateX(0.36);
    g2.rotateY(a);
    g2.translate(midX, midY, midZ);
    buckets.palmLeaf.push(g2);
  }

  // 화단 테두리
  pushBox(buckets.terracotta, 1.15, 0.28, 1.15, x, y + 0.14, z);
}

/** 맵 데이터로부터 비충돌 건축 디테일·환경 소품 그룹을 생성한다 */
export function buildMapProps(map: MapData): THREE.Group {
  const group = new THREE.Group();
  group.name = `props:${map.id}`;
  const rng = createRng(map.id.length * 1337 + 42);

  const buckets: Record<Bucket, THREE.BufferGeometry[]> = {
    darkWood: [],
    tarp: [],
    parapet: [],
    windowDark: [],
    stoneTile: [],
    palmTrunk: [],
    palmLeaf: [],
    terracotta: [],
  };

  for (const b of map.boxes) {
    if (b.mat === 'crate') {
      decorateCrate(b, buckets, rng);
    } else if (
      b.mat === 'brick' || b.mat === 'concrete' || b.mat === 'wall'
      || b.mat === 'shadeCoral' || b.mat === 'shadeSage' || b.mat === 'shadeTower'
    ) {
      decorateBuilding(b, buckets, rng);
    }
  }

  // TWINROOF 외곽 구석·옥상 화단 로우폴리 야자수(플레이어 동선 바깥)
  if (map.id === 'twinroof') {
    const palms: [number, number, number, number, number][] = [
      [-32.4, 0, 24.4, 6.2, 0.6],
      [32.4, 0, 24.4, 5.8, 2.5],
      [-32.4, 0, -24.4, 6.5, -0.7],
      [32.4, 0, -24.4, 6.0, -2.4],
      [-14.5, 7, 14.2, 4.6, 0.9],
      [14.5, 7, 14.2, 4.9, 2.2],
      [-10.5, 7, -14.2, 4.8, -0.8],
      [10.5, 7, -14.2, 4.5, -2.3],
    ];
    for (const [x, y, z, h, lean] of palms) {
      addPalmTree(x, y, z, h, lean, buckets);
    }
  }

  // SHADE 외곽 도심 스카이라인(북중앙 코랄 고층 빌딩·동쪽 화이트 미래형 초고층 타워·가로수)
  if (map.id === 'shade') {
    // 북중앙 코랄 고층 아파트 랜드마크(비충돌 배경)
    pushBox(buckets.terracotta, 18, 26, 10, 0, 25, -18.5);
    pushBox(buckets.parapet, 19, 1.0, 11, 0, 38.5, -18.5);
    pushBox(buckets.windowDark, 6, 4.5, 5, -3, 41, -18.5);
    for (let row = 0; row < 5; row++) {
      for (let col = -2; col <= 2; col++) {
        pushBox(buckets.windowDark, 1.9, 1.4, 0.25, col * 3.1, 15 + row * 4.2, -13.4);
      }
    }
    // 동쪽 A측 초고층 미래형 화이트 타워(맵 바깥 배경)
    pushBox(buckets.parapet, 14, 48, 16, 48, 24, -14, 0.14);
    pushBox(buckets.windowDark, 14.4, 2.2, 16.4, 48, 34, -14, 0.14);
    pushBox(buckets.windowDark, 14.4, 2.2, 16.4, 48, 24, -14, 0.14);
    pushBox(buckets.parapet, 11, 36, 12, 50, 18, 10, -0.08);
    // 구도심 외곽 가로수
    const trees: [number, number, number, number, number][] = [
      [-35.5, 0, 20.2, 5.2, 0.5],
      [35.5, 0, 20.2, 5.4, 2.4],
      [-35.5, 0, -30.2, 5.6, -0.6],
      [35.5, 0, -30.2, 5.3, -2.2],
    ];
    for (const [x, y, z, h, lean] of trees) {
      addPalmTree(x, y, z, h, lean, buckets);
    }
  }

  for (const key of Object.keys(buckets) as Bucket[]) {
    const geos = buckets[key];
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, MATS[key]);
    mesh.castShadow = key !== 'stoneTile';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
