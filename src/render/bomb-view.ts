/** 폭탄 모델(떨어진·설치된 폭탄)과 구매 단계 스폰 장벽. 판정은 src/game/match.ts */
import * as THREE from 'three';
import type { MapBox } from '../game/map';
import type { BombState } from '../game/match';

/** 가운데가 밝고 가장자리로 사라지는 원 */
function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

export class BombView {
  readonly group = new THREE.Group();
  private bomb = new THREE.Group();
  private light: THREE.Mesh;
  private lightMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  /** 불빛 번짐. 진짜 빛(PointLight)은 쓰지 않는다: 폭탄이 나타나는 순간 모든 재질의 셰이더를 다시 만들어 화면이 멈춘다 */
  private glow: THREE.Mesh;
  private barriers = new THREE.Group();
  private barrierMat = new THREE.MeshBasicMaterial({
    color: 0x4fa3ff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide,
  });
  private blink = 0;

  constructor() {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.22), new THREE.MeshLambertMaterial({ color: 0x2b2f33 }));
    body.position.y = 0.08;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.12), new THREE.MeshLambertMaterial({ color: 0x3fbf6a }));
    panel.position.set(-0.04, 0.17, 0);
    this.light = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), this.lightMat);
    this.light.position.set(0.11, 0.18, 0);
    this.glow = new THREE.Mesh(new THREE.CircleGeometry(1.1, 28), new THREE.MeshBasicMaterial({
      map: glowTexture(), color: 0xff3030, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -3,
    }));
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.position.set(0, 0.02, 0);
    this.glow.visible = false;
    this.bomb.add(body, panel, this.light, this.glow);
    this.bomb.visible = false;
    this.group.add(this.bomb, this.barriers);
  }

  setBarriers(boxes: readonly MapBox[]): void {
    for (const c of [...this.barriers.children]) {
      this.barriers.remove(c);
      (c as THREE.Mesh).geometry.dispose();
    }
    for (const b of boxes) {
      const g = new THREE.BoxGeometry(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
      const m = new THREE.Mesh(g, this.barrierMat);
      m.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
      this.barriers.add(m);
    }
  }

  showBarriers(on: boolean): void {
    this.barriers.visible = on;
  }

  /** 설치되면 남은 시간에 따라 깜빡임이 빨라진다. 깜빡일 때 true(삐 소리용) */
  update(b: BombState | null, dt: number): boolean {
    const show = b !== null && (b.status === 'dropped' || b.status === 'planted' || b.status === 'defused');
    this.bomb.visible = show;
    if (!b || !show) return false;
    this.bomb.position.set(b.pos[0], b.pos[1], b.pos[2]);
    let beep = false;
    if (b.status === 'planted') {
      const period = b.timer > 10 ? 1 : b.timer > 5 ? 0.5 : 0.25;
      this.blink += dt;
      if (this.blink >= period) {
        this.blink = 0;
        beep = true;
      }
      const on = this.blink < 0.1;
      this.lightMat.color.setHex(on ? 0xff3030 : 0x551010);
      this.glow.visible = on;
    } else {
      this.blink = 0;
      this.lightMat.color.setHex(b.status === 'defused' ? 0x30ff60 : 0x551010);
      this.glow.visible = false;
    }
    return beep;
  }
}
