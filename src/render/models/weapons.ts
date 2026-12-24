/**
 * 1인칭 무기 모델(스타일라이즈드 로우폴리, H2/H5). 카메라 좌표: x 오른쪽, y 위, -z 앞.
 * 반환 그룹에는 총구 위치를 나타내는 'muzzle' 자식이 있다.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bombLeftHand, bombRightHand, gripHand, knifeHand, pistolSupportHand, supportHand } from './arms';
import { buildKarambitVoid } from './karambit';
import { buildBlades, buildOpus, buildRocket, shellGeometry } from './ult-weapons';
import type { SkinId } from '../../data/skins';
import type { ProjectileId } from '../../data/throwables';
import type { WeaponClass, WeaponId } from '../../data/weapons';
import { neonPunkMagTexture, neonPunkTexture, woodGrainTexture } from '../textures';

const GUNMETAL = new THREE.MeshStandardMaterial({ color: 0x5c6673, metalness: 0.3, roughness: 0.42 });
const DARK_METAL = new THREE.MeshStandardMaterial({ color: 0x353c45, metalness: 0.28, roughness: 0.48 });
const STEEL = new THREE.MeshStandardMaterial({ color: 0xd4dce6, metalness: 0.42, roughness: 0.28 });
const POLYMER = new THREE.MeshStandardMaterial({ color: 0x2c3139, metalness: 0.08, roughness: 0.72 });
const TACTICAL_OD = new THREE.MeshStandardMaterial({ color: 0x56644c, metalness: 0.1, roughness: 0.68 });
const TACTICAL_SLATE = new THREE.MeshStandardMaterial({ color: 0x465b6e, metalness: 0.18, roughness: 0.6 });
const SHELL_RED = new THREE.MeshStandardMaterial({ color: 0xb9382c, metalness: 0.1, roughness: 0.5 });
const BRASS = new THREE.MeshStandardMaterial({ color: 0xc9a24b, metalness: 0.75, roughness: 0.3 });
const LENS = new THREE.MeshStandardMaterial({ color: 0x1b5685, emissive: 0x0b253d, metalness: 0.9, roughness: 0.12 });

// 네온 펑크 시그니처 스킨 전용 재질
const NP_CARBON = new THREE.MeshStandardMaterial({ color: 0x171a22, metalness: 0.32, roughness: 0.42 });
const NP_WHITE = new THREE.MeshStandardMaterial({ color: 0xeef3fa, metalness: 0.22, roughness: 0.34 });
const NP_GOLD = new THREE.MeshStandardMaterial({ color: 0xe8b852, emissive: 0x3a2606, metalness: 0.78, roughness: 0.24 });
const NP_CYAN_GLOW = new THREE.MeshStandardMaterial({ color: 0x5ef8ff, emissive: 0x16d9f5, emissiveIntensity: 1.4, metalness: 0.1, roughness: 0.2 });
const NP_MAGENTA_GLOW = new THREE.MeshStandardMaterial({ color: 0xff5ce6, emissive: 0xd91eb8, emissiveIntensity: 1.25, metalness: 0.1, roughness: 0.22 });

let woodMatCache: THREE.MeshStandardMaterial | null = null;
function woodMat(): THREE.MeshStandardMaterial {
  if (!woodMatCache) {
    woodMatCache = new THREE.MeshStandardMaterial({
      map: woodGrainTexture(),
      roughness: 0.76,
      metalness: 0.04,
    });
  }
  return woodMatCache;
}

let npBodyMatCache: THREE.MeshStandardMaterial | null = null;
function npBodyMat(): THREE.MeshStandardMaterial {
  if (!npBodyMatCache) {
    npBodyMatCache = new THREE.MeshStandardMaterial({
      map: neonPunkTexture(),
      emissive: 0x2a0c38,
      emissiveIntensity: 0.45,
      metalness: 0.34,
      roughness: 0.32,
    });
  }
  return npBodyMatCache;
}

let npMagMatCache: THREE.MeshStandardMaterial | null = null;
function npMagMat(): THREE.MeshStandardMaterial {
  if (!npMagMatCache) {
    npMagMatCache = new THREE.MeshStandardMaterial({
      map: neonPunkMagTexture(),
      emissive: 0x38083a,
      emissiveIntensity: 0.4,
      metalness: 0.28,
      roughness: 0.34,
    });
  }
  return npMagMatCache;
}

export function box(
  g: THREE.Group, mat: THREE.Material,
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}

/** Z축(앞뒤)으로 누운 원통(총열·가스튜브·스코프 경통 등) */
export function cylZ(
  g: THREE.Group, mat: THREE.Material,
  rTop: number, rBot: number, len: number, segs: number,
  x: number, y: number, z: number,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, segs), mat);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

/** 다단 곡선 탄창(레퍼런스 2의 휘어진 바나나 탄창) */
function curvedMag(
  g: THREE.Group, mat: THREE.Material,
  x: number, y: number, z: number,
  w: number, d: number, segs: number, segH: number, startAngle: number, stepAngle: number,
): void {
  let cy = y;
  let cz = z;
  let angle = startAngle;
  for (let i = 0; i < segs; i++) {
    const dy = -Math.cos(angle) * segH;
    const dz = -Math.sin(angle) * segH;
    box(g, mat, w, segH + 0.008, d, x, cy + dy / 2, cz + dz / 2, -angle);
    // 측면 보강 리브
    box(g, GUNMETAL, w + 0.004, segH * 0.8, 0.008, x, cy + dy / 2, cz + dz / 2, -angle);
    cy += dy;
    cz += dz;
    angle += stepAngle;
  }
  // 탄창 바닥판
  box(g, DARK_METAL, w + 0.008, 0.014, d + 0.01, x, cy - 0.005, cz - 0.003, -(angle - stepAngle));
}

/**
 * 움직이는 부품(§H1-6): name으로 찾는 회전축(pivot) 그룹을 만들고, 안쪽 그룹을 돌려준다.
 * 안쪽 그룹은 축 위치만큼 되돌려 두어서, 부품 좌표를 총 기준 그대로 쓸 수 있다.
 */
export function part(g: THREE.Object3D, name: string, px = 0, py = 0, pz = 0): THREE.Group {
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.position.set(px, py, pz);
  pivot.userData.rest = pivot.position.clone();
  const inner = new THREE.Group();
  inner.position.set(-px, -py, -pz);
  pivot.add(inner);
  g.add(pivot);
  return inner;
}

/** 탄피가 튀어나오는 자리(배출구 바로 바깥) */
function ejectPoint(g: THREE.Group, x: number, y: number, z: number): void {
  const o = new THREE.Object3D();
  o.name = 'eject';
  o.position.set(x, y, z);
  g.add(o);
}

/** 배출구(우측) + 덮개 */
export function ejectionPort(g: THREE.Group, x: number, y: number, z: number, len = 0.05): void {
  box(g, POLYMER, 0.004, 0.022, len, x, y, z);
  box(g, STEEL, 0.003, 0.008, len * 0.8, x + 0.002, y + 0.002, z);
  ejectPoint(g, x + 0.012, y + 0.004, z);
}

/** 방아쇠 울 + 방아쇠 + 권총 손잡이 + 오른손/팔 */
export function gripAndTrigger(g: THREE.Group, gripMat: THREE.Material, z: number, y = -0.055): void {
  // 방아쇠 울
  box(g, DARK_METAL, 0.016, 0.008, 0.058, 0, y - 0.01, z - 0.045);
  box(g, DARK_METAL, 0.016, 0.028, 0.008, 0, y + 0.003, z - 0.072);
  // 방아쇠
  box(g, STEEL, 0.007, 0.024, 0.008, 0, y + 0.004, z - 0.046, 0.35);
  // 손잡이 + 손가락 홈 + 뒤쪽 비버테일
  box(g, gripMat, 0.036, 0.105, 0.046, 0, y - 0.04, z + 0.012, 0.28);
  for (let i = 0; i < 3; i++) box(g, POLYMER, 0.038, 0.006, 0.01, 0, y - 0.02 - i * 0.025, z - 0.008 + i * 0.007, 0.28);
  box(g, gripMat, 0.03, 0.014, 0.03, 0, y + 0.012, z + 0.04, -0.3);
  gripHand(g, z, y);
}

/** 고리(멜빵 고정) */
function slingLoop(g: THREE.Group, x: number, y: number, z: number): void {
  box(g, STEEL, 0.004, 0.018, 0.012, x, y, z);
  box(g, STEEL, 0.004, 0.004, 0.02, x, y - 0.01, z);
}

/** 바이퍼: 우드 핸드가드·개머리판 + 곡선 탄창 + 가스튜브 + 삼각 가늠쇠 */
function buildViper(g: THREE.Group): Built {
  const wood = woodMat();
  // 리시버 본체 + 베벨 느낌의 상단 덮개 + 리벳
  box(g, DARK_METAL, 0.056, 0.062, 0.25, 0, -0.008, -0.02);
  box(g, GUNMETAL, 0.052, 0.03, 0.24, 0, 0.028, -0.015);
  box(g, GUNMETAL, 0.04, 0.014, 0.22, 0, 0.045, -0.012);
  for (const rz of [-0.12, -0.06, 0.06]) box(g, STEEL, 0.058, 0.006, 0.006, 0, -0.02, rz);
  // 배출구 + 셀렉터 레버 + 탄창 멈치
  ejectionPort(g, 0.029, 0.014, -0.03, 0.06);
  box(g, DARK_METAL, 0.008, 0.012, 0.07, 0.03, 0.002, 0.01, 0.08);
  box(g, STEEL, 0.008, 0.01, 0.01, 0.03, -0.03, -0.06);
  // 장전 손잡이(쏠 때 뒤로 튄다)
  const bolt = part(g, 'bolt');
  box(bolt, STEEL, 0.024, 0.012, 0.018, 0.038, 0.016, -0.05);
  box(bolt, STEEL, 0.008, 0.008, 0.07, 0.03, 0.022, -0.02);
  // 가늠자 블록
  box(g, GUNMETAL, 0.042, 0.026, 0.06, 0, 0.044, -0.155);
  box(g, DARK_METAL, 0.024, 0.014, 0.025, 0, 0.058, -0.15);

  // 우드 상/하 핸드가드 + 측면 통풍 슬롯
  box(g, wood, 0.054, 0.046, 0.175, 0, -0.006, -0.255);
  box(g, wood, 0.046, 0.032, 0.165, 0, 0.028, -0.25);
  box(g, DARK_METAL, 0.058, 0.009, 0.026, 0, 0.014, -0.22);
  box(g, DARK_METAL, 0.058, 0.009, 0.026, 0, 0.014, -0.27);
  // 핸드가드 고정 밴드
  box(g, DARK_METAL, 0.056, 0.054, 0.018, 0, 0.008, -0.342);

  // 원통형 총열 + 상단 가스튜브 + 하단 꼬질대 + 소염기
  cylZ(g, DARK_METAL, 0.012, 0.013, 0.24, 8, 0, 0.004, -0.45);
  cylZ(g, GUNMETAL, 0.01, 0.01, 0.12, 8, 0, 0.03, -0.39);
  cylZ(g, DARK_METAL, 0.004, 0.004, 0.2, 6, 0, -0.014, -0.44);
  cylZ(g, GUNMETAL, 0.015, 0.013, 0.03, 8, 0, 0.004, -0.575);
  // 가스블록
  box(g, GUNMETAL, 0.024, 0.042, 0.028, 0, 0.018, -0.44, -0.22);
  // 앞 삼각 가늠쇠 포스트
  box(g, DARK_METAL, 0.018, 0.056, 0.024, 0, 0.032, -0.545, -0.18);
  box(g, DARK_METAL, 0.006, 0.028, 0.014, -0.008, 0.056, -0.548);
  box(g, DARK_METAL, 0.006, 0.028, 0.014, 0.008, 0.056, -0.548);
  box(g, STEEL, 0.004, 0.018, 0.004, 0, 0.054, -0.548);

  // 다단 곡선 바나나 탄창
  curvedMag(part(g, 'mag'), DARK_METAL, 0, -0.04, -0.095, 0.034, 0.058, 4, 0.042, 0.14, 0.14);

  // 우드 개머리판(경사) + 고무 패드 + 멜빵 고리
  box(g, wood, 0.046, 0.068, 0.2, 0, -0.016, 0.2, -0.12);
  box(g, DARK_METAL, 0.048, 0.074, 0.018, 0, -0.028, 0.305, -0.12);
  slingLoop(g, 0, -0.06, 0.24);

  gripAndTrigger(g, wood, 0.05, -0.04);
  supportHand(part(g, 'leftArm'), -0.012, -0.044, -0.24);
  return { muzzleZ: -0.6, muzzleY: 0.006, cycle: 'auto', travel: 0.03 };
}

/**
 * 바이퍼 네온 펑크 스킨: 마젠타→시안 홀로 리시버 + 골드 육각 핸드가드 + 화이트 각진 트림 +
 * 시안 네온 발광 라인 + 톱니 버트패드 오픈 프레임 스톡 + 곡선 마젠타 탄창.
 */
function buildViperNeonPunk(g: THREE.Group): Built {
  const body = npBodyMat();
  const mag = npMagMat();

  // 리시버 본체(마젠타↔시안 홀로 그라데이션) + 카본/화이트 상단 프레임
  box(g, body, 0.058, 0.064, 0.255, 0, -0.006, -0.02);
  box(g, NP_CARBON, 0.054, 0.024, 0.245, 0, 0.032, -0.016);
  // 상단 화이트 엣지 레일 & 마젠타·시안 듀얼 홀로 배지(1인칭 시야 중앙 상단 포인트)
  box(g, NP_WHITE, 0.044, 0.009, 0.23, 0, 0.046, -0.014);
  box(g, NP_MAGENTA_GLOW, 0.022, 0.012, 0.034, -0.008, 0.053, -0.035);
  box(g, NP_CYAN_GLOW, 0.022, 0.012, 0.034, 0.008, 0.053, 0.002);
  // 측면 골드 회로 라인 & 시안 발광 슬릿
  box(g, NP_GOLD, 0.062, 0.008, 0.16, 0, 0.024, 0.005);
  box(g, NP_CYAN_GLOW, 0.061, 0.006, 0.14, 0, 0.036, -0.035);
  // 우측 장전 손잡이(쏠 때 뒤로 튄다) & 골드 셀렉터 + 배출구
  box(part(g, 'bolt'), NP_GOLD, 0.026, 0.012, 0.02, 0.04, 0.018, -0.05);
  ejectionPort(g, 0.03, 0.012, -0.02, 0.055);
  box(g, NP_CARBON, 0.008, 0.012, 0.072, 0.032, 0.002, 0.012, 0.08);
  // 후방 가늠자 블록(카본 + 시안 포인트)
  box(g, NP_CARBON, 0.042, 0.022, 0.052, 0, 0.046, -0.148);
  box(g, NP_CYAN_GLOW, 0.016, 0.006, 0.02, 0, 0.059, -0.148);

  // 각진 사이버 핸드가드(매트 블랙 하단 + 화이트 상단 프레임 + 브러시드 골드 육각 아머 3연속)
  box(g, NP_CARBON, 0.056, 0.05, 0.19, 0, -0.006, -0.255);
  box(g, NP_WHITE, 0.048, 0.026, 0.18, 0, 0.03, -0.252);
  // 골드 육각 스타일 측면 아머 플레이트 3개(좌/우) + 하단 골드 스트립
  for (let i = 0; i < 3; i++) {
    const z = -0.195 - i * 0.054;
    box(g, NP_GOLD, 0.062, 0.024, 0.036, 0, 0.014, z, 0, 0, 0);
    box(g, NP_CARBON, 0.064, 0.008, 0.012, 0, 0.014, z - 0.024);
  }
  box(g, NP_GOLD, 0.06, 0.01, 0.17, 0, -0.022, -0.255);
  // 핸드가드 내부 시안 네온 발광 코어 & 전방 시안 팁
  box(g, NP_CYAN_GLOW, 0.052, 0.008, 0.165, 0, 0.044, -0.255);
  box(g, NP_CYAN_GLOW, 0.032, 0.012, 0.024, 0, -0.014, -0.352);
  // 핸드가드 전방 화이트 칼라
  box(g, NP_WHITE, 0.058, 0.054, 0.016, 0, 0.008, -0.348);

  // 날렵한 카본 총열 + 다중 슬롯 사이버 컴펜세이터 + 화이트/시안 앞 가늠쇠
  cylZ(g, NP_CARBON, 0.012, 0.013, 0.24, 8, 0, 0.006, -0.45);
  cylZ(g, NP_WHITE, 0.009, 0.009, 0.11, 8, 0, 0.03, -0.39);
  // 다중 슬롯 컴펜세이터
  box(g, NP_CARBON, 0.024, 0.024, 0.095, 0, 0.006, -0.56);
  for (let i = 0; i < 3; i++) {
    box(g, NP_CYAN_GLOW, 0.026, 0.006, 0.01, 0, 0.006, -0.53 - i * 0.024);
  }
  // 전방 각진 가늠쇠 프레임(화이트 외곽 + 시안 포스트)
  box(g, NP_CARBON, 0.02, 0.052, 0.028, 0, 0.03, -0.46, -0.26);
  box(g, NP_WHITE, 0.007, 0.026, 0.014, -0.009, 0.054, -0.465);
  box(g, NP_WHITE, 0.007, 0.026, 0.014, 0.009, 0.054, -0.465);
  box(g, NP_CYAN_GLOW, 0.004, 0.018, 0.005, 0, 0.052, -0.465);

  // 다단 곡선 바나나 탄창(마젠타 네온 펑크 텍스처 + 골드 하단 캡)
  const magPart = part(g, 'mag');
  curvedMag(magPart, mag, 0, -0.04, -0.095, 0.035, 0.06, 4, 0.042, 0.14, 0.14);
  box(magPart, NP_GOLD, 0.038, 0.014, 0.062, 0, -0.195, -0.158, 0.42);

  // 오픈 프레임 사이버 개머리판(카본 상/하 빔 + 하단 시안 네온 발광 + 골드 육각 인레이 + 실버 톱니 버트패드)
  box(g, NP_CARBON, 0.044, 0.03, 0.21, 0, 0.006, 0.2, -0.06);
  box(g, NP_CARBON, 0.038, 0.02, 0.19, 0, -0.046, 0.205, 0.14);
  box(g, NP_CYAN_GLOW, 0.04, 0.007, 0.18, 0, -0.058, 0.205, 0.14);
  box(g, NP_WHITE, 0.046, 0.007, 0.16, 0, 0.022, 0.19, -0.06);
  box(g, NP_GOLD, 0.048, 0.022, 0.028, 0, 0.004, 0.27);
  // 실버 톱니 버트패드(4단)
  box(g, NP_CARBON, 0.046, 0.084, 0.02, 0, -0.024, 0.304, -0.06);
  for (let i = 0; i < 4; i++) {
    box(g, STEEL, 0.042, 0.012, 0.014, 0, 0.006 - i * 0.02, 0.318, 0.35);
  }

  // 카본 그립 + 골드/화이트 트리거 가드 & 시안 그립 엔드캡
  gripAndTrigger(g, NP_CARBON, 0.05, -0.04);
  box(g, NP_GOLD, 0.04, 0.014, 0.05, 0, -0.05, 0.056, 0.28);
  box(g, NP_CYAN_GLOW, 0.038, 0.012, 0.048, 0, -0.125, 0.075, 0.28);
  supportHand(part(g, 'leftArm'), -0.012, -0.044, -0.24);
  return { muzzleZ: -0.61, muzzleY: 0.008, cycle: 'auto', travel: 0.03 };
}

// 프라임 바이퍼 시그니처 스킨 전용 재질(모던 럭셔리 블랙·골드·펄 화이트·바이올렛)
const PRIME_BLACK = new THREE.MeshStandardMaterial({ color: 0x1d2026, metalness: 0.28, roughness: 0.5 });
const PRIME_GOLD = new THREE.MeshStandardMaterial({ color: 0xe6b84c, emissive: 0x382404, metalness: 0.84, roughness: 0.22 });
const PRIME_WHITE = new THREE.MeshStandardMaterial({ color: 0xe6ebf2, metalness: 0.26, roughness: 0.3 });
const PRIME_VIOLET = new THREE.MeshStandardMaterial({ color: 0x4e3672, emissive: 0x160b2b, metalness: 0.24, roughness: 0.44 });
const PRIME_GLOW = new THREE.MeshStandardMaterial({ color: 0xa694ff, emissive: 0x6b52ff, emissiveIntensity: 1.25, metalness: 0.12, roughness: 0.2 });

/**
 * 바이퍼 프라임 스킨: 무광 블랙 리시버 + 펄 화이트 상단 컷아웃 슈라우드·곡선 탄창 +
 * 딥 바이올렛 하단 핸드가드·방아쇠 + 브러시드 골드 총열·트림·오픈 트러스 스톡.
 */
function buildViperPrime(g: THREE.Group): Built {
  // 리시버 본체(무광 블랙 각진 바디 + 상단 골드 프레임 라인)
  box(g, PRIME_BLACK, 0.058, 0.062, 0.255, 0, -0.006, -0.02);
  box(g, PRIME_BLACK, 0.05, 0.022, 0.23, 0, 0.031, -0.018);
  // 리시버 측면 상단 골드 엣지 스트립 & 미세 바이올렛 에너지 라인
  box(g, PRIME_GOLD, 0.061, 0.007, 0.24, 0, 0.025, -0.025);
  box(g, PRIME_GLOW, 0.059, 0.004, 0.13, 0, 0.033, -0.045);
  // 후방 오픈 아치 골드 캐리 브리지(모던 컷아웃 디테일)
  box(g, PRIME_GOLD, 0.034, 0.008, 0.095, 0, 0.056, 0.038);
  box(g, PRIME_GOLD, 0.034, 0.024, 0.012, 0, 0.044, -0.006, 0.32);
  box(g, PRIME_GOLD, 0.034, 0.024, 0.012, 0, 0.044, 0.082, -0.35);
  // 중앙 상단 로우프로파일 골드 리어 사이트 + 에너지 도트
  box(g, PRIME_GOLD, 0.038, 0.018, 0.048, 0, 0.05, -0.085);
  box(g, PRIME_BLACK, 0.026, 0.012, 0.036, 0, 0.052, -0.085);
  box(g, PRIME_GLOW, 0.01, 0.008, 0.014, 0, 0.055, -0.085);
  // 우측 골드 장전 손잡이(쏠 때 뒤로 튄다) + 배출구
  box(part(g, 'bolt'), PRIME_GOLD, 0.026, 0.011, 0.022, 0.04, 0.018, -0.05);
  ejectionPort(g, 0.03, 0.012, -0.02, 0.055);
  // 매그웰 상단 골드 립 + 하단 골드 탄창 멈치
  box(g, PRIME_GOLD, 0.048, 0.014, 0.066, 0, -0.04, -0.095);
  box(g, PRIME_GOLD, 0.024, 0.018, 0.014, 0, -0.048, -0.048, 0.25);

  // 핸드가드: 하단 무광 블랙 스커트 + 측면 딥 바이올렛 패널 + 상단 펄 화이트 컷아웃 슈라우드
  box(g, PRIME_BLACK, 0.054, 0.026, 0.215, 0, -0.022, -0.255);
  box(g, PRIME_VIOLET, 0.058, 0.024, 0.205, 0, -0.005, -0.245);
  // 상단 펄 화이트 프레임(좌/우 빔 + 전/후 브리지로 컷아웃 느낌 연출)
  box(g, PRIME_WHITE, 0.054, 0.02, 0.056, 0, 0.024, -0.175);
  box(g, PRIME_WHITE, 0.014, 0.022, 0.16, -0.021, 0.024, -0.28);
  box(g, PRIME_WHITE, 0.014, 0.022, 0.16, 0.021, 0.024, -0.28);
  box(g, PRIME_WHITE, 0.054, 0.018, 0.042, 0, 0.024, -0.355);
  // 컷아웃 안쪽 골드 코어 레일 & 상단 화이트/골드 에지
  box(g, PRIME_GOLD, 0.022, 0.01, 0.175, 0, 0.026, -0.27);
  box(g, PRIME_GOLD, 0.058, 0.005, 0.21, 0, 0.012, -0.255);
  // 전방 사선 골드 노즈 & 하이테크 프론트 사이트
  box(g, PRIME_GOLD, 0.05, 0.042, 0.016, 0, 0.008, -0.378, 0.42);
  box(g, PRIME_GOLD, 0.014, 0.032, 0.016, 0, 0.044, -0.372);
  box(g, PRIME_GLOW, 0.005, 0.014, 0.006, 0, 0.052, -0.372);

  // 브러시드 골드 총열 + 상단 짧은 골드 가스 튜브
  cylZ(g, PRIME_GOLD, 0.012, 0.013, 0.22, 10, 0, 0.008, -0.475);
  cylZ(g, PRIME_GOLD, 0.015, 0.014, 0.036, 10, 0, 0.008, -0.578);
  cylZ(g, PRIME_GOLD, 0.007, 0.007, 0.095, 8, 0, 0.026, -0.425);

  // 펄 화이트·실버 다단 곡선 바나나 탄창 + 골드 바닥판 & 루프
  const magPart = part(g, 'mag');
  curvedMag(magPart, PRIME_WHITE, 0, -0.042, -0.095, 0.035, 0.06, 4, 0.042, 0.14, 0.14);
  box(magPart, PRIME_GOLD, 0.039, 0.013, 0.066, 0, -0.194, -0.158, 0.42);
  box(magPart, PRIME_GOLD, 0.024, 0.01, 0.018, 0, -0.204, -0.184, 0.42);

  // 스켈레톤 모던 스톡: 상단 무광 블랙 빔 + 하단 골드 삼각 트러스 + 펄 화이트 물결 버트패드
  box(g, PRIME_BLACK, 0.046, 0.03, 0.215, 0, 0.008, 0.195, -0.04);
  box(g, PRIME_GOLD, 0.048, 0.006, 0.195, 0, 0.024, 0.19, -0.04);
  // 하단 골드 오픈 트러스(경사 하단 빔 + 2개 대각 버팀대)
  box(g, PRIME_GOLD, 0.034, 0.014, 0.19, 0, -0.034, 0.205, 0.26);
  box(g, PRIME_GOLD, 0.028, 0.042, 0.012, 0, -0.018, 0.185, -0.45);
  box(g, PRIME_GOLD, 0.028, 0.056, 0.012, 0, -0.026, 0.255, 0.35);
  // 펄 화이트 물결 버트패드(4단)
  box(g, PRIME_BLACK, 0.046, 0.088, 0.016, 0, -0.022, 0.302, -0.04);
  for (let i = 0; i < 4; i++) {
    box(g, PRIME_WHITE, 0.044, 0.016, 0.013, 0, 0.012 - i * 0.022, 0.314, 0.25);
  }

  // 무광 블랙 권총 손잡이 + 골드 엣지/베이스 + 딥 바이올렛 방아쇠 + 골드 방아쇠 울
  gripAndTrigger(g, PRIME_BLACK, 0.05, -0.04);
  box(g, PRIME_VIOLET, 0.01, 0.026, 0.01, 0, -0.036, 0.004, 0.35);
  box(g, PRIME_GOLD, 0.02, 0.008, 0.062, 0, -0.052, 0.005);
  box(g, PRIME_GOLD, 0.039, 0.012, 0.052, 0, -0.128, 0.075, 0.28);
  box(g, PRIME_GOLD, 0.04, 0.008, 0.048, 0, -0.05, 0.056, 0.28);
  supportHand(part(g, 'leftArm'), -0.012, -0.044, -0.24);
  return { muzzleZ: -0.605, muzzleY: 0.008, cycle: 'auto', travel: 0.03 };
}

/** 랜서: 전술 카빈(피카티니 레일 + 도트 하우징 + 소염기 + 조절식 스톡) */
function buildLancer(g: THREE.Group): Built {
  // 상/하 리시버 + 매그웰 테
  box(g, GUNMETAL, 0.056, 0.054, 0.24, 0, 0.006, -0.03);
  box(g, DARK_METAL, 0.052, 0.032, 0.22, 0, -0.026, -0.03);
  box(g, DARK_METAL, 0.044, 0.02, 0.07, 0, -0.045, -0.095);
  // 배출구·덮개 + 전진 보조 버튼 + 탄창 멈치
  ejectionPort(g, 0.029, 0.006, -0.03, 0.055);
  cylZ(g, STEEL, 0.007, 0.007, 0.02, 6, 0.032, 0.014, 0.03);
  box(g, STEEL, 0.006, 0.01, 0.01, 0.028, -0.03, -0.07);
  // 상단 피카티니 레일 + 홈
  box(g, DARK_METAL, 0.028, 0.012, 0.38, 0, 0.038, -0.14);
  for (let i = 0; i < 14; i++) box(g, POLYMER, 0.03, 0.004, 0.006, 0, 0.045, 0.03 - i * 0.026);
  // 리플렉스 도트 하우징 + 렌즈 + 레일 가늠자
  box(g, DARK_METAL, 0.04, 0.038, 0.068, 0, 0.062, -0.05);
  box(g, LENS, 0.03, 0.026, 0.008, 0, 0.062, -0.082);
  box(g, DARK_METAL, 0.024, 0.02, 0.018, 0, 0.054, 0.04);
  // T자 장전 손잡이(뒤쪽 위, 쏠 때 뒤로 튄다)
  const bolt = part(g, 'bolt');
  box(bolt, DARK_METAL, 0.012, 0.01, 0.05, 0, 0.034, 0.08);
  box(bolt, DARK_METAL, 0.05, 0.01, 0.012, 0, 0.034, 0.105);
  // 올리브 택티컬 핸드가드 + 레일 슬롯 + 옆 레일
  box(g, TACTICAL_OD, 0.052, 0.056, 0.21, 0, 0.006, -0.26);
  for (let i = 0; i < 4; i++) {
    box(g, DARK_METAL, 0.056, 0.012, 0.022, 0, 0.01, -0.19 - i * 0.042);
  }
  box(g, DARK_METAL, 0.06, 0.008, 0.12, 0, -0.012, -0.28);
  // 총열 + 소염기(홈 3개) + 접이식 가늠쇠
  cylZ(g, DARK_METAL, 0.012, 0.012, 0.22, 8, 0, 0.01, -0.45);
  cylZ(g, GUNMETAL, 0.016, 0.014, 0.042, 8, 0, 0.01, -0.56);
  for (let i = 0; i < 3; i++) box(g, POLYMER, 0.034, 0.004, 0.006, 0, 0.01, -0.548 - i * 0.012);
  box(g, DARK_METAL, 0.014, 0.028, 0.018, 0, 0.044, -0.35);
  // 약간 휘어진 STANAG 탄창
  curvedMag(part(g, 'mag'), POLYMER, 0, -0.042, -0.095, 0.032, 0.055, 3, 0.046, 0.08, 0.07);
  // 버퍼 튜브 + 조절식 스톡 + 멜빵 고리
  cylZ(g, DARK_METAL, 0.017, 0.017, 0.18, 8, 0, 0.012, 0.17);
  box(g, TACTICAL_OD, 0.044, 0.096, 0.12, 0, -0.014, 0.24);
  box(g, POLYMER, 0.048, 0.1, 0.018, 0, -0.014, 0.305);
  slingLoop(g, -0.024, -0.04, 0.26);

  gripAndTrigger(g, POLYMER, 0.05, -0.045);
  supportHand(part(g, 'leftArm'), -0.012, -0.038, -0.25);
  return { muzzleZ: -0.585, muzzleY: 0.01, cycle: 'auto', travel: 0.028 };
}

let cachedMiliconCamo: THREE.MeshStandardMaterial | null = null;
function miliconCamoMat(): THREE.MeshStandardMaterial {
  if (cachedMiliconCamo) return cachedMiliconCamo;
  if (typeof document === 'undefined') {
    cachedMiliconCamo = new THREE.MeshStandardMaterial({ color: 0x30363e, roughness: 0.58, metalness: 0.35 });
    return cachedMiliconCamo;
  }
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    // 어반 카모 베이스(차콜 블랙)
    ctx.fillStyle = '#242930';
    ctx.fillRect(0, 0, 256, 256);
    // 다크 그레이 / 라이트 그레이 / 크림슨 레드 각진 어반 위장 패치
    const patches: [string, number, number, number, number][] = [
      ['#3d444e', 8, 12, 62, 34], ['#5b6470', 84, 6, 48, 28], ['#2c3138', 148, 20, 74, 42],
      ['#c92238', 54, 38, 34, 24], ['#48505a', 14, 72, 78, 38], ['#6e7782', 112, 64, 54, 32],
      ['#c92238', 184, 76, 42, 26], ['#1d2127', 74, 108, 66, 40], ['#525b66', 162, 114, 72, 36],
      ['#c92238', 22, 134, 40, 28], ['#6b7480', 96, 154, 58, 34], ['#39404a', 176, 162, 64, 42],
      ['#c92238', 132, 198, 46, 26], ['#525b66', 16, 192, 68, 38], ['#2b3038', 194, 212, 52, 34],
      ['#78828e', 78, 214, 48, 28], ['#b01c30', 202, 14, 32, 22], ['#5a636f', 0, 118, 28, 30],
    ];
    for (const [color, x, y, w, h] of patches) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.25);
      ctx.lineTo(x + w * 0.35, y);
      ctx.lineTo(x + w, y + h * 0.18);
      ctx.lineTo(x + w * 0.85, y + h);
      ctx.lineTo(x + w * 0.18, y + h * 0.88);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedMiliconCamo = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.56, metalness: 0.34 });
  return cachedMiliconCamo;
}

const MILICON_RED = new THREE.MeshStandardMaterial({ color: 0xd6243a, roughness: 0.38, metalness: 0.45 });
const MILICON_DARK = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.62, metalness: 0.42 });
const MILICON_NVG_LENS = new THREE.MeshStandardMaterial({ color: 0x2de8e0, emissive: 0x169c98, emissiveIntensity: 0.85, roughness: 0.15, metalness: 0.2 });

/** 랜서 밀리콘 스킨: 다크 어반 카모 + 크림슨 포인트 + 일체형 소음기 + 스켈레톤 전술 스톡 */
function buildLancerMilicon(g: THREE.Group): Built {
  const camo = miliconCamoMat();
  // 상·하 리시버(카모 본체 + 하단 다크 프레임 + 크림슨 악센트 스트립)
  box(g, camo, 0.058, 0.054, 0.25, 0, 0.008, -0.03);
  box(g, MILICON_DARK, 0.052, 0.032, 0.22, 0, -0.025, -0.03);
  box(g, MILICON_DARK, 0.046, 0.022, 0.072, 0, -0.044, -0.095);
  // 리시버 좌우 크림슨 포인트(셀렉터·하단 스트라이프·후면 슬링 마운트)
  box(g, MILICON_RED, 0.062, 0.007, 0.09, 0, -0.018, -0.075);
  box(g, MILICON_RED, 0.062, 0.012, 0.022, 0, 0.006, -0.06);
  box(g, MILICON_RED, 0.062, 0.014, 0.026, 0, 0.006, 0.065);
  ejectionPort(g, 0.03, 0.008, -0.03, 0.055);

  // 상단 피카티니 레일 + 홈
  box(g, MILICON_DARK, 0.028, 0.011, 0.39, 0, 0.04, -0.145);
  for (let i = 0; i < 14; i++) box(g, POLYMER, 0.03, 0.004, 0.006, 0, 0.047, 0.03 - i * 0.026);
  // 로우프로파일 NVG 전술 도트 사이트(시안 틴트 렌즈 + 크림슨 노브)
  box(g, MILICON_DARK, 0.04, 0.034, 0.062, 0, 0.062, -0.052);
  box(g, MILICON_NVG_LENS, 0.028, 0.022, 0.008, 0, 0.062, -0.082);
  box(g, MILICON_RED, 0.046, 0.01, 0.014, 0, 0.062, -0.046);

  // T자 장전 손잡이(쏠 때 뒤로 왕복)
  const bolt = part(g, 'bolt');
  box(bolt, MILICON_DARK, 0.012, 0.01, 0.05, 0, 0.035, 0.08);
  box(bolt, MILICON_RED, 0.052, 0.01, 0.012, 0, 0.035, 0.105);

  // 각진 카모 핸드가드 + 측면 M-LOK 레일 + 크림슨 사이드 클립
  box(g, camo, 0.054, 0.056, 0.22, 0, 0.006, -0.265);
  box(g, MILICON_DARK, 0.06, 0.014, 0.16, 0, 0.004, -0.265);
  box(g, MILICON_RED, 0.062, 0.01, 0.034, 0, 0.024, -0.285);
  box(g, MILICON_DARK, 0.044, 0.012, 0.18, 0, -0.024, -0.265);

  // 일체형 긴 카모 소음기 + 고정 칼라 + 배플 홈 + 크림슨 링
  cylZ(g, MILICON_DARK, 0.019, 0.021, 0.04, 10, 0, 0.01, -0.39);
  cylZ(g, camo, 0.022, 0.022, 0.21, 12, 0, 0.01, -0.51);
  cylZ(g, MILICON_RED, 0.023, 0.023, 0.012, 12, 0, 0.01, -0.43);
  cylZ(g, MILICON_DARK, 0.023, 0.023, 0.014, 12, 0, 0.01, -0.61);

  // 직선 전술 탄창(하단 크림슨 범퍼 플레이트)
  const mag = part(g, 'mag');
  box(mag, MILICON_DARK, 0.034, 0.135, 0.064, 0, -0.105, -0.095);
  box(mag, camo, 0.036, 0.05, 0.066, 0, -0.082, -0.095);
  box(mag, MILICON_RED, 0.038, 0.016, 0.07, 0, -0.175, -0.095);

  // 버퍼 튜브 + 스켈레톤 컷아웃 전술 스톡 + 크림슨 조절 레버
  cylZ(g, MILICON_DARK, 0.016, 0.016, 0.18, 8, 0, 0.012, 0.17);
  box(g, camo, 0.042, 0.038, 0.15, 0, 0.012, 0.245);
  box(g, MILICON_DARK, 0.038, 0.02, 0.12, 0, -0.048, 0.255);
  box(g, MILICON_DARK, 0.044, 0.098, 0.026, 0, -0.014, 0.312);
  box(g, MILICON_RED, 0.046, 0.014, 0.045, 0, -0.014, 0.22);
  slingLoop(g, -0.024, -0.04, 0.26);

  // 권총 손잡이 + 크림슨 방아쇠
  gripAndTrigger(g, MILICON_DARK, 0.05, -0.045);
  box(g, MILICON_RED, 0.008, 0.024, 0.008, 0, -0.052, -0.02);
  supportHand(part(g, 'leftArm'), -0.012, -0.038, -0.26);
  return { muzzleZ: -0.635, muzzleY: 0.01, cycle: 'auto', travel: 0.028 };
}

/** 버즈: 컴팩트 SMG(긴 직선 탄창 + 통합 소음기 배럴 + 와이어 스톡) */
function buildBuzz(g: THREE.Group): Built {
  box(g, TACTICAL_SLATE, 0.054, 0.068, 0.24, 0, 0.004, -0.04);
  box(g, DARK_METAL, 0.026, 0.01, 0.22, 0, 0.042, -0.05);
  ejectionPort(g, 0.028, 0.012, -0.02, 0.045);
  // 왼쪽 위 장전 손잡이(쏠 때 뒤로 튄다)
  const bolt = part(g, 'bolt');
  box(bolt, STEEL, 0.014, 0.014, 0.03, -0.032, 0.028, -0.12);
  box(bolt, DARK_METAL, 0.006, 0.006, 0.07, -0.029, 0.028, -0.09);
  // 프론트·리어 아이언 사이트
  box(g, DARK_METAL, 0.024, 0.02, 0.018, 0, 0.054, 0.04);
  box(g, DARK_METAL, 0.02, 0.024, 0.016, 0, 0.056, -0.15);
  // 두꺼운 원통 소음기/슈라우드 배럴 + 냉각 구멍
  cylZ(g, DARK_METAL, 0.02, 0.02, 0.16, 10, 0, 0.012, -0.24);
  for (let i = 0; i < 4; i++) box(g, POLYMER, 0.042, 0.006, 0.01, 0, 0.012, -0.19 - i * 0.03);
  // 앞 수직 손잡이
  box(g, POLYMER, 0.026, 0.068, 0.032, 0, -0.052, -0.14);
  // 긴 직선 탄창 + 바닥판
  const mag = part(g, 'mag');
  box(mag, DARK_METAL, 0.028, 0.18, 0.038, 0, -0.115, -0.07, 0.06);
  box(mag, POLYMER, 0.032, 0.012, 0.044, 0, -0.205, -0.075, 0.06);
  // 접이식 와이어 스톡
  cylZ(g, GUNMETAL, 0.006, 0.006, 0.17, 6, -0.016, 0.014, 0.16);
  cylZ(g, GUNMETAL, 0.006, 0.006, 0.17, 6, 0.016, 0.014, 0.16);
  box(g, POLYMER, 0.042, 0.088, 0.022, 0, -0.01, 0.245);

  gripAndTrigger(g, POLYMER, 0.04, -0.045);
  supportHand(part(g, 'leftArm'), -0.018, -0.068, -0.145);
  return { muzzleZ: -0.33, muzzleY: 0.012, cycle: 'auto', travel: 0.022 };
}

/** 롱샷: 볼트액션 저격총(중총열 + 머즐 브레이크 + 원통 고배율 스코프 + 볼트 핸들) */
function buildLongshot(g: THREE.Group): Built {
  // 섀시 + 리시버
  box(g, TACTICAL_OD, 0.056, 0.064, 0.34, 0, -0.008, -0.05);
  box(g, GUNMETAL, 0.046, 0.036, 0.22, 0, 0.026, -0.02);
  ejectionPort(g, 0.024, 0.03, -0.035, 0.05);
  // 우측 볼트 핸들(쏜 뒤 들어 올려 당겼다 민다): 볼트 축이 회전축
  const bolt = part(g, 'bolt', 0, 0.024, 0.02);
  box(bolt, STEEL, 0.036, 0.01, 0.01, 0.036, 0.024, 0.02);
  cylZ(bolt, DARK_METAL, 0.011, 0.011, 0.018, 8, 0.055, 0.02, 0.02);
  cylZ(bolt, STEEL, 0.012, 0.012, 0.05, 8, 0, 0.026, 0.035);
  // 긴 중총열 + 머즐 브레이크(옆 구멍)
  cylZ(g, DARK_METAL, 0.015, 0.018, 0.44, 10, 0, 0.018, -0.42);
  box(g, GUNMETAL, 0.034, 0.026, 0.058, 0, 0.018, -0.66);
  for (const dz of [-0.65, -0.672]) box(g, POLYMER, 0.036, 0.01, 0.008, 0, 0.018, dz);
  // 스코프 마운트 링 2개 + 경통 + 대물/접안부 + 렌즈 + 조절 다이얼
  box(g, DARK_METAL, 0.028, 0.032, 0.016, 0, 0.056, -0.1);
  box(g, DARK_METAL, 0.028, 0.032, 0.016, 0, 0.056, 0.01);
  cylZ(g, DARK_METAL, 0.018, 0.018, 0.24, 10, 0, 0.078, -0.05);
  cylZ(g, GUNMETAL, 0.027, 0.02, 0.075, 10, 0, 0.078, -0.19);
  cylZ(g, GUNMETAL, 0.023, 0.018, 0.05, 10, 0, 0.078, 0.08);
  cylZ(g, LENS, 0.023, 0.023, 0.008, 10, 0, 0.078, -0.228);
  box(g, GUNMETAL, 0.018, 0.016, 0.018, 0, 0.1, -0.05);
  box(g, GUNMETAL, 0.016, 0.018, 0.018, 0.024, 0.078, -0.05);
  // 탄창
  const mag = part(g, 'mag');
  box(mag, DARK_METAL, 0.036, 0.085, 0.062, 0, -0.068, -0.06);
  box(mag, POLYMER, 0.04, 0.012, 0.066, 0, -0.112, -0.06);
  // 개머리판 + 칙패드 + 멜빵 고리
  box(g, TACTICAL_OD, 0.048, 0.085, 0.22, 0, -0.014, 0.22);
  box(g, POLYMER, 0.044, 0.022, 0.11, 0, 0.034, 0.2);
  box(g, POLYMER, 0.05, 0.095, 0.022, 0, -0.014, 0.335);
  slingLoop(g, 0, -0.06, 0.25);

  gripAndTrigger(g, POLYMER, 0.075, -0.045);
  supportHand(part(g, 'leftArm'), -0.012, -0.052, -0.2);
  return { muzzleZ: -0.7, muzzleY: 0.018, cycle: 'bolt', travel: 0.07 };
}

/** 브리처: 펌프 샷건(원통 총열+탄창관 + 우드 펌프 포엔드 + 사이드 쉘) */
function buildBreacher(g: THREE.Group): Built {
  const wood = woodMat();
  // 리시버 + 배출구 + 장전구(아래)
  box(g, GUNMETAL, 0.058, 0.072, 0.24, 0, 0.002, -0.01);
  ejectionPort(g, 0.03, 0.01, -0.04, 0.06);
  box(g, POLYMER, 0.034, 0.004, 0.08, 0, -0.035, -0.06);
  // 측면 산탄 쉘 4발
  for (let i = 0; i < 4; i++) {
    cylZ(g, SHELL_RED, 0.008, 0.008, 0.036, 6, -0.034, 0.006, -0.05 + i * 0.024);
    cylZ(g, BRASS, 0.0085, 0.0085, 0.01, 6, -0.034, 0.006, -0.05 + i * 0.024 + 0.018);
  }
  // 상단 총열 + 하단 탄창관 + 연결 클램프 + 통풍 리브
  cylZ(g, DARK_METAL, 0.015, 0.016, 0.38, 10, 0, 0.024, -0.31);
  cylZ(g, GUNMETAL, 0.013, 0.013, 0.33, 8, 0, -0.006, -0.285);
  box(g, DARK_METAL, 0.028, 0.048, 0.02, 0, 0.009, -0.44);
  box(g, DARK_METAL, 0.008, 0.006, 0.36, 0, 0.042, -0.31);
  // 구슬 가늠쇠
  box(g, STEEL, 0.008, 0.01, 0.008, 0, 0.048, -0.49);
  // 우드 펌프 포엔드(홈 링) + 받치는 왼손이 함께 움직인다
  const pump = part(g, 'bolt');
  cylZ(pump, wood, 0.026, 0.026, 0.16, 8, 0, -0.008, -0.28);
  for (let i = 0; i < 5; i++) cylZ(pump, DARK_METAL, 0.0265, 0.0265, 0.006, 8, 0, -0.008, -0.23 - i * 0.025);
  // 우드 개머리판 + 멜빵 고리
  box(g, wood, 0.048, 0.08, 0.24, 0, -0.022, 0.21, -0.14);
  box(g, DARK_METAL, 0.05, 0.086, 0.02, 0, -0.038, 0.33, -0.14);
  slingLoop(g, 0, -0.07, 0.25);

  gripAndTrigger(g, wood, 0.08, -0.042);
  supportHand(part(pump, 'leftArm'), -0.012, -0.042, -0.28);
  return { muzzleZ: -0.51, muzzleY: 0.024, cycle: 'pump', travel: 0.07, shell: true };
}

/** 스파크 / 해머: 권총 2종(움직이는 슬라이드 + 배출구 + 사이트 + 양손 파지) */
function buildPistol(g: THREE.Group, heavy: boolean): Built {
  const slideLen = heavy ? 0.25 : 0.2;
  const slideMat = heavy ? STEEL : GUNMETAL;
  const gripMat = heavy ? woodMat() : POLYMER;
  // 슬라이드(쏠 때 뒤로 밀린다) + 뒤쪽 톱니 + 배출구 + 가늠쇠·가늠자
  const slide = part(g, 'bolt');
  box(slide, slideMat, heavy ? 0.046 : 0.038, heavy ? 0.044 : 0.036, slideLen, 0, 0.028, -0.04);
  for (let i = 0; i < 4; i++) box(slide, DARK_METAL, heavy ? 0.048 : 0.04, 0.026, 0.004, 0, 0.028, -0.04 + slideLen / 2 - 0.012 - i * 0.009);
  box(slide, DARK_METAL, 0.042, 0.016, 0.038, 0.002, 0.038, -0.03);
  ejectPoint(slide, 0.03, 0.04, -0.03);
  box(slide, DARK_METAL, 0.008, 0.012, 0.012, 0, 0.054, -0.04 - slideLen / 2 + 0.014);
  box(slide, DARK_METAL, 0.024, 0.012, 0.012, 0, 0.054, -0.04 + slideLen / 2 - 0.014);
  box(slide, STEEL, 0.004, 0.004, 0.004, 0, 0.061, -0.04 - slideLen / 2 + 0.014);
  // 하단 프레임 + 앞 레일 + 슬라이드 멈치
  box(g, DARK_METAL, heavy ? 0.042 : 0.035, 0.024, slideLen - 0.02, 0, 0.002, -0.03);
  box(g, POLYMER, heavy ? 0.036 : 0.03, 0.008, 0.05, 0, -0.012, -0.04 - slideLen / 2 + 0.04);
  box(g, STEEL, 0.004, 0.008, 0.022, heavy ? 0.024 : 0.02, 0.008, -0.02);
  // 총열 끝
  cylZ(g, DARK_METAL, 0.01, 0.01, 0.028, 8, 0, 0.026, -0.04 - slideLen / 2 - 0.008);
  // 방아쇠 울 + 방아쇠 + 손잡이
  box(g, DARK_METAL, 0.014, 0.007, 0.048, 0, -0.026, -0.012);
  box(g, DARK_METAL, 0.014, 0.022, 0.007, 0, -0.014, -0.034);
  box(g, STEEL, 0.006, 0.02, 0.007, 0, -0.012, -0.016, 0.3);
  box(g, gripMat, heavy ? 0.04 : 0.034, 0.11, 0.052, 0, -0.055, 0.032, 0.24);
  // 탄창(손잡이 속) + 바닥판
  const mag = part(g, 'mag');
  box(mag, DARK_METAL, heavy ? 0.03 : 0.026, 0.1, 0.04, 0, -0.06, 0.034, 0.24);
  box(mag, DARK_METAL, heavy ? 0.044 : 0.038, 0.014, 0.056, 0, -0.11, 0.045, 0.24);
  // 오른손 파지 + 오른팔
  gripHand(g, 0.026, -0.018);
  // 왼손 보조 파지(오른손 바깥을 감싸고 왼쪽 뒤로 뻗는 왼팔)
  pistolSupportHand(part(g, 'leftArm'), 0.026, -0.018);
  return { muzzleZ: -0.04 - slideLen / 2 - 0.025, muzzleY: 0.026, cycle: 'slide', travel: heavy ? 0.035 : 0.028 };
}

/** 스캐터: 권총 샷건(짧은 두 줄 총열 + 꺾는 걸쇠 + 굵은 손잡이). 쏘면 걸쇠가 튀고 빨간 껍데기가 나온다 */
function buildScatter(g: THREE.Group): Built {
  const wood = woodMat();
  // 두 줄 총열(위아래) + 사이 리브 + 총구 테
  cylZ(g, DARK_METAL, 0.016, 0.016, 0.2, 10, 0, 0.042, -0.12);
  cylZ(g, DARK_METAL, 0.016, 0.016, 0.2, 10, 0, 0.012, -0.12);
  box(g, GUNMETAL, 0.01, 0.012, 0.19, 0, 0.027, -0.12);
  cylZ(g, STEEL, 0.018, 0.018, 0.012, 10, 0, 0.042, -0.222);
  cylZ(g, STEEL, 0.018, 0.018, 0.012, 10, 0, 0.012, -0.222);
  // 짧은 나무 포엔드(총열 아래)
  box(g, wood, 0.034, 0.022, 0.09, 0, -0.008, -0.1);
  // 몸통(약실) + 경첩 + 위 걸쇠(쏘면 뒤로 튐)
  box(g, GUNMETAL, 0.044, 0.062, 0.06, 0, 0.022, 0.0);
  cylZ(g, STEEL, 0.008, 0.008, 0.05, 6, 0, -0.008, -0.03).rotation.set(0, 0, Math.PI / 2);
  const latch = part(g, 'bolt');
  box(latch, STEEL, 0.02, 0.01, 0.034, 0, 0.058, 0.012);
  box(latch, DARK_METAL, 0.012, 0.014, 0.01, 0, 0.064, 0.03);
  ejectPoint(latch, 0.03, 0.04, 0.0);
  // 가늠쇠 구슬
  box(g, STEEL, 0.006, 0.008, 0.006, 0, 0.062, -0.21);
  // 재장전 때 갈아 끼우는 두 발(약실 뒤)
  const mag = part(g, 'mag');
  cylZ(mag, SHELL_RED, 0.013, 0.013, 0.03, 8, 0, 0.042, 0.035);
  cylZ(mag, SHELL_RED, 0.013, 0.013, 0.03, 8, 0, 0.012, 0.035);
  cylZ(mag, BRASS, 0.0135, 0.0135, 0.008, 8, 0, 0.042, 0.052);
  cylZ(mag, BRASS, 0.0135, 0.0135, 0.008, 8, 0, 0.012, 0.052);
  // 방아쇠 울 + 방아쇠 + 굵은 나무 손잡이
  box(g, DARK_METAL, 0.014, 0.007, 0.05, 0, -0.02, 0.01);
  box(g, DARK_METAL, 0.014, 0.022, 0.007, 0, -0.008, -0.013);
  box(g, STEEL, 0.006, 0.02, 0.007, 0, -0.006, 0.006, 0.3);
  box(g, wood, 0.042, 0.11, 0.054, 0, -0.05, 0.058, 0.3);
  box(g, DARK_METAL, 0.044, 0.012, 0.056, 0, -0.104, 0.075, 0.3);
  gripHand(g, 0.05, -0.014);
  pistolSupportHand(part(g, 'leftArm'), 0.05, -0.014);
  return { muzzleZ: -0.235, muzzleY: 0.027, cycle: 'slide', travel: 0.016, shell: true };
}

/** 호넷: 연사 권총(스파크 몸통 + 앞 보정기 + 길게 나온 탄창 + 연사 선택 레버) */
function buildHornet(g: THREE.Group): Built {
  const base = buildPistol(g, false);
  // 보정기(위로 구멍) — 총구 앞에 붙는다
  const fz = base.muzzleZ - 0.012;
  box(g, DARK_METAL, 0.036, 0.034, 0.04, 0, 0.026, fz);
  for (const dz of [-0.008, 0.008]) box(g, POLYMER, 0.02, 0.006, 0.006, 0, 0.044, fz + dz);
  // 연사 선택 레버(왼쪽, 주황)
  box(g, SHELL_RED, 0.006, 0.01, 0.016, -0.022, 0.006, -0.0);
  // 길게 나온 탄창(손잡이 아래로)
  const magPivot = g.getObjectByName('mag');
  const mag = magPivot?.children[0] as THREE.Group | undefined;
  if (mag) {
    box(mag, DARK_METAL, 0.026, 0.07, 0.04, 0, -0.16, 0.058, 0.24);
    box(mag, POLYMER, 0.034, 0.014, 0.05, 0, -0.196, 0.068, 0.24);
  }
  return { ...base, muzzleZ: fz - 0.022, travel: 0.022 };
}

/** 팔콘: 소형 볼트액션 저격총(짧은 총열 + 소음 브레이크 + 작은 스코프 + 뼈대 개머리판) */
function buildFalcon(g: THREE.Group): Built {
  // 섀시 + 리시버 + 배출구
  box(g, TACTICAL_SLATE, 0.052, 0.06, 0.28, 0, -0.008, -0.04);
  box(g, GUNMETAL, 0.042, 0.034, 0.19, 0, 0.024, -0.02);
  ejectionPort(g, 0.022, 0.028, -0.03, 0.045);
  // 볼트 손잡이(우측)
  const bolt = part(g, 'bolt', 0, 0.022, 0.03);
  box(bolt, STEEL, 0.032, 0.009, 0.009, 0.032, 0.022, 0.03);
  cylZ(bolt, DARK_METAL, 0.01, 0.01, 0.016, 8, 0.05, 0.019, 0.03);
  cylZ(bolt, STEEL, 0.011, 0.011, 0.044, 8, 0, 0.024, 0.04);
  // 짧은 총열 + 굵은 브레이크
  cylZ(g, DARK_METAL, 0.013, 0.015, 0.3, 10, 0, 0.016, -0.32);
  cylZ(g, GUNMETAL, 0.019, 0.019, 0.06, 10, 0, 0.016, -0.49);
  for (const dz of [-0.48, -0.5]) box(g, POLYMER, 0.04, 0.008, 0.006, 0, 0.016, dz);
  // 작은 스코프: 링 2개 + 경통 + 대물부 + 렌즈
  box(g, DARK_METAL, 0.024, 0.028, 0.014, 0, 0.05, -0.08);
  box(g, DARK_METAL, 0.024, 0.028, 0.014, 0, 0.05, 0.0);
  cylZ(g, DARK_METAL, 0.015, 0.015, 0.18, 10, 0, 0.07, -0.04);
  cylZ(g, GUNMETAL, 0.021, 0.016, 0.05, 10, 0, 0.07, -0.15);
  cylZ(g, GUNMETAL, 0.019, 0.015, 0.04, 10, 0, 0.07, 0.065);
  cylZ(g, LENS, 0.019, 0.019, 0.006, 10, 0, 0.07, -0.176);
  box(g, GUNMETAL, 0.014, 0.014, 0.014, 0, 0.088, -0.04);
  // 탄창
  const mag = part(g, 'mag');
  box(mag, DARK_METAL, 0.032, 0.07, 0.054, 0, -0.06, -0.05);
  box(mag, POLYMER, 0.036, 0.01, 0.058, 0, -0.096, -0.05);
  // 뼈대 개머리판(위·아래 막대 + 받침) + 칙패드
  box(g, TACTICAL_SLATE, 0.04, 0.018, 0.2, 0, 0.018, 0.2);
  box(g, TACTICAL_SLATE, 0.04, 0.016, 0.2, 0, -0.052, 0.2, 0.05);
  box(g, POLYMER, 0.044, 0.09, 0.022, 0, -0.016, 0.31);
  box(g, POLYMER, 0.04, 0.016, 0.08, 0, 0.032, 0.2);
  slingLoop(g, 0, -0.06, 0.12);

  gripAndTrigger(g, POLYMER, 0.07, -0.045);
  supportHand(part(g, 'leftArm'), -0.012, -0.05, -0.17);
  return { muzzleZ: -0.525, muzzleY: 0.016, cycle: 'bolt', travel: 0.06 };
}

/** 블리츠: 기관단총(굵은 일체형 소음기 + 레드닷 + 곧은 탄창 + 신축 개머리판) */
function buildBlitz(g: THREE.Group): Built {
  // 위·아래 리시버 + 레일
  box(g, POLYMER, 0.052, 0.062, 0.25, 0, 0.0, -0.04);
  box(g, DARK_METAL, 0.05, 0.03, 0.22, 0, 0.044, -0.05);
  for (let i = 0; i < 7; i++) box(g, GUNMETAL, 0.052, 0.006, 0.008, 0, 0.062, -0.14 + i * 0.026);
  ejectionPort(g, 0.027, 0.02, -0.02, 0.04);
  // 장전 손잡이(뒤 위, 쏠 때 튄다)
  const bolt = part(g, 'bolt');
  box(bolt, STEEL, 0.03, 0.01, 0.014, 0, 0.05, 0.08);
  box(bolt, DARK_METAL, 0.04, 0.008, 0.01, 0, 0.05, 0.088);
  // 레드닷(사각 창 + 렌즈)
  box(g, DARK_METAL, 0.034, 0.008, 0.05, 0, 0.068, -0.03);
  box(g, DARK_METAL, 0.006, 0.032, 0.04, -0.016, 0.088, -0.03);
  box(g, DARK_METAL, 0.006, 0.032, 0.04, 0.016, 0.088, -0.03);
  box(g, DARK_METAL, 0.038, 0.006, 0.04, 0, 0.105, -0.03);
  box(g, LENS, 0.026, 0.026, 0.004, 0, 0.088, -0.048);
  // 굵은 소음기 + 앞 손잡이 멈치
  cylZ(g, DARK_METAL, 0.024, 0.024, 0.2, 12, 0, 0.012, -0.27);
  cylZ(g, GUNMETAL, 0.025, 0.025, 0.01, 12, 0, 0.012, -0.18);
  cylZ(g, GUNMETAL, 0.025, 0.025, 0.01, 12, 0, 0.012, -0.36);
  box(g, POLYMER, 0.024, 0.03, 0.03, 0, -0.042, -0.15);
  // 곧은 탄창
  const mag = part(g, 'mag');
  box(mag, DARK_METAL, 0.026, 0.15, 0.036, 0, -0.1, -0.06, 0.04);
  box(mag, POLYMER, 0.03, 0.012, 0.042, 0, -0.178, -0.064, 0.04);
  // 신축 개머리판(막대 2 + 끝 받침)
  cylZ(g, GUNMETAL, 0.007, 0.007, 0.16, 6, -0.014, 0.022, 0.16);
  cylZ(g, GUNMETAL, 0.007, 0.007, 0.16, 6, 0.014, 0.022, 0.16);
  box(g, POLYMER, 0.044, 0.084, 0.026, 0, -0.002, 0.245);

  gripAndTrigger(g, POLYMER, 0.04, -0.045);
  supportHand(part(g, 'leftArm'), -0.016, -0.066, -0.15);
  return { muzzleZ: -0.375, muzzleY: 0.012, cycle: 'auto', travel: 0.02 };
}

/** 칼: 택티컬 컴뱃 나이프(테이퍼드 블레이드 + 크로스가드 + 랩핑 핸들 + 오른손/팔). 꺼낼 때 손잡이 축으로 돈다 */
function buildKnife(g: THREE.Group): Built {
  const blade = part(g, 'blade', 0, 0.012, 0.032);
  // 칼날 본체 + 끝 테이퍼 + 톱날 등
  box(blade, STEEL, 0.008, 0.032, 0.17, 0, 0.02, -0.115);
  box(blade, STEEL, 0.006, 0.022, 0.055, 0, 0.016, -0.215, 0.16);
  for (let i = 0; i < 5; i++) box(blade, GUNMETAL, 0.009, 0.008, 0.008, 0, 0.038, -0.05 - i * 0.014, 0.6);
  // 어두운 등날(풀러)
  box(blade, GUNMETAL, 0.01, 0.01, 0.14, 0, 0.031, -0.105);
  // 크로스가드
  box(blade, DARK_METAL, 0.026, 0.058, 0.014, 0, 0.016, -0.025);
  // 손잡이 + 랩핑 링 + 폼멜
  box(blade, POLYMER, 0.024, 0.034, 0.105, 0, 0.012, 0.032);
  for (let i = 0; i < 4; i++) {
    box(blade, DARK_METAL, 0.027, 0.037, 0.008, 0, 0.012, -0.002 + i * 0.022);
  }
  box(blade, GUNMETAL, 0.026, 0.036, 0.016, 0, 0.012, 0.09);
  knifeHand(g);
  return { muzzleZ: -0.24, muzzleY: 0.02, cycle: 'none', travel: 0 };
}

/** 쏠 때 움직이는 방식(§H1-6): 연사 노리쇠 / 권총 슬라이드 / 볼트 손잡이 / 펌프 */
export type CycleKind = 'auto' | 'slide' | 'bolt' | 'pump' | 'none';

export interface GunRig {
  cycle: CycleKind;
  /** 노리쇠·슬라이드·펌프가 뒤로 가는 거리(모델 좌표) */
  travel: number;
  /** 탄피가 산탄 껍데기(빨강)인가 */
  shell: boolean;
}

export interface Built {
  muzzleZ: number;
  muzzleY: number;
  cycle: CycleKind;
  travel: number;
  shell?: boolean;
}

export function buildViewModel(id: WeaponId, cls: WeaponClass, skin: SkinId = 'default'): THREE.Group {
  const g = new THREE.Group();
  let res: Built;

  if (id === 'viper') {
    res = skin === 'neon_punk' ? buildViperNeonPunk(g) : skin === 'prime' ? buildViperPrime(g) : buildViper(g);
  } else if (id === 'lancer') res = skin === 'milicon' ? buildLancerMilicon(g) : buildLancer(g);
  else if (id === 'buzz') res = buildBuzz(g);
  else if (id === 'longshot') res = buildLongshot(g);
  else if (id === 'breacher') res = buildBreacher(g);
  else if (id === 'hammer') res = buildPistol(g, true);
  else if (id === 'spark') res = buildPistol(g, false);
  else if (id === 'scatter') res = buildScatter(g);
  else if (id === 'hornet') res = buildHornet(g);
  else if (id === 'falcon') res = buildFalcon(g);
  else if (id === 'blitz') res = buildBlitz(g);
  else if (id === 'opus') res = buildOpus(g);
  else if (id === 'blades') res = buildBlades(g);
  else if (id === 'rocket') res = buildRocket(g);
  else if (cls === 'knife' && skin === 'void_karambit') {
    // 카람빗: 꺼낼 때 고리 축 회전·손가락·연기는 viewmodel.ts가 userData.karambit으로 움직인다
    g.userData.karambit = buildKarambitVoid(g);
    res = { muzzleZ: -0.1, muzzleY: -0.02, cycle: 'none', travel: 0 };
  } else if (cls === 'knife') res = buildKnife(g);
  else res = buildLancer(g);

  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(0, res.muzzleY, res.muzzleZ);
  g.add(muzzle);
  const rig: GunRig = { cycle: res.cycle, travel: res.travel, shell: res.shell ?? false };
  g.userData.rig = rig;
  return g;
}

/** 탄피(1인칭, 화면 전용) */
export function buildCasing(shell: boolean): THREE.Mesh {
  return new THREE.Mesh(
    shell ? new THREE.CylinderGeometry(0.009, 0.009, 0.034, 6) : new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 6),
    shell ? SHELL_RED : BRASS,
  );
}

/**
 * 1인칭 폭탄 설치 모델(bomb-view.ts와 같은 다크 본체 + 초록 LCD + 빨간 LED + 키패드).
 * 'bombRightHand'(타이핑 모션)와 'bombLed'(깜빡임) 자식을 포함한다.
 */
export function buildBombViewModel(): THREE.Group {
  const g = new THREE.Group();
  const lcdMat = new THREE.MeshStandardMaterial({ color: 0x3fbf6a, emissive: 0x1a6e38, roughness: 0.35, metalness: 0.1 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xaa1010, roughness: 0.3, metalness: 0.1 });
  const wireRed = new THREE.MeshStandardMaterial({ color: 0xd93838, roughness: 0.65 });
  const wireYellow = new THREE.MeshStandardMaterial({ color: 0xe3b63a, roughness: 0.65 });
  const keyMat = new THREE.MeshStandardMaterial({ color: 0x8d96a3, roughness: 0.55, metalness: 0.25 });

  // 폭탄 본체(화면을 향해 살짝 비스듬히 기울임)
  const bomb = new THREE.Group();
  bomb.name = 'bombBody';
  bomb.rotation.set(0.52, -0.08, 0.04);

  // 메인 케이스 + 측면 보강 스트랩
  box(bomb, DARK_METAL, 0.32, 0.12, 0.2, 0, 0, 0);
  box(bomb, GUNMETAL, 0.335, 0.024, 0.21, 0, 0.052, 0);
  box(bomb, GUNMETAL, 0.035, 0.128, 0.21, -0.135, 0, 0);
  box(bomb, GUNMETAL, 0.035, 0.128, 0.21, 0.135, 0, 0);

  // 초록 LCD 화면(상단 좌측)
  box(bomb, lcdMat, 0.145, 0.012, 0.072, -0.04, 0.064, -0.042);

  // 3×3 키패드 버튼(하단 좌~중앙)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      box(bomb, keyMat, 0.028, 0.014, 0.022, -0.078 + c * 0.038, 0.065, 0.018 + r * 0.028);
    }
  }

  // 빨간 상태 LED(우측 상단)
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), ledMat);
  led.name = 'bombLed';
  led.position.set(0.095, 0.07, -0.045);
  bomb.add(led);

  // 전선 & 소형 안테나
  box(bomb, wireRed, 0.012, 0.012, 0.09, 0.065, 0.066, 0.02, 0, 0.2);
  box(bomb, wireYellow, 0.012, 0.012, 0.085, 0.088, 0.066, 0.025, 0, -0.15);
  cylZ(bomb, GUNMETAL, 0.008, 0.01, 0.08, 6, 0.11, 0.06, -0.12);

  g.add(bomb);

  // 왼손: 폭탄 왼쪽·아래를 단단히 받쳐 듦
  bombLeftHand(g);

  // 오른손: 키패드 위를 누르는 타이핑용 독립 그룹 + 오른팔 소매
  const rightHand = new THREE.Group();
  rightHand.name = 'bombRightHand';
  bombRightHand(rightHand);
  g.add(rightHand);

  return g;
}

/** 투척물 모델(손에 든 것과 날아가는 것 공용) */
/** 종류마다 한 번만 만들어 같이 쓴다(던질 때마다 GPU에 새로 올리지 않게) */
const THROWABLE_PARTS = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material }>();

/** 화염병(DR. WOO): 유리병, 상표, 입구를 막은 천과 불. 원점은 몸통 가운데, 높이 약 0.27m */
function molotovParts(): { geo: THREE.BufferGeometry; mat: THREE.Material } {
  const part = (g: THREE.BufferGeometry, y: number, color: number): THREE.BufferGeometry => {
    const geo = g.toNonIndexed().translate(0, y, 0);
    const c = new THREE.Color(color);
    const n = geo.getAttribute('position').count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => c.toArray()).flat()), 3));
    return geo;
  };
  const cyl = (top: number, bottom: number, h: number): THREE.BufferGeometry => new THREE.CylinderGeometry(top, bottom, h, 10);
  return {
    geo: mergeGeometries([
      part(cyl(0.036, 0.034, 0.12), 0, 0x3f6b2c), part(cyl(0.0372, 0.0368, 0.05), 0.004, 0xd9b56a), part(cyl(0.015, 0.036, 0.04), 0.08, 0x4b7c35),
      part(cyl(0.014, 0.015, 0.04), 0.12, 0x4b7c35), part(cyl(0.012, 0.018, 0.035), 0.155, 0xe8dfcc),
      part(new THREE.OctahedronGeometry(0.022, 0).scale(1, 1.9, 1), 0.2, 0xff8a1e), part(new THREE.OctahedronGeometry(0.013, 0).scale(1, 1.8, 1), 0.188, 0xffe27a),
    ])!,
    mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05, flatShading: true }),
  };
}

export function buildThrowableMesh(kind: ProjectileId, radius: number): THREE.Mesh {
  const key = `${kind}:${radius}`;
  let parts = THROWABLE_PARTS.get(key);
  if (!parts) {
    const color = kind === 'grenade' ? 0x4d5c3a : kind === 'smoke' ? 0x8c8c8c : 0xd8d2b0;
    parts = kind === 'molotov' ? molotovParts() : kind === 'rocket' ? {
      geo: shellGeometry(),
      mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05, flatShading: true }),
    } : {
      geo: new THREE.IcosahedronGeometry(radius, 1),
      mat: new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.25, flatShading: true }),
    };
    THROWABLE_PARTS.set(key, parts);
  }
  return new THREE.Mesh(parts.geo, parts.mat);
}
