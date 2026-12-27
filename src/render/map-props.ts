/**
 * 맵 비충돌 입체 건축 디테일 & 환경 소품(에셋 없음, 코드 생성 로우폴리).
 * 충돌 박스를 바꾸지 않고 맵별 컨셉에 맞는 건축 장식·환경 소품을 재질별로 합쳐 그린다.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MapBox, MapData } from '../game/map';
import { createRng } from '../game/rng';
import { cratesFor, hasMapModels, PropBatch } from './map-art';

/** 블렌더 모델로 놓는 소품(buildMapProps가 맵마다 새로 비운다) */
let art = new PropBatch();

type Bucket =
  | 'darkWood'
  | 'tarp'
  | 'parapet'
  | 'windowDark'
  | 'stoneTile'
  | 'palmTrunk'
  | 'palmLeaf'
  | 'terracotta'
  | 'goldTrim'
  | 'stoneCarved'
  | 'mossVine'
  | 'steelDark'
  | 'steelPipe'
  | 'hazardYellow'
  | 'bannerRed'
  | 'emberGlow'
  | 'lampGlow';

const MATS: Record<Bucket, THREE.Material> = {
  darkWood: new THREE.MeshLambertMaterial({ color: 0x5d371c }),
  tarp: new THREE.MeshLambertMaterial({ color: 0xd9b37c, flatShading: true }),
  parapet: new THREE.MeshLambertMaterial({ color: 0xc2b6a3 }),
  windowDark: new THREE.MeshLambertMaterial({ color: 0x2b231d }),
  stoneTile: new THREE.MeshLambertMaterial({ color: 0xc49c68 }),
  palmTrunk: new THREE.MeshLambertMaterial({ color: 0x7a4e2d, flatShading: true }),
  palmLeaf: new THREE.MeshLambertMaterial({ color: 0x5c8f35, flatShading: true }),
  terracotta: new THREE.MeshLambertMaterial({ color: 0xb85e3c }),
  goldTrim: new THREE.MeshLambertMaterial({ color: 0xe6b83e, flatShading: true }),
  stoneCarved: new THREE.MeshLambertMaterial({ color: 0x9b927c, flatShading: true }),
  mossVine: new THREE.MeshLambertMaterial({ color: 0x3d6b38, flatShading: true }),
  steelDark: new THREE.MeshLambertMaterial({ color: 0x303740, flatShading: true }),
  steelPipe: new THREE.MeshLambertMaterial({ color: 0x4b7796, flatShading: true }),
  hazardYellow: new THREE.MeshLambertMaterial({ color: 0xe8b923 }),
  bannerRed: new THREE.MeshLambertMaterial({ color: 0xb03a2e, flatShading: true }),
  emberGlow: new THREE.MeshBasicMaterial({ color: 0xff6e1a }),
  lampGlow: new THREE.MeshBasicMaterial({ color: 0xfff3cc }),
};

function pushBox(list: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number, ry = 0): void {
  // 빛을 꼭짓점에서 계산하므로 긴 것은 3m마다 나눈다(먼 배경 건물은 그대로)
  const cut = (n: number): number => (Math.max(w, h, d) > 30 ? 1 : Math.ceil(n / 3));
  const g = new THREE.BoxGeometry(w, h, d, cut(w), cut(h), cut(d));
  if (ry !== 0) g.rotateY(ry);
  g.translate(x, y, z);
  list.push(g);
}

function pushCyl(
  list: THREE.BufferGeometry[],
  rTop: number, rBot: number, h: number, segs: number,
  x: number, y: number, z: number,
  rx = 0, rz = 0,
): void {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, segs);
  if (rx !== 0) g.rotateX(rx);
  if (rz !== 0) g.rotateZ(rz);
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
  const rim = 0.055;
  for (const ry of [b.min[1] + rim / 2, b.max[1] - rim / 2]) {
    pushBox(buckets.darkWood, w + 0.025, rim, rim, cx, ry, b.min[2] + rim / 2 - inset);
    pushBox(buckets.darkWood, w + 0.025, rim, rim, cx, ry, b.max[2] - rim / 2 + inset);
    pushBox(buckets.darkWood, rim, rim, d + 0.025, b.min[0] + rim / 2 - inset, ry, cz);
    pushBox(buckets.darkWood, rim, rim, d + 0.025, b.max[0] - rim / 2 + inset, ry, cz);
  }

  if (b.min[1] <= 0.05) {
    for (let i = 0; i < 4; i++) {
      const tw = rng.range(0.35, 0.7);
      const td = rng.range(0.35, 0.7);
      const tx = cx + rng.range(-w * 0.7, w * 0.7);
      const tz = cz + rng.range(-d * 0.7, d * 0.7);
      pushBox(buckets.stoneTile, tw, 0.02, td, tx, 0.01, tz, rng.range(-0.15, 0.15));
    }
  }

  if (w >= 0.9 && d >= 0.9 && h >= 0.9) {
    const topY = b.max[1] + 0.025;
    pushBox(buckets.tarp, w + 0.08, 0.05, d + 0.08, cx, topY, cz);
    const drape = Math.min(0.28, h * 0.25);
    const th = 0.04;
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

  const ph = 0.22;
  const pt = 0.18;
  pushBox(buckets.parapet, w + 0.08, ph, pt, cx, top + ph / 2, b.min[2] + pt / 2 - 0.02);
  pushBox(buckets.parapet, w + 0.08, ph, pt, cx, top + ph / 2, b.max[2] - pt / 2 + 0.02);
  pushBox(buckets.parapet, pt, ph, d + 0.08, b.min[0] + pt / 2 - 0.02, top + ph / 2, cz);
  pushBox(buckets.parapet, pt, ph, d + 0.08, b.max[0] - pt / 2 + 0.02, top + ph / 2, cz);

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
  withPlanter = true,
): void {
  if (hasMapModels()) {
    // 모델은 +x로 휘었고 잎이 갈라지는 높이가 6.2m다
    art.add('palm', [x, withPlanter ? y + 0.16 : y, z], height / 6.2, -leanAngle);
    if (withPlanter) pushBox(buckets.terracotta, 1.15, 0.28, 1.15, x, y + 0.14, z);
    return;
  }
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

  const frondCount = 8;
  for (let i = 0; i < frondCount; i++) {
    const a = (i / frondCount) * Math.PI * 2 + leanAngle;
    const len = 2.1 + (i % 2) * 0.4;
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

  if (withPlanter) pushBox(buckets.terracotta, 1.15, 0.28, 1.15, x, y + 0.14, z);
}

/** 고대 화로(석재 받침 + 황금 띠 + 발광 불꽃) */
function addBrazier(x: number, y: number, z: number, buckets: Record<Bucket, THREE.BufferGeometry[]>): void {
  if (hasMapModels()) return art.add('brazier', [x, y, z], 1, x + z);
  pushCyl(buckets.stoneCarved, 0.46, 0.32, 0.55, 8, x, y + 0.275, z);
  pushCyl(buckets.goldTrim, 0.52, 0.48, 0.12, 8, x, y + 0.56, z);
  const flame = new THREE.OctahedronGeometry(0.34, 0);
  flame.scale(0.85, 1.55, 0.85);
  flame.translate(x, y + 0.92, z);
  buckets.emberGlow.push(flame);
}

/** 사막 테라코타 항아리 */
function addPot(x: number, y: number, z: number, scale: number, buckets: Record<Bucket, THREE.BufferGeometry[]>): void {
  if (hasMapModels()) return scale < 0.95 ? art.add('pot_small', [x, y, z], scale * 1.25, x) : art.add('pot', [x, y, z], scale * 0.88, x);
  pushCyl(buckets.terracotta, 0.24 * scale, 0.18 * scale, 0.42 * scale, 7, x, y + 0.21 * scale, z);
  pushCyl(buckets.terracotta, 0.14 * scale, 0.24 * scale, 0.26 * scale, 7, x, y + 0.55 * scale, z);
  pushCyl(buckets.darkWood, 0.17 * scale, 0.15 * scale, 0.07 * scale, 7, x, y + 0.71 * scale, z);
}

/** 1. DUNEGATE — 사막 성채(외곽 돔·미나렛 첨탑·사막 야자수·상공 천막 깃발·테라코타 항아리) */
function decorateDunegate(buckets: Record<Bucket, THREE.BufferGeometry[]>): void {
  // 외곽 사막 돔 & 미나렛 첨탑 랜드마크(맵 바깥 배경)
  const domes: [number, number, number, number][] = [
    [36, 0, -56, 5.5],    // A 구스 북쪽 사막 성채 돔
    [-38, 0, -56, 5.0],   // B 사이트 북쪽 돔
    [-54, 0, 12, 4.8],    // 서쪽 아웃사이드 너머 돔
  ];
  for (const [x, y, z, r] of domes) {
    pushBox(buckets.parapet, r * 2.1, 12, r * 2.1, x, y + 6, z);
    pushCyl(buckets.terracotta, r * 0.95, r * 1.05, 1.2, 10, x, y + 12.6, z);
    const dome = new THREE.SphereGeometry(r * 0.92, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    dome.translate(x, y + 13.0, z);
    buckets.tarp.push(dome);
    pushCyl(buckets.goldTrim, 0.08, 0.28, 2.6, 6, x, y + 13.0 + r * 0.95, z);
  }
  // 미나렛 첨탑 2기
  for (const [x, z, h] of [[52, -32, 24], [-52, -26, 22]] as const) {
    pushCyl(buckets.parapet, 1.5, 2.0, h, 8, x, h / 2, z);
    pushCyl(buckets.terracotta, 2.2, 1.8, 1.0, 8, x, h - 3.5, z);
    pushCyl(buckets.goldTrim, 0.1, 1.4, 3.6, 8, x, h + 1.8, z);
  }

  // 외곽 사막 야자수
  const palms: [number, number, number, number, number][] = [
    [47.5, 0, -42, 8.2, 2.4],
    [-47.5, 0, -42, 7.8, 0.7],
    [47.5, 0, -4, 7.4, -2.5],
    [-47.5, 0, 32, 8.0, 0.4],
    [18, 0, 46.5, 7.6, -1.8],
    [-26, 0, 46.5, 7.2, -1.2],
  ];
  for (const [x, y, z, h, lean] of palms) addPalmTree(x, y, z, h, lean, buckets, false);

  // 상공 천막 캐노피 & 사막 깃발 줄(높이 7.6m — 이동·시야 방해 없음)
  const banners: [number, number, number, number, number][] = [
    [-4, 7.8, -12, 8.5, 0],     // 미드 상공
    [38, 7.8, -20, 11.5, 0],    // A 롱 상공
    [-34, 7.8, -30, 18.0, 0],   // B 사이트 상공
  ];
  for (const [x, y, z, span, ry] of banners) {
    pushBox(buckets.darkWood, span, 0.08, 0.08, x, y, z, ry);
    const count = Math.max(3, Math.floor(span / 2.2));
    for (let i = 0; i < count; i++) {
      const fx = x - span / 2 + ((i + 0.5) / count) * span;
      pushBox(i % 2 === 0 ? buckets.bannerRed : buckets.tarp, 1.15, 0.85, 0.05, fx, y - 0.5, z, ry);
    }
  }

  // 벽 구석 테라코타 항아리 소품
  const pots: [number, number, number, number][] = [
    [-43.2, 0, -40.8, 1.2], [-42.4, 0, -41.2, 0.85],
    [41.2, 2.4, -39.2, 1.15], [40.4, 2.4, -39.4, 0.8],
    [15.2, 1.8, 13.2, 1.1], [-11.2, 1.8, 13.2, 1.0],
    [-43.2, 1.8, 43.2, 1.25], [13.2, 1.8, 43.2, 1.15],
  ];
  for (const [x, y, z, s] of pots) addPot(x, y, z, s, buckets);
}

/** 2. SUNSHRINE — 고대 사원(황금 제단 태양 원반·열주 기둥·화로·B 마당 황금 링·정글 야자수·덩굴) */
function decorateSunshrine(buckets: Record<Bucket, THREE.BufferGeometry[]>): void {
  // 중앙 황금 제단(x:-1.5..1.5, z:-3.5..-0.5, y:2.5) 위 태양 원반 + 오벨리스크 첨탑
  if (hasMapModels()) art.add('idol', [0, 2.5, -2]);
  else {
    pushBox(buckets.stoneCarved, 2.4, 0.35, 2.4, 0, 2.68, -2);
    pushBox(buckets.goldTrim, 1.5, 2.4, 1.5, 0, 4.05, -2);
    pushCyl(buckets.goldTrim, 0.08, 0.95, 1.4, 4, 0, 5.95, -2, 0, 0);
    // 태양 원반 링
    const sunRing = new THREE.TorusGeometry(1.05, 0.12, 6, 16);
    sunRing.translate(0, 4.3, -2);
    buckets.goldTrim.push(sunRing);
    const sunCore = new THREE.OctahedronGeometry(0.45, 0);
    sunCore.translate(0, 4.3, -2);
    buckets.emberGlow.push(sunCore);
  }

  // 제단 양옆 석대(x:±3.7, y:1.4, z:-2.1) 위 타오르는 고대 화로
  addBrazier(-3.7, 1.4, -2.1, buckets);
  addBrazier(3.7, 1.4, -2.1, buckets);

  // 북쪽 높은 전당(z:-33..-16.7, y:1.5) 열주 기둥 + 페디먼트 지붕 장식
  for (const x of [-6.3, -2.6, 2.6, 6.3]) {
    pushCyl(buckets.stoneCarved, 0.42, 0.48, 5.6, 8, x, 1.5 + 2.8, -32.2);
    pushBox(buckets.goldTrim, 1.15, 0.25, 1.15, x, 1.5 + 5.7, -32.2);
  }
  pushBox(buckets.stoneCarved, 14.2, 0.65, 1.6, 0, 7.65, -32.2);
  pushBox(buckets.goldTrim, 10.6, 0.45, 1.3, 0, 8.2, -32.2);
  pushBox(buckets.stoneCarved, 6.8, 0.55, 1.1, 0, 8.7, -32.2);
  // 전당 앞 계단 양옆 화로
  addBrazier(-5.6, 1.5, -17.5, buckets);
  addBrazier(5.6, 1.5, -17.5, buckets);

  // 남쪽 입구 통로 양옆 화로 + A/B 사이트 화로
  addBrazier(-4.4, 0, 21.2, buckets);
  addBrazier(4.4, 0, 21.2, buckets);
  addBrazier(-24.9, 2.4, -12.0, buckets);
  addBrazier(-32.5, 2.4, -12.0, buckets);
  addBrazier(20.6, 5.0, -16.2, buckets);
  addBrazier(26.4, 5.0, -16.2, buckets);

  // B 원형 문양 마당(x:29, z:-3.5) 바닥 황금 동심원 장식
  for (const r of [2.4, 3.6]) {
    const ring = new THREE.TorusGeometry(r, 0.08, 4, 24);
    ring.rotateX(Math.PI / 2);
    ring.translate(29, 0.03, -3.5);
    buckets.goldTrim.push(ring);
  }

  // 남서·남동 화단(±35, y=2, z=10.25) & 외곽 이끼 벽 위 정글 야자수 8그루
  const palms: [number, number, number, number, number][] = [
    [-35, 2, 10.2, 6.6, 0.7],
    [35, 2, 10.2, 6.8, 2.4],
    [-46.5, 8, -24, 6.2, -0.6],
    [46.5, 8, -24, 6.4, -2.5],
    [-46.5, 8, 24, 5.8, 0.5],
    [46.5, 8, 24, 6.0, 2.6],
    [-26, 8, -28, 6.5, -1.1],
    [26, 8, -28, 6.5, -2.0],
  ];
  for (const [x, y, z, h, lean] of palms) addPalmTree(x, y, z, h, lean, buckets, false);

  // 사원 내벽 상단 늘어진 정글 이끼 덩굴
  const vines: [number, number, number, number][] = [
    [-12, 4.9, -11.4, 2.2], [12, 4.9, -11.4, 2.4],
    [-8, 4.9, 10.1, 2.0], [8, 4.9, 10.1, 2.1],
    [-38, 3.9, -2.0, 1.8], [38, 3.9, 1.3, 1.9],
  ];
  for (const [x, y, z, len] of vines) {
    pushBox(buckets.mossVine, 0.35, len, 0.14, x, y - len / 2, z);
    pushBox(buckets.mossVine, 0.25, len * 0.7, 0.14, x + 0.5, y - len * 0.35, z);
  }
}

/** 3. TIDEWORKS — 수처리 시설(펌프장 난간·급수 파이프·물탱크 돔·수문 갠트리·저수 타워) */
function decorateTideworks(map: MapData, buckets: Record<Bucket, THREE.BufferGeometry[]>): void {
  // 가운데 펌프장([-5..5, -3..3, y=5]): 옥상 안전 난간 기둥 + 상단 압력 탱크 + 측면 급수 파이프
  for (const x of [-4.7, -1.6, 1.6, 4.7]) {
    pushBox(buckets.steelDark, 0.1, 0.9, 0.1, x, 5.45, -2.85);
    pushBox(buckets.steelDark, 0.1, 0.9, 0.1, x, 5.45, 2.85);
  }
  pushBox(buckets.hazardYellow, 9.6, 0.08, 0.08, 0, 5.88, -2.85);
  pushBox(buckets.hazardYellow, 9.6, 0.08, 0.08, 0, 5.88, 2.85);
  // 동·서 측면 급수 파이프(펌프장 → 수로로 내려감)
  for (const sx of [-1, 1]) {
    pushCyl(buckets.steelPipe, 0.42, 0.42, 4.6, 8, sx * 5.45, 2.3, 0);
    pushCyl(buckets.steelDark, 0.52, 0.52, 0.18, 8, sx * 5.45, 3.6, 0);
    pushCyl(buckets.steelDark, 0.52, 0.52, 0.18, 8, sx * 5.45, 1.4, 0);
    // 밸브 휠
    const wheel = new THREE.TorusGeometry(0.36, 0.06, 5, 12);
    wheel.rotateY(Math.PI / 2);
    wheel.translate(sx * 5.95, 2.1, 0);
    buckets.bannerRed.push(wheel);
  }

  // 물탱크(mat==='tank', 높이 4m) 상단 원통형 돔 캡 + 노란 안전 띠
  for (const b of map.boxes) {
    if (b.mat !== 'tank' || b.max[1] > 4.5) continue;
    const w = b.max[0] - b.min[0];
    const d = b.max[2] - b.min[2];
    const cx = (b.min[0] + b.max[0]) / 2;
    const cz = (b.min[2] + b.max[2]) / 2;
    const r = Math.min(w, d) * 0.42;
    pushCyl(buckets.steelPipe, r * 0.92, r, 0.75, 10, cx, b.max[1] + 0.375, cz);
    pushCyl(buckets.hazardYellow, r * 1.03, r * 1.03, 0.14, 10, cx, b.max[1] + 0.12, cz);
  }

  // 수문 상단 철제 갠트리 문틀(x = ±16, 수로 z:-4..4 가로지름, 높이 5.6m) + 백색 작업등
  for (const gx of [-15.9, 15.9]) {
    pushBox(buckets.steelDark, 0.4, 5.6, 0.4, gx, 2.8, -4.2);
    pushBox(buckets.steelDark, 0.4, 5.6, 0.4, gx, 2.8, 4.2);
    pushBox(buckets.steelDark, 0.45, 0.55, 8.8, gx, 5.6, 0);
    pushBox(buckets.hazardYellow, 0.5, 0.14, 8.6, gx, 5.26, 0);
    pushBox(buckets.lampGlow, 0.25, 0.12, 1.8, gx, 5.18, 0);
  }

  // 외벽 상단 대형 배수 파이프 + 맵 바깥 거대 저수 타워 2기
  for (const sz of [-25.6, 25.6]) {
    pushCyl(buckets.steelPipe, 0.5, 0.5, 58, 8, 0, 6.6, sz, 0, Math.PI / 2);
  }
  for (const [tx, tz] of [[-44, -20], [44, 20]] as const) {
    pushCyl(buckets.steelDark, 1.2, 1.6, 14, 8, tx, 7, tz);
    pushCyl(buckets.steelPipe, 4.6, 4.2, 6.5, 12, tx, 17, tz);
    pushCyl(buckets.hazardYellow, 4.7, 4.7, 0.45, 12, tx, 15.2, tz);
    pushCyl(buckets.steelDark, 0.4, 4.6, 2.2, 12, tx, 21.3, tz);
  }
}

/** 4. CINDERFORGE — 용광로 제철소(거대 굴뚝·발광 화구·천장 크레인 & 쇳물 국자·강철 H빔·외곽 굴뚝) */
function decorateCinderforge(buckets: Record<Bucket, THREE.BufferGeometry[]>): void {
  // 가운데 큰 용광로([-5..5, -4..4, y=7]): 거대 제철 굴뚝 + 철골 H빔 + 남·북 발광 화구
  pushCyl(buckets.steelDark, 2.4, 3.2, 10.5, 10, 0, 7 + 5.25, 0);
  pushCyl(buckets.hazardYellow, 2.95, 3.05, 0.4, 10, 0, 9.2, 0);
  pushCyl(buckets.emberGlow, 2.25, 2.25, 0.5, 10, 0, 17.6, 0);
  // 네 모서리 강철 H빔
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushBox(buckets.steelDark, 0.45, 7.2, 0.45, sx * 5.05, 3.6, sz * 4.05);
    }
  }
  // 남·북 면 발광 용광로 화구(격자 창살 + 주황 발광)
  for (const sz of [-1, 1]) {
    const fz = sz * 4.06;
    pushBox(buckets.emberGlow, 3.4, 2.2, 0.12, 0, 2.6, fz);
    pushBox(buckets.steelDark, 3.8, 0.22, 0.24, 0, 3.76, fz);
    pushBox(buckets.steelDark, 3.8, 0.22, 0.24, 0, 1.44, fz);
    for (const bx of [-1.2, 0, 1.2]) {
      pushBox(buckets.steelDark, 0.16, 2.2, 0.22, bx, 2.6, fz);
    }
  }

  // 용암 수로(x = ±12) 상공(높이 7.6m) 천장 철골 크레인 레일 + 매달린 쇳물 국자(레이들)
  for (const cx of [-12, 12]) {
    pushBox(buckets.steelDark, 0.35, 0.55, 24, cx - 1.8, 7.8, 0);
    pushBox(buckets.steelDark, 0.35, 0.55, 24, cx + 1.8, 7.8, 0);
    pushBox(buckets.hazardYellow, 4.2, 0.45, 1.2, cx, 7.9, 0);
    // 매달린 쇳물 국자(y = 5.4..6.9, 이동 방해 없음)
    pushBox(buckets.steelDark, 0.12, 1.4, 0.12, cx - 0.7, 7.1, 0);
    pushBox(buckets.steelDark, 0.12, 1.4, 0.12, cx + 0.7, 7.1, 0);
    pushCyl(buckets.steelDark, 1.15, 0.85, 1.45, 8, cx, 5.8, 0);
    pushCyl(buckets.emberGlow, 0.96, 0.96, 0.14, 8, cx, 6.52, 0);
  }

  // 주조실·스폰 가림벽 노란 산업 경고 띠 + 주황 작업등
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushBox(buckets.hazardYellow, 10.2, 0.22, 0.1, sx * 29, 5.5, sz * 13.96);
      pushBox(buckets.emberGlow, 1.2, 0.18, 0.18, sx * 29, 5.1, sz * 13.94);
    }
  }

  // 외벽 바깥 거대 제철소 굴뚝 3기(상단 발광 화염 링)
  for (const [fx, fz, fh] of [[-44, -18, 24], [44, 18, 22], [0, -36, 26]] as const) {
    pushCyl(buckets.steelDark, 2.0, 2.8, fh, 10, fx, fh / 2, fz);
    pushCyl(buckets.hazardYellow, 2.35, 2.45, 0.55, 10, fx, fh - 3.5, fz);
    pushCyl(buckets.emberGlow, 1.85, 1.85, 0.45, 10, fx, fh + 0.15, fz);
  }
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
    goldTrim: [],
    stoneCarved: [],
    mossVine: [],
    steelDark: [],
    steelPipe: [],
    hazardYellow: [],
    bannerRed: [],
    emberGlow: [],
    lampGlow: [],
  };

  art = new PropBatch();
  for (const [i, b] of map.boxes.entries()) {
    if (b.mat === 'crate') {
      if (hasMapModels()) cratesFor(b, i).forEach((c, k, all) => art.add(c.model, c.at, c.scale, c.turn, { own: b, above: k < all.length - 1, below: k > 0 }));
      else decorateCrate(b, buckets, rng);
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
    pushBox(buckets.terracotta, 18, 26, 10, 0, 25, -18.5);
    pushBox(buckets.parapet, 19, 1.0, 11, 0, 38.5, -18.5);
    pushBox(buckets.windowDark, 6, 4.5, 5, -3, 41, -18.5);
    for (let row = 0; row < 5; row++) {
      for (let col = -2; col <= 2; col++) {
        pushBox(buckets.windowDark, 1.9, 1.4, 0.25, col * 3.1, 15 + row * 4.2, -13.4);
      }
    }
    pushBox(buckets.parapet, 14, 48, 16, 48, 24, -14, 0.14);
    pushBox(buckets.windowDark, 14.4, 2.2, 16.4, 48, 34, -14, 0.14);
    pushBox(buckets.windowDark, 14.4, 2.2, 16.4, 48, 24, -14, 0.14);
    pushBox(buckets.parapet, 11, 36, 12, 50, 18, 10, -0.08);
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

  // 새로 추가된 4개 맵 컨셉별 데코
  if (map.id === 'dunegate') decorateDunegate(buckets);
  else if (map.id === 'sunshrine') decorateSunshrine(buckets);
  else if (map.id === 'tideworks') decorateTideworks(map, buckets);
  else if (map.id === 'cinderforge') decorateCinderforge(buckets);

  for (const key of Object.keys(buckets) as Bucket[]) {
    const geos = buckets[key];
    if (geos.length === 0) continue;
    const mat = MATS[key];
    if (mat instanceof THREE.MeshLambertMaterial) {
      for (const g of geos) art.addShape(g, mat.color, mat.flatShading);
      continue;
    }
    // OctahedronGeometry 등 비인덱스 지오메트리와 BoxGeometry 등 인덱스 지오메트리가 섞일 수 있으므로 전부 non-indexed로 통일
    const normalized = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const merged = mergeGeometries(normalized, false);
    for (const g of geos) g.dispose();
    for (const g of normalized) if (!geos.includes(g)) g.dispose();
    if (merged) group.add(new THREE.Mesh(merged, mat));
  }
  for (const mesh of art.build(map.boxes)) group.add(mesh);
  return group;
}
