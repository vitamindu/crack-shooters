import * as THREE from 'three';
import { createRng } from '../game/rng';
import type { MaterialKey } from '../game/map';
import { mapTexture, type MapTexture } from './map-art';

/** 재질별 절차 생성 텍스처(에셋 없음, H5). 텍스처 1장 = 월드 tileSize m */
interface MatStyle {
  base: string;
  line: string;
  accent?: string;
  noise: number;
  tileSize: number;
  roughness: number;
  metalness: number;
  pattern: 'tiles' | 'planks' | 'stucco' | 'stripes' | 'sand' | 'stone' | 'metal' | 'corrugated';
}

/** 레퍼런스 스타일: 따뜻한 오후 햇살 아래 지중해/사암 로우폴리 팔레트 */
const STYLES: Record<MaterialKey, MatStyle> = {
  floor: { base: '#d9bc86', line: '#c4a46d', accent: '#e3ca98', noise: 7, tileSize: 3, roughness: 0.92, metalness: 0.0, pattern: 'sand' },
  asphalt: { base: '#dfb977', line: '#c79f5e', accent: '#e7c68b', noise: 8, tileSize: 4, roughness: 0.93, metalness: 0.0, pattern: 'sand' },
  wall: { base: '#ded6c9', line: '#c7beb0', noise: 6, tileSize: 2.5, roughness: 0.88, metalness: 0.0, pattern: 'stucco' },
  brick: { base: '#d7cfc2', line: '#bdb4a5', accent: '#c9bfae', noise: 7, tileSize: 2.5, roughness: 0.88, metalness: 0.0, pattern: 'stucco' },
  concrete: { base: '#cec6b8', line: '#b2a898', accent: '#dfd8cc', noise: 8, tileSize: 2.5, roughness: 0.86, metalness: 0.0, pattern: 'stone' },
  roof: { base: '#b9b4a8', line: '#9c9689', noise: 6, tileSize: 2, roughness: 0.85, metalness: 0.0, pattern: 'tiles' },
  trim: { base: '#5f7694', line: '#495d77', noise: 5, tileSize: 1.2, roughness: 0.78, metalness: 0.05, pattern: 'stripes' },
  crate: { base: '#7f4d28', line: '#563116', accent: '#965d33', noise: 10, tileSize: 1, roughness: 0.82, metalness: 0.0, pattern: 'planks' },
  plank: { base: '#8f5a30', line: '#5e391c', accent: '#a86d3e', noise: 10, tileSize: 1, roughness: 0.82, metalness: 0.0, pattern: 'planks' },
  metal: { base: '#8e98a3', line: '#68717c', noise: 4, tileSize: 1, roughness: 0.42, metalness: 0.55, pattern: 'metal' },
  cargoRed: { base: '#a8483a', line: '#7c3026', accent: '#bd5b4b', noise: 6, tileSize: 2.6, roughness: 0.6, metalness: 0.3, pattern: 'corrugated' },
  cargoTeal: { base: '#3f7f86', line: '#2b5c62', accent: '#4f949b', noise: 6, tileSize: 2.6, roughness: 0.6, metalness: 0.3, pattern: 'corrugated' },
  cargoOchre: { base: '#c99a3e', line: '#97702a', accent: '#d9ad55', noise: 6, tileSize: 2.6, roughness: 0.6, metalness: 0.3, pattern: 'corrugated' },
  shadeRoad: { base: '#58616c', line: '#424a54', accent: '#68727e', noise: 7, tileSize: 3.2, roughness: 0.9, metalness: 0.02, pattern: 'tiles' },
  shadeCoral: { base: '#cf847f', line: '#a65e59', accent: '#dea09a', noise: 6, tileSize: 2.6, roughness: 0.84, metalness: 0.0, pattern: 'stone' },
  shadeSage: { base: '#5c7469', line: '#3e5249', accent: '#718a7e', noise: 6, tileSize: 2.4, roughness: 0.72, metalness: 0.18, pattern: 'corrugated' },
  shadeTower: { base: '#dce3ea', line: '#9ba8b5', accent: '#edf2f7', noise: 4, tileSize: 2.8, roughness: 0.68, metalness: 0.14, pattern: 'tiles' },
  water: { base: '#2f8fb0', line: '#2479a0', accent: '#6fc4dc', noise: 10, tileSize: 3, roughness: 0.2, metalness: 0.1, pattern: 'sand' },
  tideFloor: { base: '#9fb3b4', line: '#7f9596', accent: '#b5c6c6', noise: 7, tileSize: 3, roughness: 0.8, metalness: 0.0, pattern: 'tiles' },
  tideWall: { base: '#5f8f94', line: '#44706f', accent: '#79a9ad', noise: 6, tileSize: 2.5, roughness: 0.82, metalness: 0.0, pattern: 'stone' },
  tank: { base: '#e3e8ea', line: '#aeb8bd', accent: '#f2f5f6', noise: 4, tileSize: 2, roughness: 0.5, metalness: 0.35, pattern: 'metal' },
  lava: { base: '#ff6a1a', line: '#d23a08', accent: '#ffc040', noise: 14, tileSize: 2.5, roughness: 0.9, metalness: 0.0, pattern: 'stone' },
  forgeFloor: { base: '#4a4743', line: '#34312e', accent: '#5c5853', noise: 7, tileSize: 2, roughness: 0.75, metalness: 0.25, pattern: 'tiles' },
  forgeWall: { base: '#6b4a3c', line: '#4a3127', accent: '#7e5a4a', noise: 8, tileSize: 2.5, roughness: 0.9, metalness: 0.0, pattern: 'stone' },
  iron: { base: '#5a5f66', line: '#3c4046', accent: '#8a5a3a', noise: 6, tileSize: 1.2, roughness: 0.55, metalness: 0.6, pattern: 'metal' },
  templeGround: { base: '#b8ad8c', line: '#958a6a', accent: '#8c9a62', noise: 9, tileSize: 2.5, roughness: 0.92, metalness: 0.0, pattern: 'tiles' },
  templeStone: { base: '#c9b994', line: '#a39270', accent: '#d8cba9', noise: 8, tileSize: 2.2, roughness: 0.9, metalness: 0.0, pattern: 'stone' },
  templeMoss: { base: '#7d8f5a', line: '#5c6b40', accent: '#94a86c', noise: 10, tileSize: 2.2, roughness: 0.95, metalness: 0.0, pattern: 'stone' },
  gold: { base: '#d6a93a', line: '#a87e22', accent: '#f0cb5c', noise: 5, tileSize: 1.2, roughness: 0.35, metalness: 0.7, pattern: 'metal' },
};

function makeCanvas(style: MatStyle, seed: number): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return c;
  g.fillStyle = style.base;
  g.fillRect(0, 0, size, size);
  const rng = createRng(seed);

  // 부드러운 스타일라이즈드 얼룩(큰 브러시 느낌)
  for (let i = 0; i < 45; i++) {
    const v = rng.range(-style.noise, style.noise);
    g.fillStyle = v > 0 ? `rgba(255,250,240,${(v / 255) * 0.7})` : `rgba(40,30,20,${(-v / 255) * 0.65})`;
    const rw = rng.range(18, 64);
    const rh = rng.range(18, 64);
    g.fillRect(rng.range(-10, size), rng.range(-10, size), rw, rh);
  }

  // 미세 입자
  for (let i = 0; i < 600; i++) {
    const v = Math.floor(rng.range(-style.noise, style.noise));
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v / 320})` : `rgba(0,0,0,${-v / 320})`;
    g.fillRect(rng.int(size), rng.int(size), 2, 2);
  }

  g.strokeStyle = style.line;
  g.lineWidth = 3;

  if (style.pattern === 'sand') {
    // 모래 바닥: 은은한 잔물결 + 간헐적 작은 돌
    g.strokeStyle = 'rgba(180, 140, 82, 0.16)';
    g.lineWidth = 4;
    for (let y = 24; y < size; y += 44) {
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(size * 0.33, y - 6, size * 0.66, y + 6, size, y);
      g.stroke();
    }
  } else if (style.pattern === 'stucco') {
    // 회반죽 벽: 아주 옅은 수평 미장선
    g.strokeStyle = 'rgba(130, 118, 102, 0.12)';
    g.lineWidth = 2;
    for (let y = 32; y < size; y += 64) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(size, y);
      g.stroke();
    }
  } else if (style.pattern === 'stone') {
    // 큰 석재 블록
    g.lineWidth = 2;
    const rows = 4;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      g.strokeStyle = 'rgba(110, 100, 88, 0.25)';
      g.beginPath();
      g.moveTo(0, y + 1);
      g.lineTo(size, y + 1);
      const off = r % 2 === 0 ? 0 : size / 4;
      for (let x = off; x < size; x += size / 2) {
        g.moveTo(x + 1, y);
        g.lineTo(x + 1, y + rowH);
      }
      g.stroke();
    }
  } else if (style.pattern === 'tiles') {
    g.strokeStyle = 'rgba(95, 90, 82, 0.35)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, size - 2, size - 2);
    g.beginPath();
    g.moveTo(size / 2, 0);
    g.lineTo(size / 2, size);
    g.moveTo(0, size / 2);
    g.lineTo(size, size / 2);
    g.stroke();
  } else if (style.pattern === 'planks') {
    // 목재 상자: 세로 판자 + 대각선 보강대 + 테두리
    const plankW = size / 4;
    g.lineWidth = 3;
    g.strokeStyle = style.line;
    for (let x = plankW; x < size; x += plankW) {
      g.beginPath();
      g.moveTo(x, 12);
      g.lineTo(x, size - 12);
      g.stroke();
    }
    // 대각선 목재 보강대
    g.strokeStyle = style.accent ?? style.base;
    g.lineWidth = 18;
    g.beginPath();
    g.moveTo(16, 16);
    g.lineTo(size - 16, size - 16);
    g.stroke();
    g.strokeStyle = style.line;
    g.lineWidth = 3;
    g.strokeRect(10, 10, size - 20, size - 20);
    g.strokeRect(2, 2, size - 4, size - 4);
  } else if (style.pattern === 'stripes') {
    g.lineWidth = 4;
    for (let y = 0; y < size; y += 64) {
      g.beginPath();
      g.moveTo(0, y + 2);
      g.lineTo(size, y + 2);
      g.stroke();
    }
  } else if (style.pattern === 'corrugated') {
    // 세로 골(밝은 면·어두운 면 번갈아) + 위아래 테두리 + 녹 얼룩
    const ribs = 16;
    const w = size / ribs;
    for (let i = 0; i < ribs; i++) {
      g.fillStyle = style.accent ?? style.base;
      g.fillRect(i * w, 0, w * 0.35, size);
      g.fillStyle = style.line;
      g.fillRect(i * w + w * 0.7, 0, w * 0.3, size);
    }
    g.fillStyle = style.line;
    g.fillRect(0, 0, size, 14);
    g.fillRect(0, size - 14, size, 14);
    g.fillStyle = 'rgba(90,50,25,0.18)';
    for (let k = 0; k < 6; k++) {
      const x = (k * 97 + 31) % size;
      g.fillRect(x, size - 60 - (k % 3) * 30, 18 + (k % 2) * 14, 50 + (k % 3) * 20);
    }
  } else if (style.pattern === 'metal') {
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    g.lineWidth = 2;
    for (let y = 16; y < size; y += 32) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(size, y);
      g.stroke();
    }
  }
  return c;
}

const cache = new Map<MaterialKey, THREE.MeshLambertMaterial>();

/** 블렌더로 만든 그림을 쓰는 재질: 그림, 한 장이 덮는 크기(m), 곱하는 색(같은 그림을 조금 다르게) */
const ART: Partial<Record<MaterialKey, { tex: MapTexture; tile: number; tint?: readonly [number, number, number] }>> = {
  brick: { tex: 'wallSand', tile: 2.5 },
  wall: { tex: 'wallSand', tile: 2.5, tint: [1.05, 1.05, 1.06] },
  concrete: { tex: 'wallSand', tile: 2.5, tint: [0.9, 0.9, 0.92] },
  floor: { tex: 'floorSand', tile: 4 },
  asphalt: { tex: 'floorSand', tile: 4 },
  templeMoss: { tex: 'wallMoss', tile: 2.5 },
  templeStone: { tex: 'wallSand', tile: 2.5, tint: [0.92, 0.97, 0.93] },
  templeGround: { tex: 'floorTemple', tile: 4 },
  tideWall: { tex: 'wallTide', tile: 2.5 },
  tideFloor: { tex: 'floorTide', tile: 4 },
  forgeWall: { tex: 'wallForge', tile: 2.5 },
  forgeFloor: { tex: 'floorForge', tile: 4 },
  shadeCoral: { tex: 'wallCoral', tile: 2.5 },
  shadeSage: { tex: 'wallSage', tile: 2.5 },
  shadeTower: { tex: 'wallTower', tile: 2.5 },
  shadeRoad: { tex: 'floorRoad', tile: 4 },
};

/** 받아 둔 그림이 있으면 붙인다(없으면 코드로 그린 무늬 그대로) */
function applyArt(key: MaterialKey, mat: THREE.MeshLambertMaterial): void {
  const art = ART[key];
  const tex = art && mapTexture(art.tex);
  if (!tex || mat.map === tex) return;
  mat.map?.dispose();
  mat.map = tex;
  mat.color.setRGB(...(art.tint ?? [1, 1, 1]));
}

/** 스스로 빛나는 재질(색, 세기) */
const GLOW: Partial<Record<MaterialKey, { color: string; intensity: number }>> = {
  lava: { color: '#ffffff', intensity: 0.95 },
  water: { color: '#ffffff', intensity: 0.22 },
  gold: { color: '#ffffff', intensity: 0.18 },
};

export function materialFor(key: MaterialKey): THREE.MeshLambertMaterial {
  const hit = cache.get(key);
  if (hit) {
    applyArt(key, hit);
    return hit;
  }
  const style = STYLES[key];
  const tex = new THREE.CanvasTexture(makeCanvas(style, key.length * 7919 + 17));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  // 비스듬한 면을 또렷하게 읽는 기능(anisotropy)은 쓰지 않는다: 맵 그리기의 4분의 1쯤을 차지했다(v1.0.12)
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  const glow = GLOW[key];
  if (glow) {
    // 용암·물·금 장식은 스스로 빛나 보이게(그림자 속에서도 색이 산다)
    mat.emissive = new THREE.Color(glow.color);
    mat.emissiveMap = tex;
    mat.emissiveIntensity = glow.intensity;
  }
  applyArt(key, mat);
  cache.set(key, mat);
  return mat;
}

export function tileSizeFor(key: MaterialKey): number {
  const art = ART[key];
  return art && mapTexture(art.tex) ? art.tile : STYLES[key].tileSize;
}

/** 우드 그레인(나뭇결) 절차 텍스처 — 총기 핸드가드·개머리판·소품 공용 */
let woodTexCache: THREE.CanvasTexture | null = null;

export function woodGrainTexture(): THREE.CanvasTexture {
  if (woodTexCache) return woodTexCache;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#a4572c';
    g.fillRect(0, 0, size, size);
    const rng = createRng(9931);
    for (let y = 0; y < size; y += 6) {
      const shade = rng.range(-18, 18);
      g.fillStyle = shade > 0 ? `rgba(240,175,115,${shade / 110})` : `rgba(60,24,8,${-shade / 110})`;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(size * 0.35, y + rng.range(-5, 5), size * 0.7, y + rng.range(-5, 5), size, y);
      g.lineTo(size, y + 6);
      g.lineTo(0, y + 6);
      g.closePath();
      g.fill();
    }
    // 어두운 결 줄무늬
    g.strokeStyle = 'rgba(72, 32, 12, 0.28)';
    g.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const y = rng.range(0, size);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(size * 0.3, y + rng.range(-8, 8), size * 0.7, y + rng.range(-8, 8), size, y + rng.range(-4, 4));
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  woodTexCache = tex;
  return tex;
}

let neonPunkTexCache: THREE.CanvasTexture | null = null;
/** 네온 펑크 리시버 텍스처: 마젠타→시안 그라데이션 + 골드 회로선 + 오리지널 스트리트 펑크 스텐실 */
export function neonPunkTexture(): THREE.CanvasTexture {
  if (neonPunkTexCache) return neonPunkTexCache;
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) {
    // 1) 마젠타 → 퍼플 → 시안 대각 그라데이션
    const grad = g.createLinearGradient(0, 0, w, h * 0.45);
    grad.addColorStop(0, '#e024c3');
    grad.addColorStop(0.46, '#8b2cf5');
    grad.addColorStop(0.76, '#1498d8');
    grad.addColorStop(1, '#12d8e8');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // 2) 어두운 사이버 패널 컷 & 하프톤 도트
    g.fillStyle = 'rgba(18, 22, 32, 0.24)';
    g.beginPath();
    g.moveTo(0, h * 0.72);
    g.lineTo(w * 0.45, h * 0.58);
    g.lineTo(w, h * 0.78);
    g.lineTo(w, h);
    g.lineTo(0, h);
    g.closePath();
    g.fill();

    g.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let y = 18; y < h; y += 22) {
      for (let x = 14; x < w; x += 22) {
        if ((x + y) % 44 === 0) {
          g.beginPath();
          g.arc(x, y, 2.2, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    // 3) 오리지널 스트리트 펑크 화이트/시안 셰브론 & 번개 스텐실
    g.strokeStyle = 'rgba(248, 252, 255, 0.86)';
    g.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const ox = 36 + i * 22;
      g.beginPath();
      g.moveTo(ox, 42);
      g.lineTo(ox + 16, 76);
      g.lineTo(ox, 110);
      g.stroke();
    }
    // 중앙 번개 아이콘
    g.fillStyle = '#38f6ff';
    g.beginPath();
    g.moveTo(148, 44);
    g.lineTo(124, 96);
    g.lineTo(146, 96);
    g.lineTo(132, 146);
    g.lineTo(176, 84);
    g.lineTo(152, 84);
    g.closePath();
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2.5;
    g.stroke();

    // 4) 브러시드 골드 기하학 배선 라인
    g.strokeStyle = '#ecc05a';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, 24);
    g.lineTo(74, 24);
    g.lineTo(96, 46);
    g.lineTo(w, 46);
    g.stroke();

    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, 208);
    g.lineTo(110, 208);
    g.lineTo(136, 184);
    g.lineTo(w, 184);
    g.stroke();

    // 5) 대각 해치 스트라이프 포인트
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      const x = 186 + i * 16;
      g.beginPath();
      g.moveTo(x, 122);
      g.lineTo(x + 8, 122);
      g.lineTo(x - 4, 152);
      g.lineTo(x - 12, 152);
      g.closePath();
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  neonPunkTexCache = tex;
  return tex;
}

let neonPunkMagTexCache: THREE.CanvasTexture | null = null;
/** 네온 펑크 곡선 탄창 텍스처: 딥 마젠타-퍼플 + 시안 스텐실 + 골드/화이트 스트립 */
export function neonPunkMagTexture(): THREE.CanvasTexture {
  if (neonPunkMagTexCache) return neonPunkMagTexCache;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#e326c8');
    grad.addColorStop(0.55, '#a823db');
    grad.addColorStop(1, '#5819a8');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);

    // 시안 사이버 태그 스트라이프
    g.fillStyle = 'rgba(34, 238, 255, 0.78)';
    g.fillRect(72, 42, 112, 22);
    g.fillRect(92, 76, 76, 14);
    g.fillRect(64, 104, 128, 10);

    // 화이트 + 골드 엣지 프레임
    g.strokeStyle = '#f8fafc';
    g.lineWidth = 10;
    g.strokeRect(12, 12, size - 24, size - 24);
    g.strokeStyle = '#eab74e';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(28, 170);
    g.lineTo(106, 170);
    g.lineTo(132, 198);
    g.lineTo(228, 198);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  neonPunkMagTexCache = tex;
  return tex;
}


let decoTexCache: THREE.CanvasTexture | null = null;
/** 명품 개머리판 문양: 금판 위에 검은 갈매기 띠를 겹겹이, 가운데 마름모 하나. 왼쪽이 총몸, 오른쪽이 어깨 */
export function decoTexture(): THREE.CanvasTexture {
  if (decoTexCache) return decoTexCache;
  const [w, h] = [512, 384];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) {
    const base = g.createLinearGradient(0, 0, w * 0.4, h);
    base.addColorStop(0, '#f3c45a');
    base.addColorStop(0.55, '#d9a039');
    base.addColorStop(1, '#b57f26');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    g.lineJoin = 'miter';
    const [mx, my] = [330, 170];
    const band = (d: number, shift: number, width: number): void => {
      // 마름모를 감싸는 갈매기. 위아래 끝은 수평으로 꺾여 판 끝까지 간다
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(mx + s * (d - shift), my - 210);
        g.lineTo(mx + s * (d - shift), my - 150);
        g.lineTo(mx + s * d, my - 26);
        g.lineTo(mx + s * d, my + 26);
        g.lineTo(mx + s * (d - shift), my + 150);
        g.lineTo(mx + s * (d - shift), my + 230);
        g.lineWidth = width;
        g.strokeStyle = '#111216';
        g.stroke();
        g.lineWidth = 3;
        g.strokeStyle = '#ffe29a';
        g.stroke();
      }
    };
    band(118, 84, 34);
    band(208, 116, 36);
    band(300, 126, 36);
    const gem = (r: number, color: string): void => {
      g.beginPath();
      g.moveTo(mx, my - r * 1.25);
      g.lineTo(mx + r, my);
      g.lineTo(mx, my + r * 1.25);
      g.lineTo(mx - r, my);
      g.closePath();
      g.fillStyle = color;
      g.fill();
    };
    gem(62, '#111216');
    gem(40, '#f3c45a');
    gem(20, '#111216');
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  decoTexCache = tex;
  return tex;
}

let paintTexCache: THREE.CanvasTexture | null = null;
/** 물감포 몸통: 짙은 남색 통에 넓은 크림색 띠, 튀고 흘러내린 물감. u = 둘레, v = 길이(원통 겉면) */
export function paintTexture(): THREE.CanvasTexture {
  if (paintTexCache) return paintTexCache;
  const n = 512;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#2b3350';
    g.fillRect(0, 0, n, n);
    g.fillStyle = '#f1e8d3';
    g.fillRect(0, n * 0.5, n, n * 0.1);
    // 늘 같은 모양이 나오게 씨앗 난수
    let seed = 7;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const colors = ['#ff3f82', '#35c6ff', '#ffc928', '#8a5bff', '#4be08a'];
    const blob = (x: number, y: number, r: number, color: string): void => {
      g.fillStyle = color;
      // 둘레 방향으로 이어지게 양옆에도 그린다
      for (const ox of [-n, 0, n]) {
        g.beginPath();
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * Math.PI * 2;
          const k = r * (0.82 + 0.13 * Math.sin(a * 5 + x) + 0.08 * Math.sin(a * 8 + y));
          g.lineTo(x + ox + Math.cos(a) * k, y + Math.sin(a) * k);
        }
        g.fill();
      }
    };
    for (let i = 0; i < 15; i++) {
      const [x, y, r, color] = [rnd() * n, ((i + 0.5) / 15) * n, 26 + rnd() * 34, colors[i % colors.length]!] as const;
      blob(x, y, r, color);
      // 흘러내린 줄
      g.lineCap = 'round';
      g.strokeStyle = color;
      for (let k = 0; k < 3; k++) {
        g.lineWidth = 7 + rnd() * 7;
        const yy = y + (k - 1) * r * 0.5;
        g.beginPath();
        g.moveTo(x, yy);
        g.lineTo(x + r * (1.2 + rnd()), yy);
        g.stroke();
      }
      for (let k = 0; k < 5; k++) blob(x + (rnd() - 0.5) * r * 3.4, y + (rnd() - 0.5) * r * 3.4, 4 + rnd() * 7, color);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  paintTexCache = tex;
  return tex;
}
