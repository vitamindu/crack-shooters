import * as THREE from 'three';
import { createRng } from '../game/rng';
import type { MaterialKey } from '../game/map';

/** 재질별 절차 생성 텍스처(에셋 없음, H5). 텍스처 1장 = 월드 tileSize m */
interface MatStyle {
  base: string;
  line: string;
  noise: number;
  tileSize: number;
  pattern: 'tiles' | 'planks' | 'plain' | 'stripes';
}

const STYLES: Record<MaterialKey, MatStyle> = {
  floor: { base: '#8d9188', line: '#70746b', noise: 10, tileSize: 2, pattern: 'tiles' },
  wall: { base: '#d6c6a5', line: '#bba987', noise: 8, tileSize: 2, pattern: 'plain' },
  crate: { base: '#b9834a', line: '#7d5228', noise: 14, tileSize: 1, pattern: 'planks' },
  concrete: { base: '#a7a59f', line: '#8b8983', noise: 12, tileSize: 2, pattern: 'tiles' },
  trim: { base: '#5d6670', line: '#48505a', noise: 6, tileSize: 1, pattern: 'stripes' },
  metal: { base: '#c9ced4', line: '#8f969e', noise: 4, tileSize: 1, pattern: 'plain' },
  plank: { base: '#a27a4c', line: '#6e4e2c', noise: 12, tileSize: 1, pattern: 'stripes' },
};

function makeCanvas(style: MatStyle, seed: number): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return c;
  g.fillStyle = style.base;
  g.fillRect(0, 0, size, size);
  const rng = createRng(seed);
  for (let i = 0; i < 900; i++) {
    const v = Math.floor(rng.range(-style.noise, style.noise));
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v / 255})` : `rgba(0,0,0,${-v / 255})`;
    g.fillRect(rng.int(size), rng.int(size), 2, 2);
  }
  g.strokeStyle = style.line;
  g.lineWidth = 3;
  if (style.pattern === 'tiles') {
    g.strokeRect(1.5, 1.5, size - 3, size - 3);
    g.beginPath();
    g.moveTo(size / 2, 0);
    g.lineTo(size / 2, size);
    g.moveTo(0, size / 2);
    g.lineTo(size, size / 2);
    g.stroke();
  } else if (style.pattern === 'planks') {
    g.strokeRect(4, 4, size - 8, size - 8);
    g.beginPath();
    g.moveTo(4, 4);
    g.lineTo(size - 4, size - 4);
    g.stroke();
  } else if (style.pattern === 'stripes') {
    for (let y = 0; y < size; y += 32) {
      g.beginPath();
      g.moveTo(0, y + 1.5);
      g.lineTo(size, y + 1.5);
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
  const tex = new THREE.CanvasTexture(makeCanvas(style, key.length * 7919));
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
