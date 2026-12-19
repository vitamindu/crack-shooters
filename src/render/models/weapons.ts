/**
 * 1인칭 무기 모델(코드로 조립한 박스형, H2). 카메라 좌표: x 오른쪽, y 위, -z 앞.
 * 반환 그룹에는 총구 위치를 나타내는 'muzzle' 자식이 있다.
 */
import * as THREE from 'three';
import type { WeaponClass, WeaponId } from '../../data/weapons';

const METAL = new THREE.MeshLambertMaterial({ color: 0x2b2f36 });
const DARK = new THREE.MeshLambertMaterial({ color: 0x181a1f });
const STEEL = new THREE.MeshLambertMaterial({ color: 0xb9c0c8 });
const GLOVE = new THREE.MeshLambertMaterial({ color: 0x3a3430 });

/** 무기별 포인트 색(외형 구분용) */
const ACCENT: Record<WeaponId, number> = {
  spark: 0x6b8fb5, hammer: 0x9c6a3c, lancer: 0x6f7d4e, viper: 0x8a4b4b,
  buzz: 0x4f6e7a, longshot: 0x5d5a48, breacher: 0x7a5c3a, knife: 0x444444,
};

function part(g: THREE.Group, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  g.add(m);
  return m;
}

export function buildViewModel(id: WeaponId, cls: WeaponClass): THREE.Group {
  const g = new THREE.Group();
  const accent = new THREE.MeshLambertMaterial({ color: ACCENT[id] });
  let muzzleZ = -0.3;
  let muzzleY = 0.02;
  switch (cls) {
    case 'pistol':
      part(g, METAL, 0.05, 0.055, 0.22, 0, 0.02, -0.04);
      part(g, accent, 0.045, 0.11, 0.06, 0, -0.06, 0.03, 0.25);
      part(g, GLOVE, 0.07, 0.07, 0.09, 0, -0.08, 0.06, 0.25);
      muzzleZ = -0.16;
      break;
    case 'rifle':
      part(g, METAL, 0.06, 0.08, 0.36, 0, 0, -0.06);
      part(g, DARK, 0.025, 0.025, 0.24, 0, 0.015, -0.36);
      part(g, accent, 0.055, 0.09, 0.22, 0, -0.01, 0.22);
      part(g, DARK, 0.04, 0.13, 0.06, 0, -0.1, -0.08, 0.2);
      part(g, accent, 0.05, 0.04, 0.16, 0, -0.045, -0.24);
      part(g, GLOVE, 0.07, 0.08, 0.09, 0, -0.08, 0.06, 0.2);
      muzzleZ = -0.49;
      break;
    case 'smg':
      part(g, METAL, 0.06, 0.075, 0.26, 0, 0, -0.04);
      part(g, DARK, 0.03, 0.03, 0.1, 0, 0.01, -0.22);
      part(g, DARK, 0.035, 0.17, 0.045, 0, -0.12, -0.06);
      part(g, accent, 0.05, 0.06, 0.14, 0, -0.005, 0.16);
      part(g, GLOVE, 0.07, 0.08, 0.09, 0, -0.08, 0.04, 0.2);
      muzzleZ = -0.28;
      break;
    case 'sniper':
      part(g, METAL, 0.06, 0.08, 0.4, 0, 0, -0.04);
      part(g, DARK, 0.028, 0.028, 0.42, 0, 0.015, -0.45);
      part(g, DARK, 0.045, 0.045, 0.24, 0, 0.075, -0.06);
      part(g, accent, 0.06, 0.1, 0.24, 0, -0.01, 0.26);
      part(g, GLOVE, 0.07, 0.08, 0.09, 0, -0.08, 0.06, 0.2);
      muzzleZ = -0.66;
      break;
    case 'shotgun':
      part(g, METAL, 0.065, 0.08, 0.3, 0, 0, -0.02);
      part(g, DARK, 0.045, 0.045, 0.34, 0, 0.02, -0.3);
      part(g, accent, 0.06, 0.05, 0.14, 0, -0.03, -0.3);
      part(g, accent, 0.06, 0.1, 0.22, 0, -0.01, 0.22);
      part(g, GLOVE, 0.07, 0.08, 0.09, 0, -0.08, 0.06, 0.2);
      muzzleZ = -0.47;
      break;
    case 'knife':
      part(g, STEEL, 0.012, 0.035, 0.2, 0, 0.02, -0.12);
      part(g, DARK, 0.03, 0.04, 0.1, 0, 0.01, 0.03);
      part(g, GLOVE, 0.07, 0.07, 0.09, 0, -0.01, 0.06);
      muzzleZ = -0.22;
      muzzleY = 0.02;
      break;
  }
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(0, muzzleY, muzzleZ);
  g.add(muzzle);
  return g;
}

/** 투척물 모델(손에 든 것과 날아가는 것 공용) */
export function buildThrowableMesh(kind: 'grenade' | 'smoke' | 'flash', radius: number): THREE.Mesh {
  const color = kind === 'grenade' ? 0x4d5c3a : kind === 'smoke' ? 0x8c8c8c : 0xd8d2b0;
  return new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), new THREE.MeshLambertMaterial({ color }));
}
