/**
 * 궁극기 무기 모델(§P-1): 칼바람(떠다니는 칼날 다섯), 명품(골드·블랙 저격총), 물감포(어깨에 메는 뚱뚱한 로켓포).
 * 좌표는 models/weapons.ts와 같다: x 오른쪽, y 위, -z 앞.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { decoTexture, paintTexture } from '../textures';
import { sealHand, supportHand } from './arms';
import { box, cylZ, ejectionPort, gripAndTrigger, part, type Built } from './weapons';

const BLACK = new THREE.MeshStandardMaterial({ color: 0x17181c, metalness: 0.4, roughness: 0.34 });
const GOLD = new THREE.MeshStandardMaterial({ color: 0xf0bd48, emissive: 0x4a3006, metalness: 0.45, roughness: 0.28 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0xffb02e, emissive: 0x7a3d00, metalness: 0.6, roughness: 0.12 });
let decoMat: THREE.MeshStandardMaterial | null = null;
const deco = (): THREE.MeshStandardMaterial => (decoMat ??= new THREE.MeshStandardMaterial({ map: decoTexture(), metalness: 0.4, roughness: 0.32 }));

/** 옆모습(z, y)을 폭 w만큼 두께를 준 판. 옆면(face)에는 그림이 테두리에 꼭 맞게 들어간다 */
function slab(g: THREE.Object3D, pts: readonly (readonly [number, number])[], w: number, face: THREE.Material, edge: THREE.Material, x = 0): void {
  const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const bevel = 0.004;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1 });
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!;
  const p = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - min.x) / (max.x - min.x), (p.getY(i) - min.y) / (max.y - min.y));
  geo.translate(0, 0, bevel - w / 2).rotateY(-Math.PI / 2).translate(x, 0, 0);
  g.add(new THREE.Mesh(geo, [face, edge]));
}

/** 명품: 금색 덮개를 씌운 두꺼운 총열, 검정 뼈대, 각진 문양을 새긴 속이 꽉 찬 개머리판(골드·블랙 투톤) */
export function buildOpus(g: THREE.Group): Built {
  // 총열: 검정 심 위에 길게 덮은 금 덮개(아랫단은 계단처럼 꺾인다)
  box(g, BLACK, 0.044, 0.05, 0.56, 0, 0.008, -0.43);
  slab(g, [[-0.7, 0.046], [-0.1, 0.05], [-0.1, 0.012], [-0.2, 0.012], [-0.225, -0.004], [-0.36, -0.004], [-0.385, 0.012], [-0.54, 0.012], [-0.56, 0.022], [-0.7, 0.022]], 0.056, GOLD, GOLD);
  // 덮개 옆의 비스듬한 홈
  for (let i = 0; i < 9; i++) box(g, BLACK, 0.059, 0.008, 0.026, 0, 0.034, -0.66 + i * 0.045, 0.5);
  // 위쪽 검정 등줄기
  box(g, BLACK, 0.018, 0.008, 0.5, 0, 0.052, -0.42);
  // 총구
  box(g, BLACK, 0.05, 0.05, 0.03, 0, 0.022, -0.715);
  box(g, GOLD, 0.058, 0.058, 0.012, 0, 0.022, -0.738);
  cylZ(g, BLACK, 0.013, 0.013, 0.006, 12, 0, 0.022, -0.746);
  // 앞덮개: 검정에 금 쐐기
  slab(g, [[-0.42, -0.014], [-0.12, -0.014], [-0.12, -0.05], [-0.34, -0.044]], 0.046, BLACK, BLACK);
  slab(g, [[-0.4, -0.02], [-0.3, -0.02], [-0.325, -0.038], [-0.345, -0.038]], 0.05, GOLD, GOLD);
  slab(g, [[-0.275, -0.02], [-0.19, -0.02], [-0.215, -0.038], [-0.3, -0.038]], 0.05, GOLD, GOLD);
  // 총몸: 검정 뼈대 + 꺾인 금 옆판
  slab(g, [[-0.14, 0.048], [0.1, 0.044], [0.1, -0.034], [-0.14, -0.046]], 0.05, BLACK, BLACK);
  slab(g, [[-0.125, 0.008], [-0.045, 0.008], [-0.02, -0.012], [0.09, -0.012], [0.09, -0.028], [-0.03, -0.028], [-0.055, -0.01], [-0.125, -0.01]], 0.055, GOLD, GOLD);
  ejectionPort(g, 0.0265, 0.028, -0.035, 0.05);
  // 볼트: 금 구슬 손잡이
  const bolt = part(g, 'bolt', 0, 0.03, 0.02);
  cylZ(bolt, GOLD, 0.012, 0.012, 0.055, 8, 0, 0.034, 0.05);
  box(bolt, BLACK, 0.036, 0.009, 0.009, 0.036, 0.028, 0.03);
  const knob = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 1), GOLD);
  knob.position.set(0.058, 0.024, 0.03);
  bolt.add(knob);
  // 스코프: 짧고 굵은 검정 경통, 금 테, 호박색 렌즈
  for (const z of [-0.09, 0.0]) box(g, GOLD, 0.026, 0.026, 0.016, 0, 0.062, z);
  cylZ(g, BLACK, 0.023, 0.023, 0.17, 10, 0, 0.09, -0.045);
  cylZ(g, GOLD, 0.033, 0.026, 0.05, 10, 0, 0.09, -0.15);
  cylZ(g, GLASS, 0.028, 0.028, 0.004, 10, 0, 0.09, -0.177);
  cylZ(g, BLACK, 0.029, 0.023, 0.04, 10, 0, 0.09, 0.055);
  cylZ(g, GOLD, 0.031, 0.031, 0.008, 10, 0, 0.09, 0.077);
  cylZ(g, GLASS, 0.025, 0.025, 0.003, 10, 0, 0.09, 0.082);
  box(g, GOLD, 0.02, 0.014, 0.03, 0, 0.117, -0.045);
  // 탄창: 검정에 금 바닥
  const mag = part(g, 'mag');
  box(mag, BLACK, 0.036, 0.05, 0.075, 0, -0.062, -0.075);
  box(mag, GOLD, 0.04, 0.012, 0.08, 0, -0.088, -0.075);
  // 개머리판: 목은 검정, 뒤로 갈수록 두꺼워지는 금판에 각진 문양
  slab(g, [[0.08, 0.04], [0.17, 0.03], [0.17, -0.05], [0.08, -0.034]], 0.042, BLACK, BLACK);
  slab(g, [[0.125, 0.036], [0.35, 0.02], [0.35, -0.13], [0.315, -0.13], [0.165, -0.058], [0.125, -0.03]], 0.05, deco(), GOLD);
  slab(g, [[0.35, 0.022], [0.366, 0.022], [0.366, -0.134], [0.35, -0.134]], 0.052, BLACK, BLACK);
  gripAndTrigger(g, BLACK, 0.075, -0.045);
  supportHand(part(g, 'leftArm'), -0.012, -0.046, -0.28);
  return { muzzleZ: -0.76, muzzleY: 0.022, cycle: 'bolt', travel: 0.07 };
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

/** 칼바람 양손 자리(모델 좌표, 화면에서는 좌우 대칭) */
export const SEAL_AT = { right: [0.04, 0.03, 0.06], left: [-0.573, 0.03, 0.06] } as const;

/** 칼바람: 두 손가락을 세운 양손과 칼날 다섯. 1인칭에서는 viewmodel이 orbit 자식을 화면 둘레로 옮기고 남은 수만큼만 보인다(여기 자리는 무기 사진용) */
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
  // 두 손가락을 세운 양손. 던질 때 viewmodel이 앞으로 뻗는다
  for (const left of [false, true]) {
    const seal = new THREE.Group();
    seal.name = left ? 'sealL' : 'sealR';
    sealHand(seal, left);
    const [x, y, z] = SEAL_AT[left ? 'left' : 'right'];
    seal.position.set(x, y, z);
    g.add(seal);
  }
  return { muzzleZ: -0.2, muzzleY: 0.12, cycle: 'none', travel: 0 };
}

const DARK = new THREE.MeshStandardMaterial({ color: 0x23262d, metalness: 0.3, roughness: 0.5 });
const CREAM = new THREE.MeshStandardMaterial({ color: 0xf1e8d3, metalness: 0.05, roughness: 0.5 });
const PINK = new THREE.MeshStandardMaterial({ color: 0xff3f82, metalness: 0.05, roughness: 0.32 });
const YELLOW = new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: 0.05, roughness: 0.35 });
let paintMat: THREE.MeshStandardMaterial | null = null;
const painted = (): THREE.MeshStandardMaterial => (paintMat ??= new THREE.MeshStandardMaterial({ map: paintTexture(), metalness: 0.15, roughness: 0.42 }));

/** 물감포: 어깨에 메는 뚱뚱한 로켓포. 포구 밖으로 통통한 탄두가 나와 있고, 통 뒤는 화면 밖(어깨 너머)까지 이어진다 */
export function buildRocket(g: THREE.Group): Built {
  const [cx, cy] = [0.045, 0.125];
  const ring = (mat: THREE.Material, r0: number, r1: number, len: number, z: number, segs = 20): THREE.Mesh => cylZ(g, mat, r0, r1, len, segs, cx, cy, z);
  // 통: 물감을 뒤집어쓴 굵은 몸통
  ring(painted(), 0.105, 0.105, 0.8, 0.12);
  // 앞: 두꺼운 테와 노란 띠
  ring(DARK, 0.115, 0.115, 0.06, -0.26);
  ring(YELLOW, 0.118, 0.118, 0.02, -0.235);
  // 가운데 보강 테
  for (const z of [-0.09, 0.2]) ring(DARK, 0.112, 0.112, 0.026, z);
  // 뒤: 살짝 벌어진 배기구
  ring(DARK, 0.114, 0.114, 0.05, 0.53);
  ring(DARK, 0.114, 0.132, 0.08, 0.59);
  ring(YELLOW, 0.134, 0.134, 0.014, 0.632);
  // 탄두: 통보다 뚱뚱한 분홍 코와 크림색 띠, 짧은 뇌관
  ring(DARK, 0.142, 0.1, 0.05, -0.31);
  ring(PINK, 0.15, 0.142, 0.05, -0.355);
  ring(CREAM, 0.153, 0.153, 0.026, -0.385);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.15, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), PINK);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(1, 1.3, 1);
  nose.position.set(cx, cy, -0.395);
  g.add(nose);
  ring(YELLOW, 0.03, 0.04, 0.03, -0.592, 12);
  // 왼쪽 옆의 네모 조준기
  box(g, DARK, 0.03, 0.03, 0.1, cx - 0.105, cy + 0.045, -0.06);
  box(g, DARK, 0.05, 0.062, 0.05, cx - 0.125, cy + 0.085, -0.09);
  box(g, YELLOW, 0.042, 0.05, 0.004, cx - 0.125, cy + 0.087, -0.064);
  box(g, DARK, 0.03, 0.036, 0.004, cx - 0.125, cy + 0.087, -0.061);
  // 위 손잡이와 어깨 받침
  box(g, DARK, 0.022, 0.014, 0.17, cx, cy + 0.142, 0.05);
  for (const z of [-0.025, 0.125]) box(g, DARK, 0.022, 0.05, 0.02, cx, cy + 0.12, z);
  box(g, DARK, 0.09, 0.05, 0.17, cx, cy - 0.115, 0.29);
  // 손잡이 둘
  box(g, DARK, 0.04, 0.05, 0.2, 0.01, -0.002, 0.03);
  gripAndTrigger(g, DARK, 0.05, -0.03);
  box(g, DARK, 0.044, 0.06, 0.07, 0.0, 0.0, -0.2);
  supportHand(part(g, 'leftArm'), -0.012, -0.03, -0.2);
  return { muzzleZ: -0.62, muzzleY: cy, cycle: 'none', travel: 0 };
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
    c(new THREE.CylinderGeometry(0.093, 0.093, 0.05, 12).rotateX(Math.PI / 2), 0xf1e8d3),
    c(new THREE.CylinderGeometry(0.035, 0.07, 0.16, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.17), 0x8a5bff),
    ...fins,
  ])!;
}
