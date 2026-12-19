import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Aabb, MapData, MaterialKey } from '../game/map';
import { materialFor, tileSizeFor } from './textures';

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

/** 맵 데이터 → 메시(재질별로 합쳐 드로우콜을 줄인다) */
export function buildMapView(map: MapData): THREE.Group {
  const group = new THREE.Group();
  group.name = `map:${map.id}`;
  const byMat = new Map<MaterialKey, THREE.BufferGeometry[]>();
  for (const b of map.boxes) {
    const list = byMat.get(b.mat) ?? [];
    list.push(boxGeometry(b, tileSizeFor(b.mat)));
    byMat.set(b.mat, list);
  }
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos);
    if (merged) group.add(new THREE.Mesh(merged, materialFor(mat)));
  }

  // 사다리: 판정 부피(데이터)에 맞춰 기둥과 가로대를 그린다
  const rungGeos: THREE.BufferGeometry[] = [];
  for (const l of map.ladders) {
    const alongX = Math.abs(l.normal[1]) > 0.5; // 벽이 Z를 향하면 사다리 폭은 X 방향
    const x0 = l.min[0];
    const x1 = l.max[0];
    const z0 = l.min[2];
    const z1 = l.max[2];
    // 벽에 붙은 쪽 가장자리
    const wallX = l.normal[0] > 0 ? x0 : x1;
    const wallZ = l.normal[1] > 0 ? z0 : z1;
    const depth = 0.12;
    const offset = depth / 2 + 0.02;
    const top = l.max[1] - 0.05;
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
    if (merged) group.add(new THREE.Mesh(merged, materialFor('metal')));
  }
  return group;
}
