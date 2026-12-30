/**
 * 인게임 지도: 왼쪽 위에 상시 미니맵을 띄우고, 미니맵을 누르면 큰 전체 지도를 열고 닫는다.
 * 맵 데이터로 그리고(렌더는 데이터를 읽는다), 내 위치·바라보는 방향, 살아 있는 아군, 폭파 지점, 떨어진·설치된 폭탄을 표시한다.
 * 적은 우리 팀이 보고 있으면 빨간 점, 놓치면 마지막으로 본 자리에 '?'(game/spotting.ts).
 */
import { isPc } from './pc-controls';
import type { MapData, Vec3 } from '../game/map';
import type { Spot } from '../game/spotting';

const BIG = { w: 760, h: 600, pad: 20 };
/** 상시 미니맵 캔버스 내부 해상도(CSS 184×184의 2배보다 조금 크게) */
const MINI = { w: 408, h: 408, pad: 14 };

function boxColor(h: number, mat: string, thin: boolean): string {
  if (thin) return '#b98a52';
  if (mat === 'crate') return '#c58a46';
  if (h <= 1.5) return '#9aa3a8';
  if (h <= 3.5) return '#6f8f9e';
  if (h <= 4.5) return '#4f7182';
  return '#2e3a44';
}

export interface MapMarkers {
  player: { x: number; z: number; yaw: number; alive: boolean };
  /** 살아 있는 아군 */
  allies: readonly { x: number; z: number; name: string }[];
  /** 보이는 적과 마지막으로 본 자리 */
  enemies: readonly Spot[];
  bomb: Vec3 | null;
  /** 우리 팀 앵커(§P P-8) */
  anchors: readonly Vec3[];
  /** 우리 팀 트랩의 줄(§P P-11) */
  wires: readonly { a: Vec3; b: Vec3 }[];
  /** 내 앵커로 이동할 수 있는 범위(m). near: 지금 그 안에 있다 */
  range: { pos: Vec3; r: number; near: boolean } | null;
}

interface Viewport {
  w: number;
  h: number;
  scale: number;
  minX: number;
  minZ: number;
  offX: number;
  offZ: number;
}

function makeViewport(w: number, h: number, pad: number, minX: number, maxX: number, minZ: number, maxZ: number): Viewport {
  const scale = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxZ - minZ));
  return {
    w,
    h,
    scale,
    minX,
    minZ,
    offX: (w - (maxX - minX) * scale) / 2,
    offZ: (h - (maxZ - minZ) * scale) / 2,
  };
}

function px(vp: Viewport, x: number): number {
  return (x - vp.minX) * vp.scale + vp.offX;
}

function pz(vp: Viewport, z: number): number {
  return (z - vp.minZ) * vp.scale + vp.offZ;
}

function drawMapBase(canvas: HTMLCanvasElement, vp: Viewport, map: MapData, bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, mini: boolean): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const s = vp.scale;
  const walls = map.boxes.filter((b) => b.max[1] > 0);
  g.clearRect(0, 0, vp.w, vp.h);
  g.fillStyle = mini ? 'rgba(217, 214, 207, 0.88)' : 'rgba(217, 214, 207, 0.92)';
  g.fillRect(px(vp, bounds.minX), pz(vp, bounds.minZ), (bounds.maxX - bounds.minX) * s, (bounds.maxZ - bounds.minZ) * s);

  for (const b of [...walls].sort((a, c) => a.max[1] - c.max[1])) {
    const isRoof = b.min[1] >= 4 && b.mat !== 'crate' && (b.max[0] - b.min[0]) >= 2 && (b.max[2] - b.min[2]) >= 2;
    const x = px(vp, b.min[0]);
    const z = pz(vp, b.min[2]);
    const w = Math.max(mini ? 1.5 : 2, (b.max[0] - b.min[0]) * s);
    const h = Math.max(mini ? 1.5 : 2, (b.max[2] - b.min[2]) * s);
    if (isRoof) {
      g.fillStyle = 'rgba(46, 58, 68, 0.22)';
      g.fillRect(x, z, w, h);
      g.setLineDash(mini ? [4, 3] : [6, 4]);
      g.strokeStyle = 'rgba(28, 35, 40, 0.75)';
      g.lineWidth = mini ? 1 : 1.5;
      g.strokeRect(x, z, w, h);
      g.setLineDash([]);
      continue;
    }
    g.fillStyle = boxColor(b.max[1], b.mat, b.thin === true);
    g.fillRect(x, z, w, h);
    g.strokeStyle = '#1c2328';
    g.lineWidth = mini ? 0.8 : 1;
    g.strokeRect(x, z, w, h);
  }

  for (const site of map.match?.sites ?? []) {
    const x = px(vp, site.zone.min[0]);
    const z = pz(vp, site.zone.min[2]);
    const w = (site.zone.max[0] - site.zone.min[0]) * s;
    const h = (site.zone.max[2] - site.zone.min[2]) * s;
    g.fillStyle = 'rgba(255, 190, 50, 0.42)';
    g.fillRect(x, z, w, h);
    g.setLineDash(mini ? [5, 3] : [8, 5]);
    g.strokeStyle = '#e0a020';
    g.lineWidth = 2;
    g.strokeRect(x, z, w, h);
    g.setLineDash([]);
    g.fillStyle = 'rgba(130, 75, 0, 0.95)';
    g.font = `900 ${Math.max(16, Math.round(h * 0.6))}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(site.id, x + w / 2, z + h / 2);
  }

  for (const l of map.ladders) {
    if (l.style === 'rope') {
      const cx = px(vp, (l.min[0] + l.max[0]) / 2);
      const cz = pz(vp, (l.min[2] + l.max[2]) / 2);
      g.fillStyle = '#e6b85c';
      g.strokeStyle = '#1c2328';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(cx, cz, mini ? 4 : 4.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    } else {
      g.fillStyle = '#ffffff';
      g.fillRect(px(vp, l.min[0]) - 1.5, pz(vp, l.min[2]) - 1.5, (l.max[0] - l.min[0]) * s + 3, (l.max[2] - l.min[2]) * s + 3);
    }
  }
}

function drawMapMarks(canvas: HTMLCanvasElement, vp: Viewport, m: MapMarkers, mini: boolean): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, vp.w, vp.h);

  if (m.range) {
    // 안에 있으면 진한 실선, 밖이면 점선
    const { pos, r, near } = m.range;
    g.beginPath();
    g.arc(px(vp, pos[0]), pz(vp, pos[2]), r * vp.scale, 0, Math.PI * 2);
    g.fillStyle = near ? 'rgba(0, 150, 255, 0.2)' : 'rgba(0, 150, 255, 0.09)';
    g.fill();
    g.strokeStyle = near ? '#0a86e8' : 'rgba(10, 110, 200, 0.75)';
    g.lineWidth = mini ? 4 : 3;
    if (!near) g.setLineDash(mini ? [10, 7] : [9, 6]);
    g.stroke();
    g.setLineDash([]);
  }

  for (const { a, b } of m.wires) {
    g.beginPath();
    g.moveTo(px(vp, a[0]), pz(vp, a[2]));
    g.lineTo(px(vp, b[0]), pz(vp, b[2]));
    for (const [w, c] of [[mini ? 9 : 7, '#ffffff'], [mini ? 5 : 4, '#0a86e8']] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke();
    }
  }

  if (m.bomb) {
    g.fillStyle = '#ff7a1a';
    g.strokeStyle = '#000';
    g.lineWidth = mini ? 2.5 : 2;
    g.beginPath();
    g.arc(px(vp, m.bomb[0]), pz(vp, m.bomb[2]), mini ? 9 : 7, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  if (!mini) {
    g.font = '700 14px "Noto Sans KR", sans-serif';
    g.textAlign = 'center';
  }
  for (const [x, , z] of m.anchors) {
    const r = mini ? 9 : 7;
    const [ax, az] = [px(vp, x), pz(vp, z)];
    g.fillStyle = '#35e0ff';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(ax, az - r);
    g.lineTo(ax + r * 0.8, az);
    g.lineTo(ax, az + r);
    g.lineTo(ax - r * 0.8, az);
    g.closePath();
    g.fill();
    g.stroke();
  }
  for (const a of m.allies) {
    const ax = px(vp, a.x);
    const az = pz(vp, a.z);
    g.fillStyle = '#7fb3ff';
    g.strokeStyle = '#ffffff';
    g.lineWidth = mini ? 2.5 : 2;
    g.beginPath();
    g.arc(ax, az, mini ? 8 : 6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    if (!mini) {
      g.fillStyle = '#ffffff';
      g.fillText(a.name, ax, az - 10);
    }
  }

  for (const e of m.enemies) {
    const ex = px(vp, e.x);
    const ez = pz(vp, e.z);
    if (e.seen) {
      g.fillStyle = '#ff3b3b';
      g.strokeStyle = '#ffffff';
      g.lineWidth = mini ? 2.5 : 2;
      g.beginPath();
      g.arc(ex, ez, mini ? 9 : 7, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    } else {
      g.font = `900 ${mini ? 34 : 26}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.lineWidth = mini ? 7 : 5;
      g.strokeStyle = 'rgba(20, 8, 8, 0.9)';
      g.strokeText('?', ex, ez);
      g.fillStyle = '#ff6a5a';
      g.fillText('?', ex, ez);
      g.textBaseline = 'alphabetic';
    }
  }

  const { x, z, yaw, alive } = m.player;
  const cx = px(vp, x);
  const cz = pz(vp, z);
  // 앞 방향: (-sin yaw, -cos yaw) → 지도에서 x 오른쪽, z 아래
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const sc = mini ? 1.25 : 1;
  g.save();
  g.translate(cx, cz);
  g.rotate(Math.atan2(fz, fx));
  g.fillStyle = alive ? '#3d8bff' : '#8a8a8a';
  g.strokeStyle = '#ffffff';
  g.lineWidth = mini ? 2.5 : 2;
  g.beginPath();
  g.moveTo(13 * sc, 0);
  g.lineTo(-8 * sc, 8 * sc);
  g.lineTo(-4 * sc, 0);
  g.lineTo(-8 * sc, -8 * sc);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

export class MapOverlay {
  private miniWrap: HTMLDivElement;
  private miniBase: HTMLCanvasElement;
  private miniMarks: HTMLCanvasElement;
  private panel: HTMLDivElement;
  private base: HTMLCanvasElement;
  private marks: HTMLCanvasElement;
  private readonly hint = document.createElement('div');
  private mapId = '';
  private bigVp: Viewport | null = null;
  private miniVp: Viewport | null = null;

  constructor(hud: HTMLElement) {
    // 왼쪽 위 상시 미니맵 (누르면 큰 전체 지도 토글, .map-btn 호환 유지)
    this.miniWrap = document.createElement('div');
    this.miniWrap.className = 'minimap map-btn';
    this.miniBase = document.createElement('canvas');
    this.miniMarks = document.createElement('canvas');
    for (const c of [this.miniBase, this.miniMarks]) {
      c.width = MINI.w;
      c.height = MINI.h;
      this.miniWrap.appendChild(c);
    }
    this.miniWrap.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.toggle();
    });
    hud.appendChild(this.miniWrap);

    // 큰 전체 지도 오버레이
    this.panel = document.createElement('div');
    this.panel.className = 'map-panel hidden';
    this.base = document.createElement('canvas');
    this.marks = document.createElement('canvas');
    for (const c of [this.base, this.marks]) {
      c.width = BIG.w;
      c.height = BIG.h;
      this.panel.appendChild(c);
    }
    const hint = this.hint;
    hint.className = 'map-hint';
    this.panel.appendChild(hint);
    this.panel.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.close();
    });
    hud.appendChild(this.panel);
  }

  get open(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  toggle(): void {
    this.hint.textContent = isPc() ? '위가 북쪽 · M으로 닫기' : '위가 북쪽 · 눌러서 닫기';
    this.panel.classList.toggle('hidden');
  }

  close(): void {
    this.panel.classList.add('hidden');
  }

  /** 맵이 바뀌었을 때만 미니맵과 큰 지도의 바탕을 다시 그린다 */
  setMap(map: MapData): void {
    if (map.id === this.mapId) return;
    this.mapId = map.id;
    const walls = map.boxes.filter((b) => b.max[1] > 0);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const b of walls) {
      minX = Math.min(minX, b.min[0]);
      maxX = Math.max(maxX, b.max[0]);
      minZ = Math.min(minZ, b.min[2]);
      maxZ = Math.max(maxZ, b.max[2]);
    }
    const bounds = { minX, maxX, minZ, maxZ };
    this.bigVp = makeViewport(BIG.w, BIG.h, BIG.pad, minX, maxX, minZ, maxZ);
    this.miniVp = makeViewport(MINI.w, MINI.h, MINI.pad, minX, maxX, minZ, maxZ);
    drawMapBase(this.base, this.bigVp, map, bounds, false);
    drawMapBase(this.miniBase, this.miniVp, map, bounds, true);
  }

  /** 상시 미니맵 마커는 매 프레임 갱신하고, 큰 지도는 열려 있을 때만 갱신한다 */
  update(m: MapMarkers): void {
    if (this.miniVp) drawMapMarks(this.miniMarks, this.miniVp, m, true);
    if (this.open && this.bigVp) drawMapMarks(this.marks, this.bigVp, m, false);
  }
}
