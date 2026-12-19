import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Aabb, MapData, MaterialKey } from '../game/map';
import { materialFor, tileSizeFor } from './textures';
import { buildMapProps } from './map-props';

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
    if (merged) {
      const mesh = new THREE.Mesh(merged, materialFor(mat));
      mesh.castShadow = mat !== 'asphalt' && mat !== 'floor';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  // 비충돌 건축 디테일·환경 소품(들보·파라펫·창문·상자 천 덮개·야자수)
  group.add(buildMapProps(map));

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
    if (merged) {
      const mesh = new THREE.Mesh(merged, materialFor('metal'));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  // 폭파 지점 표시: 바닥에 설치 구역 테두리와 큰 글자(판정 구역 데이터로 그린다)
  for (const site of map.match?.sites ?? []) {
    const w = site.zone.max[0] - site.zone.min[0];
    const d = site.zone.max[2] - site.zone.min[2];
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({
      map: siteTexture(site.id, w / d), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    }));
    plane.rotation.x = -Math.PI / 2;
    plane.position.set((site.zone.min[0] + site.zone.max[0]) / 2, 0.015, (site.zone.min[2] + site.zone.max[2]) / 2);
    group.add(plane);
  }
  return group;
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
