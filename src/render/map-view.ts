import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Aabb, BombSite, MapData, MaterialKey } from '../game/map';
import { siteFloors } from '../game/site-floor';
import { materialFor, tileSizeFor } from './textures';
import { buildMapProps } from './map-props';
import { hasMapModels } from './map-art';
import { bakedMaterial, layoutSun, writeSunUv } from './sun-bake';

/** 박스를 월드 좌표 UV로 만든다(크기가 달라도 텍스처 밀도가 같다) */
function boxGeometry(b: Aabb, tile: number): THREE.BufferGeometry {
  const w = b.max[0] - b.min[0];
  const h = b.max[1] - b.min[1];
  const d = b.max[2] - b.min[2];
  const cx = (b.max[0] + b.min[0]) / 2;
  const cy = (b.max[1] + b.min[1]) / 2;
  const cz = (b.max[2] + b.min[2]) / 2;
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(cx, cy, cz);
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    if (nx > 0.5) uv.setXY(i, z / tile, y / tile);
    else if (ny > 0.5) uv.setXY(i, x / tile, z / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  return g;
}

/** 바닥·물·용암처럼 납작해서 그림자를 드리울 필요가 없는 재질 */
const FLAT: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['asphalt', 'floor', 'tideFloor', 'forgeFloor', 'templeGround', 'water', 'lava']);

/** 맵 데이터 → 메시(재질별로 합쳐 드로우콜을 줄인다) */
export function buildMapView(map: MapData): THREE.Group {
  const group = new THREE.Group();
  group.name = `map:${map.id}`;
  const byMat = new Map<MaterialKey, THREE.BufferGeometry[]>();
  const layout = layoutSun(map.boxes);
  group.userData.sunLayout = layout;
  for (const [i, b] of map.boxes.entries()) {
    // 상자는 모델로 그린다(map-props.ts). 빛 그림의 자리는 그대로 남겨 둔다
    if (b.mat === 'crate' && hasMapModels()) continue;
    const put = (mat: MaterialKey, faces?: readonly number[]): void => {
      const g = boxGeometry(b, tileSizeFor(mat));
      writeSunUv(g, b, layout.charts[i]!);
      if (faces) g.setIndex(faces.flatMap((f) => [0, 2, 1, 2, 3, 1].map((k) => f * 4 + k)));
      const list = byMat.get(mat) ?? [];
      list.push(g);
      byMat.set(mat, list);
    };
    if (b.mat === 'floor' && b.max[1] > 0.5) {
      // 높은 지대: 위는 모래, 옆면은 돌벽
      put('floor', [2]);
      put('concrete', [0, 1, 4, 5]);
    } else put(b.mat);
  }
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos);
    if (merged) {
      // 벽·바닥은 미리 구운 빛을 쓴다(sun-bake.ts). 작은 장식·사다리와 캐릭터는 그대로 빛을 계산한다
      const mesh = new THREE.Mesh(merged, bakedMaterial(materialFor(mat)));
      mesh.castShadow = !FLAT.has(mat);
      group.add(mesh);
    }
  }

  // 비충돌 건축 디테일·환경 소품(들보·파라펫·창문·상자 천 덮개·야자수)
  group.add(buildMapProps(map));

  // 사다리·로프: 판정 부피(데이터)에 맞춰 기둥·가로대 또는 밧줄·고정 브래킷을 그린다
  const rungGeos: THREE.BufferGeometry[] = [];
  const ropeGeos: THREE.BufferGeometry[] = [];
  for (const l of map.ladders) {
    const alongX = Math.abs(l.normal[1]) > 0.5; // 벽이 Z를 향하면 사다리 폭은 X 방향
    const x0 = l.min[0];
    const x1 = l.max[0];
    const z0 = l.min[2];
    const z1 = l.max[2];
    // 벽에 붙은 쪽 가장자리
    const wallX = l.normal[0] > 0 ? x0 : x1;
    const wallZ = l.normal[1] > 0 ? z0 : z1;
    const top = l.max[1] - 0.05;

    if (l.style === 'rope') {
      const cx = alongX ? (x0 + x1) / 2 : wallX + l.normal[0] * 0.16;
      const cz = alongX ? wallZ + l.normal[1] * 0.16 : (z0 + z1) / 2;
      const h = top + 0.35 - l.min[1];
      // 굵은 수직 밧줄
      const cord = new THREE.CylinderGeometry(0.045, 0.045, h, 8);
      cord.translate(cx, l.min[1] + h / 2, cz);
      ropeGeos.push(cord);
      // 0.9m 간격 매듭
      for (let y = l.min[1] + 0.6; y < top; y += 0.9) {
        const knot = new THREE.CylinderGeometry(0.07, 0.07, 0.1, 8);
        knot.translate(cx, y, cz);
        ropeGeos.push(knot);
      }
      // 상단 벽 고정 브래킷(수직 포스트 + 수평 암 + 앵커 링)
      const bracketY = top + 0.35;
      const bx0 = alongX ? cx - 0.04 : Math.min(wallX, cx);
      const bx1 = alongX ? cx + 0.04 : Math.max(wallX, cx);
      const bz0 = alongX ? Math.min(wallZ, cz) : cz - 0.04;
      const bz1 = alongX ? Math.max(wallZ, cz) : cz + 0.04;
      rungGeos.push(boxGeometry({ min: [bx0, bracketY - 0.04, bz0], max: [bx1, bracketY + 0.04, bz1] }, 1));
      const postX = alongX ? cx : wallX;
      const postZ = alongX ? wallZ : cz;
      rungGeos.push(boxGeometry({ min: [postX - 0.05, top - 0.05, postZ - 0.05], max: [postX + 0.05, bracketY + 0.06, postZ + 0.05] }, 1));
      rungGeos.push(boxGeometry({ min: [cx - 0.07, bracketY - 0.08, cz - 0.07], max: [cx + 0.07, bracketY + 0.06, cz + 0.07] }, 1));
      continue;
    }

    const depth = 0.12;
    const offset = depth / 2 + 0.02;
    const rail = 0.06;
    if (alongX) {
      const z = wallZ + l.normal[1] * offset;
      for (const x of [x0 + rail / 2, x1 - rail / 2]) {
        rungGeos.push(boxGeometry({ min: [x - rail / 2, l.min[1], z - rail / 2], max: [x + rail / 2, top + 1, z + rail / 2] }, 1));
      }
      for (let y = l.min[1] + 0.3; y < top; y += 0.3) {
        rungGeos.push(boxGeometry({ min: [x0, y - 0.02, z - 0.02], max: [x1, y + 0.02, z + 0.02] }, 1));
      }
    } else {
      const x = wallX + l.normal[0] * offset;
      for (const z of [z0 + rail / 2, z1 - rail / 2]) {
        rungGeos.push(boxGeometry({ min: [x - rail / 2, l.min[1], z - rail / 2], max: [x + rail / 2, top + 1, z + rail / 2] }, 1));
      }
      for (let y = l.min[1] + 0.3; y < top; y += 0.3) {
        rungGeos.push(boxGeometry({ min: [x - 0.02, y - 0.02, z0], max: [x + 0.02, y + 0.02, z1] }, 1));
      }
    }
  }
  if (rungGeos.length) {
    const merged = mergeGeometries(rungGeos);
    if (merged) {
      const mesh = new THREE.Mesh(merged, materialFor('metal'));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  if (ropeGeos.length) {
    const merged = mergeGeometries(ropeGeos);
    if (merged) {
      const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb8945a, roughness: 0.92, metalness: 0.04 });
      const mesh = new THREE.Mesh(merged, ropeMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  // 폭파 지점 표시: 실제로 설치되는 바닥(높은 지대·상자 위 포함)마다 테두리와 큰 글자를 이어서 그린다
  for (const site of map.match?.sites ?? []) {
    const w = site.zone.max[0] - site.zone.min[0];
    const d = site.zone.max[2] - site.zone.min[2];
    const plane = new THREE.Mesh(siteGeometry(map.boxes, site), new THREE.MeshBasicMaterial({
      map: siteTexture(site.id, w / d), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    }));
    plane.name = `site:${site.id}`;
    group.add(plane);
  }
  return group;
}

/** 설치되는 바닥 조각들. 그림은 구역 전체에 한 장으로 펼친다 */
function siteGeometry(boxes: MapData['boxes'], site: BombSite): THREE.BufferGeometry {
  const { min, max } = site.zone;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const f of siteFloors(boxes, site)) {
    const n = pos.length / 3;
    for (const [x, z] of [[f.x0, f.z0], [f.x0, f.z1], [f.x1, f.z1], [f.x1, f.z0]] as const) {
      pos.push(x, f.y + 0.015, z);
      uv.push((x - min[0]) / (max[0] - min[0]), 1 - (z - min[2]) / (max[2] - min[2]));
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

function siteTexture(letter: string, aspect: number): THREE.CanvasTexture {
  const h = 256;
  const w = Math.round(h * aspect);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) {
    g.strokeStyle = 'rgba(255, 196, 60, 0.85)';
    g.lineWidth = 6;
    g.setLineDash([24, 14]);
    g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = 'rgba(255, 196, 60, 0.55)';
    g.font = `900 ${Math.round(h * 0.6)}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(letter, w / 2, h / 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
