/**
 * 1인칭 무기 모델(스타일라이즈드 로우폴리, H2/H5). 카메라 좌표: x 오른쪽, y 위, -z 앞.
 * 반환 그룹에는 총구 위치를 나타내는 'muzzle' 자식이 있다.
 */
import * as THREE from 'three';
import type { SkinId } from '../../data/skins';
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
const GLOVE = new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.05, roughness: 0.86 });
const KNUCKLE = new THREE.MeshStandardMaterial({ color: 0x3e444f, metalness: 0.18, roughness: 0.6 });
const SKIN = new THREE.MeshStandardMaterial({ color: 0xd8a380, metalness: 0.0, roughness: 0.82 });
const SLEEVE = new THREE.MeshStandardMaterial({ color: 0x263c59, metalness: 0.04, roughness: 0.88 });
const CUFF = new THREE.MeshStandardMaterial({ color: 0x1c222b, metalness: 0.08, roughness: 0.78 });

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

function box(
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
function cylZ(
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

/** 두 점(a → b) 사이를 잇는 로우폴리 전완(팔뚝) 세그먼트 */
function limbSegment(
  g: THREE.Group, mat: THREE.Material,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  w: number, h: number,
): THREE.Mesh {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), mat);
  m.position.copy(mid);
  m.lookAt(b);
  g.add(m);
  return m;
}

/** 오른손(방아쇠 손) + 오른팔 전술 소매 */
function rightHandAndArm(g: THREE.Group, z: number, y: number): void {
  // 손바닥·손등 장갑 + 너클 패드
  box(g, GLOVE, 0.056, 0.064, 0.072, 0.008, y - 0.036, z + 0.018, 0.25);
  box(g, KNUCKLE, 0.022, 0.046, 0.048, 0.032, y - 0.03, z + 0.008, 0.25);
  // 감아 쥔 손가락(반장갑 끝 살색)
  box(g, SKIN, 0.048, 0.042, 0.024, -0.006, y - 0.045, z - 0.012, 0.25);
  // 방아쇠 위 검지
  box(g, SKIN, 0.014, 0.016, 0.042, 0.022, y - 0.01, z - 0.026, 0.08);
  // 엄지(손잡이 안쪽 감싸기)
  box(g, GLOVE, 0.018, 0.02, 0.042, -0.024, y - 0.014, z + 0.01, 0.1);
  // 손목 + 밴드 + 오른팔 전완(오른쪽 아래 뒤로 이어짐)
  limbSegment(g, SKIN, 0.02, y - 0.055, z + 0.045, 0.055, y - 0.095, z + 0.11, 0.058, 0.052);
  limbSegment(g, CUFF, 0.052, y - 0.092, z + 0.105, 0.075, y - 0.115, z + 0.155, 0.072, 0.066);
  limbSegment(g, SLEEVE, 0.072, y - 0.112, z + 0.15, 0.24, y - 0.27, z + 0.52, 0.092, 0.086);
}

/** 왼손(핸드가드/포엔드 받침 손) + 왼팔 전술 소매 */
function leftSupportArm(g: THREE.Group, x: number, y: number, z: number): void {
  // 핸드가드 아래를 받치는 손바닥 + 너클
  box(g, GLOVE, 0.064, 0.042, 0.078, x, y, z, 0.08, 0.18, -0.15);
  box(g, KNUCKLE, 0.054, 0.018, 0.05, x - 0.01, y - 0.018, z - 0.005, 0.08, 0.18, -0.15);
  // 손가락(오른쪽 위로 감아 쥠) + 엄지(왼쪽 위)
  box(g, SKIN, 0.02, 0.042, 0.054, x + 0.032, y + 0.022, z - 0.004, 0.05);
  box(g, SKIN, 0.02, 0.036, 0.036, x - 0.03, y + 0.022, z + 0.012, 0.12);
  // 손목 + 밴드 + 왼팔 전완(왼쪽 아래 뒤로 자연스럽게 뻗음)
  limbSegment(g, SKIN, x - 0.02, y - 0.015, z + 0.035, x - 0.07, y - 0.055, z + 0.11, 0.058, 0.052);
  limbSegment(g, CUFF, x - 0.068, y - 0.052, z + 0.105, x - 0.105, y - 0.08, z + 0.16, 0.072, 0.066);
  limbSegment(g, SLEEVE, x - 0.102, y - 0.078, z + 0.155, x - 0.36, y - 0.24, z + 0.56, 0.094, 0.086);
}

/** 방아쇠 울 + 방아쇠 + 권총 손잡이 + 오른손/팔 */
function gripAndTrigger(g: THREE.Group, gripMat: THREE.Material, z: number, y = -0.055): void {
  // 방아쇠 울
  box(g, DARK_METAL, 0.016, 0.008, 0.058, 0, y - 0.01, z - 0.045);
  box(g, DARK_METAL, 0.016, 0.028, 0.008, 0, y + 0.003, z - 0.072);
  // 방아쇠
  box(g, STEEL, 0.007, 0.024, 0.008, 0, y + 0.004, z - 0.046, 0.35);
  // 손잡이
  box(g, gripMat, 0.036, 0.105, 0.046, 0, y - 0.04, z + 0.012, 0.28);
  rightHandAndArm(g, z, y);
}

/** 바이퍼: 우드 핸드가드·개머리판 + 곡선 탄창 + 가스튜브 + 삼각 가늠쇠(레퍼런스 2 스타일) */
function buildViper(g: THREE.Group): { muzzleZ: number; muzzleY: number } {
  const wood = woodMat();
  // 리시버 본체 + 베벨 느낌의 상단 덮개
  box(g, DARK_METAL, 0.056, 0.062, 0.25, 0, -0.008, -0.02);
  box(g, GUNMETAL, 0.052, 0.03, 0.24, 0, 0.028, -0.015);
  box(g, GUNMETAL, 0.04, 0.014, 0.22, 0, 0.045, -0.012);
  // 리시버 우측 장전 손잡이 & 셀렉터
  box(g, STEEL, 0.024, 0.012, 0.018, 0.038, 0.016, -0.05);
  box(g, DARK_METAL, 0.008, 0.012, 0.07, 0.03, 0.002, 0.01, 0.08);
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

  // 원통형 총열 + 상단 가스튜브 + 하단 꼬질대
  cylZ(g, DARK_METAL, 0.012, 0.013, 0.24, 8, 0, 0.004, -0.45);
  cylZ(g, GUNMETAL, 0.01, 0.01, 0.12, 8, 0, 0.03, -0.39);
  cylZ(g, DARK_METAL, 0.004, 0.004, 0.2, 6, 0, -0.014, -0.44);
  // 가스블록
  box(g, GUNMETAL, 0.024, 0.042, 0.028, 0, 0.018, -0.44, -0.22);
  // 앞 삼각 가늠쇠 포스트
  box(g, DARK_METAL, 0.018, 0.056, 0.024, 0, 0.032, -0.545, -0.18);
  box(g, DARK_METAL, 0.006, 0.028, 0.014, -0.008, 0.056, -0.548);
  box(g, DARK_METAL, 0.006, 0.028, 0.014, 0.008, 0.056, -0.548);
  box(g, STEEL, 0.004, 0.018, 0.004, 0, 0.054, -0.548);

  // 다단 곡선 바나나 탄창
  curvedMag(g, DARK_METAL, 0, -0.04, -0.095, 0.034, 0.058, 4, 0.042, 0.14, 0.14);

  // 우드 개머리판(경사) + 고무 패드
  box(g, wood, 0.046, 0.068, 0.2, 0, -0.016, 0.2, -0.12);
  box(g, DARK_METAL, 0.048, 0.074, 0.018, 0, -0.028, 0.305, -0.12);

  gripAndTrigger(g, wood, 0.05, -0.04);
  leftSupportArm(g, -0.012, -0.044, -0.24);
  return { muzzleZ: -0.58, muzzleY: 0.008 };
}

/**
 * 바이퍼 네온 펑크 스킨: 마젠타→시안 홀로 리시버 + 골드 육각 핸드가드 + 화이트 각진 트림 +
 * 시안 네온 발광 라인 + 톱니 버트패드 오픈 프레임 스톡 + 곡선 마젠타 탄창.
 */
function buildViperNeonPunk(g: THREE.Group): { muzzleZ: number; muzzleY: number } {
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
  // 우측 장전 손잡이 & 골드 셀렉터
  box(g, NP_GOLD, 0.026, 0.012, 0.02, 0.04, 0.018, -0.05);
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
  curvedMag(g, mag, 0, -0.04, -0.095, 0.035, 0.06, 4, 0.042, 0.14, 0.14);
  box(g, NP_GOLD, 0.038, 0.014, 0.062, 0, -0.195, -0.158, 0.42);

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
  leftSupportArm(g, -0.012, -0.044, -0.24);
  return { muzzleZ: -0.61, muzzleY: 0.008 };
}

/** 랜서: 전술 카빈(피카티니 레일 + 도트 하우징 + 소염기 + 조절식 스톡) */
function buildLancer(g: THREE.Group): { muzzleZ: number; muzzleY: number } {
  // 상/하 리시버
  box(g, GUNMETAL, 0.056, 0.054, 0.24, 0, 0.006, -0.03);
  box(g, DARK_METAL, 0.052, 0.032, 0.22, 0, -0.026, -0.03);
  // 상단 피카티니 레일
  box(g, DARK_METAL, 0.028, 0.012, 0.38, 0, 0.038, -0.14);
  // 리플렉스 도트 하우징 + 렌즈
  box(g, DARK_METAL, 0.04, 0.038, 0.068, 0, 0.062, -0.05);
  box(g, LENS, 0.03, 0.026, 0.008, 0, 0.062, -0.082);
  // 올리브 택티컬 핸드가드 + 레일 슬롯
  box(g, TACTICAL_OD, 0.052, 0.056, 0.21, 0, 0.006, -0.26);
  for (let i = 0; i < 4; i++) {
    box(g, DARK_METAL, 0.056, 0.012, 0.022, 0, 0.01, -0.19 - i * 0.042);
  }
  // 총열 + 소염기 + 접이식 가늠쇠
  cylZ(g, DARK_METAL, 0.012, 0.012, 0.22, 8, 0, 0.01, -0.45);
  cylZ(g, GUNMETAL, 0.016, 0.014, 0.042, 8, 0, 0.01, -0.56);
  box(g, DARK_METAL, 0.014, 0.028, 0.018, 0, 0.044, -0.35);
  // 약간 휘어진 STANAG 탄창
  curvedMag(g, POLYMER, 0, -0.042, -0.095, 0.032, 0.055, 3, 0.046, 0.08, 0.07);
  // 버퍼 튜브 + 조절식 스톡
  cylZ(g, DARK_METAL, 0.017, 0.017, 0.18, 8, 0, 0.012, 0.17);
  box(g, TACTICAL_OD, 0.044, 0.096, 0.12, 0, -0.014, 0.24);
  box(g, POLYMER, 0.048, 0.1, 0.018, 0, -0.014, 0.305);

  gripAndTrigger(g, POLYMER, 0.05, -0.045);
  leftSupportArm(g, -0.012, -0.038, -0.25);
  return { muzzleZ: -0.585, muzzleY: 0.01 };
}

/** 버즈: 컴팩트 SMG(긴 직선 탄창 + 통합 소음기 배럴 + 와이어 스톡) */
function buildBuzz(g: THREE.Group): { muzzleZ: number; muzzleY: number } {
  box(g, TACTICAL_SLATE, 0.054, 0.068, 0.24, 0, 0.004, -0.04);
  box(g, DARK_METAL, 0.026, 0.01, 0.22, 0, 0.042, -0.05);
  // 프론트·리어 아이언 사이트
  box(g, DARK_METAL, 0.024, 0.02, 0.018, 0, 0.054, 0.04);
  box(g, DARK_METAL, 0.02, 0.024, 0.016, 0, 0.056, -0.15);
  // 두꺼운 원통 소음기/슈라우드 배럴
  cylZ(g, DARK_METAL, 0.02, 0.02, 0.16, 10, 0, 0.012, -0.24);
  // 앞 수직 손잡이
  box(g, POLYMER, 0.026, 0.068, 0.032, 0, -0.052, -0.14);
  // 긴 직선 탄창
  box(g, DARK_METAL, 0.028, 0.18, 0.038, 0, -0.115, -0.07, 0.06);
  // 접이식 와이어 스톡
  cylZ(g, GUNMETAL, 0.006, 0.006, 0.17, 6, -0.016, 0.014, 0.16);
  cylZ(g, GUNMETAL, 0.006, 0.006, 0.17, 6, 0.016, 0.014, 0.16);
  box(g, POLYMER, 0.042, 0.088, 0.022, 0, -0.01, 0.245);

  gripAndTrigger(g, POLYMER, 0.04, -0.045);
  leftSupportArm(g, -0.018, -0.068, -0.145);
  return { muzzleZ: -0.33, muzzleY: 0.012 };
}

/** 롱샷: 볼트액션 저격총(중총열 + 머즐 브레이크 + 원통 고배율 스코프 + 볼트 핸들) */
function buildLongshot(g: THREE.Group): { muzzleZ: number; muzzleY: number } {
  // 섀시 + 리시버
  box(g, TACTICAL_OD, 0.056, 0.064, 0.34, 0, -0.008, -0.05);
  box(g, GUNMETAL, 0.046, 0.036, 0.22, 0, 0.026, -0.02);
  // 우측 볼트 핸들
  box(g, STEEL, 0.036, 0.01, 0.01, 0.036, 0.024, 0.02);
  cylZ(g, DARK_METAL, 0.011, 0.011, 0.018, 8, 0.055, 0.02, 0.02);
  // 긴 중총열 + 머즐 브레이크
  cylZ(g, DARK_METAL, 0.015, 0.018, 0.44, 10, 0, 0.018, -0.42);
  box(g, GUNMETAL, 0.034, 0.026, 0.058, 0, 0.018, -0.66);
  // 스코프 마운트 링 2개 + 경통 + 대물/접안부 + 렌즈
  box(g, DARK_METAL, 0.028, 0.032, 0.016, 0, 0.056, -0.1);
  box(g, DARK_METAL, 0.028, 0.032, 0.016, 0, 0.056, 0.01);
  cylZ(g, DARK_METAL, 0.018, 0.018, 0.24, 10, 0, 0.078, -0.05);
  cylZ(g, GUNMETAL, 0.027, 0.02, 0.075, 10, 0, 0.078, -0.19);
  cylZ(g, GUNMETAL, 0.023, 0.018, 0.05, 10, 0, 0.078, 0.08);
  cylZ(g, LENS, 0.023, 0.023, 0.008, 10, 0, 0.078, -0.228);
  // 탄창
  box(g, DARK_METAL, 0.036, 0.085, 0.062, 0, -0.068, -0.06);
  // 개머리판 + 칙패드
  box(g, TACTICAL_OD, 0.048, 0.085, 0.22, 0, -0.014, 0.22);
  box(g, POLYMER, 0.044, 0.022, 0.11, 0, 0.034, 0.2);
  box(g, POLYMER, 0.05, 0.095, 0.022, 0, -0.014, 0.335);

  gripAndTrigger(g, POLYMER, 0.075, -0.045);
  leftSupportArm(g, -0.012, -0.052, -0.2);
  return { muzzleZ: -0.7, muzzleY: 0.018 };
}

/** 브리처: 펌프 샷건(2연 원통 총열+탄창관 + 우드 펌프 포엔드 + 사이드 쉘) */
function buildBreacher(g: THREE.Group): { muzzleZ: number; muzzleY: number } {
  const wood = woodMat();
  // 리시버
  box(g, GUNMETAL, 0.058, 0.072, 0.24, 0, 0.002, -0.01);
  // 측면 산탄 쉘 4발
  for (let i = 0; i < 4; i++) {
    cylZ(g, SHELL_RED, 0.008, 0.008, 0.036, 6, -0.034, 0.006, -0.05 + i * 0.024);
    cylZ(g, BRASS, 0.0085, 0.0085, 0.01, 6, -0.034, 0.006, -0.05 + i * 0.024 + 0.018);
  }
  // 상단 총열 + 하단 탄창관 + 연결 클램프
  cylZ(g, DARK_METAL, 0.015, 0.016, 0.38, 10, 0, 0.024, -0.31);
  cylZ(g, GUNMETAL, 0.013, 0.013, 0.33, 8, 0, -0.006, -0.285);
  box(g, DARK_METAL, 0.028, 0.048, 0.02, 0, 0.009, -0.44);
  // 구슬 가늠쇠
  box(g, STEEL, 0.008, 0.01, 0.008, 0, 0.042, -0.49);
  // 우드 펌프 포엔드
  cylZ(g, wood, 0.026, 0.026, 0.16, 8, 0, -0.008, -0.28);
  // 우드 개머리판
  box(g, wood, 0.048, 0.08, 0.24, 0, -0.022, 0.21, -0.14);
  box(g, DARK_METAL, 0.05, 0.086, 0.02, 0, -0.038, 0.33, -0.14);

  gripAndTrigger(g, wood, 0.08, -0.042);
  leftSupportArm(g, -0.012, -0.042, -0.28);
  return { muzzleZ: -0.51, muzzleY: 0.024 };
}

/** 스파크 / 해머: 권총 2종(슬라이드 + 배출구 + 사이트 + 양손 파지) */
function buildPistol(g: THREE.Group, heavy: boolean): { muzzleZ: number; muzzleY: number } {
  const slideLen = heavy ? 0.25 : 0.2;
  const slideMat = heavy ? STEEL : GUNMETAL;
  const gripMat = heavy ? woodMat() : POLYMER;
  // 슬라이드
  box(g, slideMat, heavy ? 0.046 : 0.038, heavy ? 0.044 : 0.036, slideLen, 0, 0.028, -0.04);
  // 탄피 배출구
  box(g, DARK_METAL, 0.042, 0.016, 0.038, 0.002, 0.038, -0.03);
  // 하단 프레임
  box(g, DARK_METAL, heavy ? 0.042 : 0.035, 0.024, slideLen - 0.02, 0, 0.002, -0.03);
  // 가늠쇠 / 가늠자
  box(g, DARK_METAL, 0.008, 0.012, 0.012, 0, 0.054, -0.04 - slideLen / 2 + 0.014);
  box(g, DARK_METAL, 0.024, 0.012, 0.012, 0, 0.054, -0.04 + slideLen / 2 - 0.014);
  // 총열 끝
  cylZ(g, DARK_METAL, 0.01, 0.01, 0.028, 8, 0, 0.026, -0.04 - slideLen / 2 - 0.008);
  // 방아쇠 울 + 손잡이 + 탄창 바닥
  box(g, DARK_METAL, 0.014, 0.007, 0.048, 0, -0.026, -0.012);
  box(g, DARK_METAL, 0.014, 0.022, 0.007, 0, -0.014, -0.034);
  box(g, gripMat, heavy ? 0.04 : 0.034, 0.11, 0.052, 0, -0.055, 0.032, 0.24);
  box(g, DARK_METAL, heavy ? 0.044 : 0.038, 0.014, 0.056, 0, -0.11, 0.045, 0.24);
  // 오른손 파지 + 오른팔
  rightHandAndArm(g, 0.026, -0.018);
  // 왼손 보조 파지(오른손 바깥을 감싸고 왼쪽 뒤로 뻗는 왼팔)
  box(g, GLOVE, 0.042, 0.062, 0.068, -0.032, -0.058, 0.034, 0.22);
  box(g, SKIN, 0.034, 0.038, 0.026, -0.008, -0.072, 0.002, 0.22);
  limbSegment(g, SKIN, -0.038, -0.075, 0.065, -0.088, -0.11, 0.13, 0.056, 0.05);
  limbSegment(g, CUFF, -0.084, -0.108, 0.125, -0.115, -0.13, 0.175, 0.07, 0.064);
  limbSegment(g, SLEEVE, -0.112, -0.128, 0.17, -0.34, -0.28, 0.54, 0.09, 0.084);
  return { muzzleZ: -0.04 - slideLen / 2 - 0.025, muzzleY: 0.026 };
}

/** 칼: 택티컬 컴뱃 나이프(테이퍼드 블레이드 + 크로스가드 + 랩핑 핸들 + 오른손/팔) */
function buildKnife(g: THREE.Group): { muzzleZ: number; muzzleY: number } {
  // 칼날 본체 + 끝 테이퍼
  box(g, STEEL, 0.008, 0.032, 0.17, 0, 0.02, -0.115);
  box(g, STEEL, 0.006, 0.022, 0.055, 0, 0.016, -0.215, 0.16);
  // 어두운 등날(풀러)
  box(g, GUNMETAL, 0.01, 0.01, 0.14, 0, 0.031, -0.105);
  // 크로스가드
  box(g, DARK_METAL, 0.026, 0.058, 0.014, 0, 0.016, -0.025);
  // 손잡이 + 랩핑 링 + 폼멜
  box(g, POLYMER, 0.024, 0.034, 0.105, 0, 0.012, 0.032);
  for (let i = 0; i < 4; i++) {
    box(g, DARK_METAL, 0.027, 0.037, 0.008, 0, 0.012, -0.002 + i * 0.022);
  }
  box(g, GUNMETAL, 0.026, 0.036, 0.016, 0, 0.012, 0.09);
  // 오른손 + 손가락 + 오른팔 소매
  box(g, GLOVE, 0.056, 0.058, 0.078, 0.008, 0.004, 0.036);
  box(g, KNUCKLE, 0.022, 0.042, 0.05, 0.032, 0.01, 0.03);
  box(g, SKIN, 0.046, 0.032, 0.06, -0.01, -0.008, 0.028);
  limbSegment(g, SKIN, 0.02, -0.01, 0.072, 0.065, -0.055, 0.145, 0.058, 0.052);
  limbSegment(g, CUFF, 0.062, -0.052, 0.14, 0.09, -0.08, 0.195, 0.072, 0.066);
  limbSegment(g, SLEEVE, 0.088, -0.078, 0.19, 0.27, -0.25, 0.56, 0.094, 0.086);
  return { muzzleZ: -0.24, muzzleY: 0.02 };
}

export function buildViewModel(id: WeaponId, cls: WeaponClass, skin: SkinId = 'default'): THREE.Group {
  const g = new THREE.Group();
  let res: { muzzleZ: number; muzzleY: number };

  if (id === 'viper') res = skin === 'neon_punk' ? buildViperNeonPunk(g) : buildViper(g);
  else if (id === 'lancer') res = buildLancer(g);
  else if (id === 'buzz') res = buildBuzz(g);
  else if (id === 'longshot') res = buildLongshot(g);
  else if (id === 'breacher') res = buildBreacher(g);
  else if (id === 'hammer') res = buildPistol(g, true);
  else if (id === 'spark') res = buildPistol(g, false);
  else if (cls === 'knife') res = buildKnife(g);
  else res = buildLancer(g);

  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(0, res.muzzleY, res.muzzleZ);
  g.add(muzzle);
  return g;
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

  // 왼손: 폭탄 왼쪽·아래를 단단히 받쳐 듦 + 왼팔 소매
  box(g, GLOVE, 0.062, 0.056, 0.095, -0.165, -0.032, 0.015, 0.35, 0.18, -0.12);
  box(g, KNUCKLE, 0.022, 0.042, 0.058, -0.194, -0.024, 0.012, 0.35, 0.18, -0.12);
  box(g, SKIN, 0.026, 0.024, 0.055, -0.145, 0.008, -0.02, 0.35, 0.15, 0);
  limbSegment(g, SKIN, -0.175, -0.052, 0.06, -0.22, -0.105, 0.14, 0.058, 0.052);
  limbSegment(g, CUFF, -0.218, -0.102, 0.135, -0.25, -0.135, 0.19, 0.072, 0.066);
  limbSegment(g, SLEEVE, -0.248, -0.132, 0.185, -0.44, -0.32, 0.56, 0.094, 0.086);

  // 오른손: 키패드 위를 누르는 타이핑용 독립 그룹 + 오른팔 소매
  const rightHand = new THREE.Group();
  rightHand.name = 'bombRightHand';
  box(rightHand, GLOVE, 0.062, 0.046, 0.078, 0.045, 0.092, 0.055, -0.28, -0.22, 0.12);
  box(rightHand, KNUCKLE, 0.05, 0.016, 0.046, 0.048, 0.114, 0.052, -0.28, -0.22, 0.12);
  // 뻗은 검지(키패드를 톡톡 누르는 손가락)
  box(rightHand, SKIN, 0.016, 0.016, 0.058, 0.012, 0.076, 0.005, 0.42, 0.18, 0);
  // 접은 나머지 손가락
  box(rightHand, SKIN, 0.036, 0.024, 0.034, 0.044, 0.074, 0.026, 0.2, -0.15, 0);
  limbSegment(rightHand, SKIN, 0.068, 0.075, 0.095, 0.125, 0.02, 0.175, 0.058, 0.052);
  limbSegment(rightHand, CUFF, 0.122, 0.023, 0.17, 0.155, -0.01, 0.225, 0.072, 0.066);
  limbSegment(rightHand, SLEEVE, 0.152, -0.008, 0.22, 0.36, -0.22, 0.58, 0.094, 0.086);
  g.add(rightHand);

  return g;
}

/** 투척물 모델(손에 든 것과 날아가는 것 공용) */
export function buildThrowableMesh(kind: 'grenade' | 'smoke' | 'flash', radius: number): THREE.Mesh {
  const color = kind === 'grenade' ? 0x4d5c3a : kind === 'smoke' ? 0x8c8c8c : 0xd8d2b0;
  return new THREE.Mesh(
    new THREE.IcosahedronGeometry(radius, 1),
    new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.25, flatShading: true }),
  );
}
