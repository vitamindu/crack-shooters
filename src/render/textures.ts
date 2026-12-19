import * as THREE from 'three';
import { createRng } from '../game/rng';
import type { MaterialKey } from '../game/map';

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

export function materialFor(key: MaterialKey): THREE.MeshLambertMaterial {
  const hit = cache.get(key);
  if (hit) return hit;
  const style = STYLES[key];
  const tex = new THREE.CanvasTexture(makeCanvas(style, key.length * 7919 + 17));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  cache.set(key, mat);
  return mat;
}

export function tileSizeFor(key: MaterialKey): number {
  return STYLES[key].tileSize;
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
