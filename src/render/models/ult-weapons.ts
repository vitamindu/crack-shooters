/**
 * 궁극기 무기 모델(§P-1): 칼바람(손 위에 뜬 칼날 다섯), 명품(검정·금·흰색 부채 무늬 저격총), 물감포(페인트 통이 달린 포).
 * 좌표는 models/weapons.ts와 같다: x 오른쪽, y 위, -z 앞.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fanTexture } from '../textures';
import { anchorHoldHand, supportHand } from './arms';
import { box, cylZ, ejectionPort, gripAndTrigger, part, type Built } from './weapons';

const BLACK = new THREE.MeshStandardMaterial({ color: 0x17181c, metalness: 0.4, roughness: 0.34 });
const GOLD = new THREE.MeshStandardMaterial({ color: 0xf0bd48, emissive: 0x4a3006, metalness: 0.45, roughness: 0.28 });
const WHITE = new THREE.MeshStandardMaterial({ color: 0xf0ece2, metalness: 0.15, roughness: 0.32 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x3a1f66, emissive: 0x1a0b38, metalness: 0.9, roughness: 0.1 });
let fanMat: THREE.MeshStandardMaterial | null = null;
const fan = (): THREE.MeshStandardMaterial => (fanMat ??= new THREE.MeshStandardMaterial({ map: fanTexture(), metalness: 0.35, roughness: 0.32 }));

/** 무늬가 늘어나지 않게 크기에 맞춰 입힌 상자(무늬 한 칸이 약 tile m) */
function inlay(g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, tile = 0.075): void {
  const m = box(g, fan(), w, h, d, x, y, z, rx);
  const uv = m.geometry.getAttribute('uv');
  // 면 순서: +x, -x, +y, -y, +z, -z (면마다 꼭짓점 4개)
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]] as const;
  for (let i = 0; i < uv.count; i++) {
    const [a, b] = size[Math.floor(i / 4)]!;
    uv.setXY(i, (uv.getX(i) * a) / tile, (uv.getY(i) * b) / tile);
  }
}

/** 명품: 팔각 총열과 금 고리, 부채 무늬를 박은 총몸, 가운데가 뚫린 흰 개머리판 */
export function buildOpus(g: THREE.Group): Built {
  // 총몸: 검정 뼈대 + 옆면 부채 무늬 + 금 테두리
  box(g, BLACK, 0.05, 0.07, 0.34, 0, -0.006, -0.05);
  inlay(g, 0.056, 0.048, 0.3, 0, -0.008, -0.055);
  box(g, GOLD, 0.058, 0.005, 0.34, 0, 0.02, -0.05);
  box(g, GOLD, 0.058, 0.005, 0.32, 0, -0.036, -0.05);
  box(g, BLACK, 0.042, 0.03, 0.24, 0, 0.034, -0.02);
  ejectionPort(g, 0.022, 0.034, -0.035, 0.05);
  // 앞덮개: 끝으로 갈수록 가늘어지는 흰 판에 무늬
  box(g, WHITE, 0.05, 0.036, 0.2, 0, -0.012, -0.31);
  inlay(g, 0.053, 0.022, 0.17, 0, -0.012, -0.31);
  box(g, GOLD, 0.054, 0.04, 0.008, 0, -0.012, -0.412);
  box(g, WHITE, 0.036, 0.02, 0.07, 0, -0.008, -0.445, 0.12);
  // 팔각 총열 + 금 고리 + 세 갈래 제동기
  cylZ(g, BLACK, 0.0145, 0.019, 0.46, 8, 0, 0.02, -0.43);
  for (const z of [-0.42, -0.5, -0.58]) cylZ(g, GOLD, 0.019, 0.019, 0.009, 8, 0, 0.02, z);
  cylZ(g, BLACK, 0.024, 0.02, 0.07, 8, 0, 0.02, -0.68);
  for (const z of [-0.665, -0.685, -0.705]) cylZ(g, GOLD, 0.0255, 0.0255, 0.006, 8, 0, 0.02, z);
  // 볼트: 금 구슬 손잡이
  const bolt = part(g, 'bolt', 0, 0.026, 0.02);
  cylZ(bolt, GOLD, 0.012, 0.012, 0.055, 8, 0, 0.028, 0.045);
  box(bolt, BLACK, 0.036, 0.009, 0.009, 0.036, 0.024, 0.03);
  const knob = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 1), GOLD);
  knob.position.set(0.058, 0.02, 0.03);
  bolt.add(knob);
  // 스코프: 굵은 검정 경통, 금 테, 보라 렌즈
  for (const z of [-0.12, 0.01]) box(g, GOLD, 0.024, 0.03, 0.014, 0, 0.06, z);
  cylZ(g, BLACK, 0.02, 0.02, 0.26, 12, 0, 0.086, -0.055);
  cylZ(g, BLACK, 0.032, 0.022, 0.085, 12, 0, 0.086, -0.215);
  cylZ(g, GOLD, 0.0335, 0.0335, 0.008, 12, 0, 0.086, -0.257);
  cylZ(g, GLASS, 0.029, 0.029, 0.006, 12, 0, 0.086, -0.262);
  cylZ(g, BLACK, 0.026, 0.02, 0.05, 12, 0, 0.086, 0.09);
  cylZ(g, GOLD, 0.0275, 0.0275, 0.007, 12, 0, 0.086, 0.115);
  box(g, GOLD, 0.018, 0.016, 0.018, 0, 0.11, -0.055);
  box(g, GOLD, 0.016, 0.018, 0.018, 0.026, 0.086, -0.055);
  // 탄창
  const mag = part(g, 'mag');
  box(mag, BLACK, 0.034, 0.075, 0.06, 0, -0.066, -0.075);
  box(mag, GOLD, 0.038, 0.01, 0.064, 0, -0.106, -0.075);
  // 개머리판: 위아래 흰 살에 무늬, 가운데는 뚫렸고 끝은 금
  box(g, WHITE, 0.044, 0.034, 0.22, 0, 0.012, 0.22);
  inlay(g, 0.047, 0.02, 0.19, 0, 0.012, 0.215);
  box(g, WHITE, 0.04, 0.02, 0.2, 0, -0.058, 0.235, 0.14);
  box(g, BLACK, 0.044, 0.028, 0.1, 0, 0.042, 0.2);
  box(g, GOLD, 0.047, 0.118, 0.01, 0, -0.022, 0.332);
  box(g, BLACK, 0.046, 0.114, 0.022, 0, -0.022, 0.348);
  gripAndTrigger(g, BLACK, 0.075, -0.045);
  supportHand(part(g, 'leftArm'), -0.012, -0.036, -0.28);
  return { muzzleZ: -0.73, muzzleY: 0.02, cycle: 'bolt', travel: 0.07 };
}

/** 칼날 하나(끝이 -z). 던져져 날아가는 것과 손 위에 뜬 것이 같이 쓴다 */
export function bladeGeometry(): THREE.BufferGeometry {
  const tint = (geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry => {
    const n = geo.index ? geo.toNonIndexed() : geo;
    n.computeVertexNormals();
    const c = new THREE.Color(hex);
    const p = n.getAttribute('position');
    const nor = n.getAttribute('normal');
    const out = new Float32Array(p.count * 3);
    // 면 방향마다 밝기를 다르게(빛 없이도 날이 서 보이게)
    for (let i = 0; i < p.count; i++) {
      const k = 0.55 + 0.45 * Math.abs(nor.getX(i) * 0.75 + nor.getY(i) * 0.6);
      out.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    n.setAttribute('color', new THREE.BufferAttribute(out, 3));
    n.deleteAttribute('uv');
    return n;
  };
  const cone = (r: number, len: number, z: number, flip: boolean, hex: number): THREE.BufferGeometry =>
    tint(new THREE.ConeGeometry(r, len, 4).rotateX(flip ? Math.PI / 2 : -Math.PI / 2).scale(1, 0.22, 1).translate(0, 0, z), hex);
  return mergeGeometries([
    cone(0.021, 0.17, -0.085, false, 0xe8fbff),
    cone(0.021, 0.06, 0.03, true, 0x9fdcec),
    tint(new THREE.CylinderGeometry(0.0055, 0.0055, 0.05, 6).rotateX(Math.PI / 2).translate(0, 0, 0.075), 0x2b3a48),
    tint(new THREE.TorusGeometry(0.011, 0.003, 5, 10).rotateY(Math.PI / 2).translate(0, 0, 0.108), 0x57e0ff),
  ])!;
}

const BLADE_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });
let bladeGeo: THREE.BufferGeometry | null = null;

/** 손 위에 부채꼴로 떠 있는 자리(가운데부터 바깥으로): x, y, 기울기 */
const BLADE_SPOTS = [[0, 0.135, 0], [-0.058, 0.118, 0.34], [0.058, 0.118, -0.34], [-0.104, 0.074, 0.72], [0.104, 0.074, -0.72]] as const;

/** 칼바람: 편 손 위에 칼날 다섯. 남은 수만큼만 보인다(viewmodel이 orbit 자식을 켜고 끈다) */
export function buildBlades(g: THREE.Group): Built {
  bladeGeo ??= bladeGeometry();
  const orbit = new THREE.Group();
  orbit.name = 'orbit';
  for (const [x, y, tilt] of BLADE_SPOTS) {
    const b = new THREE.Mesh(bladeGeo, BLADE_MAT);
    b.position.set(x, y, -0.03);
    // 끝이 앞쪽 위를 보고 부채처럼 벌어진다
    b.rotation.set(0.72, 0, tilt, 'ZXY');
    b.scale.setScalar(0.92);
    orbit.add(b);
  }
  orbit.position.set(-0.05, 0.03, 0.02);
  g.add(orbit);
  anchorHoldHand(g);
  return { muzzleZ: -0.2, muzzleY: 0.12, cycle: 'none', travel: 0 };
}

const TUBE = new THREE.MeshStandardMaterial({ color: 0xf3efe6, metalness: 0.1, roughness: 0.45 });
const DARK = new THREE.MeshStandardMaterial({ color: 0x23262d, metalness: 0.3, roughness: 0.5 });
const PAINTS = [0xff4f8b, 0x35c6ff, 0xffd23e, 0x8a5bff].map((c) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.05, roughness: 0.35 }));

/** 물감포: 굵은 흰 통에 물감 얼룩, 위에 물감통 넷 */
export function buildRocket(g: THREE.Group): Built {
  const tube = (mat: THREE.Material, r0: number, r1: number, len: number, z: number, open = false): void => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 14, 1, open), mat);
    m.rotation.x = Math.PI / 2;
    m.position.set(0, 0.03, z);
    g.add(m);
  };
  tube(TUBE, 0.054, 0.054, 0.5, -0.12);
  tube(DARK, 0.06, 0.056, 0.05, -0.38);
  tube(DARK, 0.056, 0.05, 0.05, 0.13);
  tube(DARK, 0.05, 0.07, 0.07, 0.18);
  // 포구: 어두운 안쪽과 물감이 묻은 테
  tube(DARK, 0.048, 0.048, 0.004, -0.408);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 6, 18), PAINTS[0]!);
  rim.position.set(0, 0.03, -0.405);
  g.add(rim);
  // 통에 튄 물감
  const blobs = [[0.9, -0.3, 0.03, 0], [2.3, -0.24, 0.022, 1], [1.5, -0.16, 0.026, 2], [2.7, -0.06, 0.03, 3], [0.6, -0.1, 0.02, 1], [1.9, -0.02, 0.018, 0], [2.5, -0.33, 0.018, 2], [1.2, 0.05, 0.022, 3]] as const;
  for (const [a, z, r, c] of blobs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), PAINTS[c]!);
    m.position.set(Math.cos(a) * 0.05, 0.03 + Math.sin(a) * 0.05, z);
    m.scale.set(1, 1, 1.3);
    m.lookAt(0, 0.03, z);
    m.scale.z = 0.22;
    g.add(m);
  }
  // 물감통 넷(위)과 관
  box(g, DARK, 0.03, 0.012, 0.17, 0, 0.088, -0.03);
  PAINTS.forEach((mat, i) => {
    const z = -0.095 + i * 0.043;
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.045, 10), mat);
    can.position.set(0, 0.115, z);
    g.add(can);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0195, 0.008, 10), DARK);
    lid.position.set(0, 0.14, z);
    g.add(lid);
  });
  box(g, DARK, 0.03, 0.03, 0.18, 0, -0.03, 0.0);
  gripAndTrigger(g, DARK, 0.05, -0.05);
  box(g, DARK, 0.034, 0.04, 0.05, 0, -0.04, -0.25);
  supportHand(part(g, 'leftArm'), -0.012, -0.055, -0.25);
  return { muzzleZ: -0.42, muzzleY: 0.03, cycle: 'none', travel: 0 };
}

/** 날아가는 포탄: 물감이 든 둥근 탄과 꼬리날개. 앞이 +z(lookAt) */
export function shellGeometry(): THREE.BufferGeometry {
  const c = (geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry => {
    const n = geo.index ? geo.toNonIndexed() : geo;
    n.computeVertexNormals();
    const col = new THREE.Color(hex);
    const count = n.getAttribute('position').count;
    n.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => col.toArray()).flat()), 3));
    n.deleteAttribute('uv');
    return n;
  };
  const fins = [0, 1, 2, 3].map((i) => c(new THREE.BoxGeometry(0.012, 0.13, 0.1).translate(0, 0.075, -0.2).rotateZ((i * Math.PI) / 2 + 0.785), 0x23262d));
  return mergeGeometries([
    c(new THREE.SphereGeometry(0.09, 12, 8).scale(1, 1, 1.5), 0xff4f8b),
    c(new THREE.CylinderGeometry(0.093, 0.093, 0.05, 12).rotateX(Math.PI / 2), 0xffd23e),
    c(new THREE.CylinderGeometry(0.035, 0.07, 0.16, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.17), 0x8a5bff),
    ...fins,
  ])!;
}
