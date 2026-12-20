/**
 * 인게임 지도: 왼쪽 위 "지도" 버튼으로 열고 닫는다. 맵 데이터로 그리고(렌더는 데이터를 읽는다),
 * 내 위치·바라보는 방향, 살아 있는 아군 봇, 폭파 지점, 떨어진·설치된 폭탄을 표시한다. 적 위치는 보여 주지 않는다.
 */
import type { MapData, Vec3 } from '../game/map';

const SIZE = { w: 760, h: 600 };
const PAD = 20;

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
  /** 살아 있는 아군(봇) */
  allies: readonly { x: number; z: number; name: string }[];
  bomb: Vec3 | null;
}

export class MapOverlay {
  private panel: HTMLDivElement;
  private base: HTMLCanvasElement;
  private marks: HTMLCanvasElement;
  private mapId = '';
  private scale = 1;
  private minX = 0;
  private minZ = 0;
  private offX = 0;
  private offZ = 0;

  constructor(hud: HTMLElement) {
    const btn = document.createElement('div');
    btn.className = 'map-btn';
    btn.textContent = '지도';
    btn.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.toggle();
    });
    hud.appendChild(btn);

    this.panel = document.createElement('div');
    this.panel.className = 'map-panel hidden';
    this.base = document.createElement('canvas');
    this.marks = document.createElement('canvas');
    for (const c of [this.base, this.marks]) {
      c.width = SIZE.w;
      c.height = SIZE.h;
      this.panel.appendChild(c);
    }
    const hint = document.createElement('div');
    hint.className = 'map-hint';
    hint.textContent = '위가 북쪽 · 눌러서 닫기';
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
    this.panel.classList.toggle('hidden');
  }

  close(): void {
    this.panel.classList.add('hidden');
  }

  private px(x: number): number {
    return (x - this.minX) * this.scale + this.offX;
  }

  private pz(z: number): number {
    return (z - this.minZ) * this.scale + this.offZ;
  }

  /** 맵이 바뀌었을 때만 바탕을 다시 그린다 */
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
    this.scale = Math.min((SIZE.w - PAD * 2) / (maxX - minX), (SIZE.h - PAD * 2) / (maxZ - minZ));
    this.minX = minX;
    this.minZ = minZ;
    this.offX = (SIZE.w - (maxX - minX) * this.scale) / 2;
    this.offZ = (SIZE.h - (maxZ - minZ) * this.scale) / 2;

    const g = this.base.getContext('2d');
    if (!g) return;
    const s = this.scale;
    g.clearRect(0, 0, SIZE.w, SIZE.h);
    g.fillStyle = 'rgba(217, 214, 207, 0.92)';
    g.fillRect(this.px(minX), this.pz(minZ), (maxX - minX) * s, (maxZ - minZ) * s);
    for (const site of map.match?.sites ?? []) {
      const x = this.px(site.zone.min[0]);
      const z = this.pz(site.zone.min[2]);
      const w = (site.zone.max[0] - site.zone.min[0]) * s;
      const h = (site.zone.max[2] - site.zone.min[2]) * s;
      g.fillStyle = 'rgba(255, 190, 50, 0.35)';
      g.fillRect(x, z, w, h);
      g.setLineDash([8, 5]);
      g.strokeStyle = '#e0a020';
      g.lineWidth = 2;
      g.strokeRect(x, z, w, h);
      g.setLineDash([]);
      g.fillStyle = 'rgba(170, 110, 0, 0.8)';
      g.font = `900 ${Math.round(h * 0.55)}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(site.id, x + w / 2, z + h / 2);
    }
    for (const b of [...walls].sort((a, c) => a.max[1] - c.max[1])) {
      g.fillStyle = boxColor(b.max[1], b.mat, b.thin === true);
      const x = this.px(b.min[0]);
      const z = this.pz(b.min[2]);
      const w = Math.max(2, (b.max[0] - b.min[0]) * s);
      const h = Math.max(2, (b.max[2] - b.min[2]) * s);
      g.fillRect(x, z, w, h);
      g.strokeStyle = '#1c2328';
      g.lineWidth = 1;
      g.strokeRect(x, z, w, h);
    }
    for (const l of map.ladders) {
      if (l.style === 'rope') {
        const cx = this.px((l.min[0] + l.max[0]) / 2);
        const cz = this.pz((l.min[2] + l.max[2]) / 2);
        g.fillStyle = '#e6b85c';
        g.strokeStyle = '#1c2328';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(cx, cz, 4.5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      } else {
        g.fillStyle = '#ffffff';
        g.fillRect(this.px(l.min[0]) - 2, this.pz(l.min[2]) - 2, (l.max[0] - l.min[0]) * s + 4, (l.max[2] - l.min[2]) * s + 4);
      }
    }
  }

  /** 열려 있을 때만 표시를 다시 그린다 */
  update(m: MapMarkers): void {
    if (!this.open) return;
    const g = this.marks.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, SIZE.w, SIZE.h);
    if (m.bomb) {
      g.fillStyle = '#ff7a1a';
      g.strokeStyle = '#000';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(this.px(m.bomb[0]), this.pz(m.bomb[2]), 7, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.font = '700 14px "Noto Sans KR", sans-serif';
    g.textAlign = 'center';
    for (const a of m.allies) {
      const ax = this.px(a.x);
      const az = this.pz(a.z);
      g.fillStyle = '#7fb3ff';
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(ax, az, 6, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      g.fillText(a.name, ax, az - 10);
    }
    const { x, z, yaw, alive } = m.player;
    const cx = this.px(x);
    const cz = this.pz(z);
    // 앞 방향: (-sin yaw, -cos yaw) → 지도에서 x 오른쪽, z 아래
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    g.save();
    g.translate(cx, cz);
    g.rotate(Math.atan2(fz, fx));
    g.fillStyle = alive ? '#3d8bff' : '#8a8a8a';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(13, 0);
    g.lineTo(-8, 8);
    g.lineTo(-4, 0);
    g.lineTo(-8, -8);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
}
