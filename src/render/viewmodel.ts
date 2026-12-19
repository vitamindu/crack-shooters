/** 1인칭 무기 장면: 월드와 따로 그려 벽에 파묻히지 않게 한다. 반동·재장전·교체·걷기 흔들림 동작 */
import * as THREE from 'three';
import { WEAPONS, type WeaponId } from '../data/weapons';
import { buildViewModel } from './models/weapons';

const BASE = new THREE.Vector3(0.2, -0.2, -0.62);
/** 모델 크기 배율(화면 전용) */
const SCALE = 0.75;

function flashTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(150,200,255,0.9)');
  grad.addColorStop(1, 'rgba(59,130,246,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export interface ViewModelPose {
  weapon: WeaponId;
  reloading: boolean;
  /** 꺼내는 중 남은 비율 0..1 */
  equipFrac: number;
  /** 수평 속도(m/s), 걷기 흔들림용 */
  speed: number;
  grounded: boolean;
  scoped: boolean;
  throwArmed: boolean;
  visible: boolean;
}

export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 16 / 10, 0.01, 10);
  private holder = new THREE.Group();
  private models = new Map<WeaponId, THREE.Group>();
  private current: WeaponId | null = null;
  private flash: THREE.Sprite;
  private flashLeft = 0;
  private kick = 0;
  private kickTarget = 0;
  /** 휘두르기 진행(0이면 쉬는 중, 0→1로 진행) */
  private swing = 0;
  private swingSide = -1;
  private reloadBlend = 0;
  private lowerBlend = 0;
  private bobPhase = 0;

  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xdfeeff, 0x7c6248, 1.35));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.0);
    key.position.set(1.5, 2.4, 1.4);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9bc8ff, 0.9);
    rim.position.set(-1.8, 1.0, -1.5);
    this.scene.add(rim);
    this.holder.scale.setScalar(SCALE);
    this.camera.add(this.holder);
    this.scene.add(this.camera);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.scale.set(0.16, 0.16, 1);
    this.flash.visible = false;
  }

  private model(id: WeaponId): THREE.Group {
    let m = this.models.get(id);
    if (!m) {
      m = buildViewModel(id, WEAPONS[id].cls);
      this.models.set(id, m);
    }
    return m;
  }

  fire(): void {
    this.kickTarget = 1;
    this.flashLeft = 0.05;
  }

  melee(): void {
    // 오른쪽→왼쪽, 왼쪽→오른쪽을 번갈아 휘두른다
    this.swingSide = -this.swingSide;
    this.swing = 1e-6;
  }

  /** 총구의 월드 위치(예광 시작점): 월드 카메라 기준으로 환산 */
  muzzleWorld(worldCamera: THREE.Camera, out: THREE.Vector3): THREE.Vector3 {
    const m = this.current ? this.models.get(this.current)?.getObjectByName('muzzle') : undefined;
    if (!m) return out.copy(worldCamera.position);
    this.camera.updateMatrixWorld(true);
    m.getWorldPosition(out);
    // 무기 카메라 기준 → 월드 카메라 기준(같은 위치·회전을 쓴다)
    out.applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(worldCamera.matrixWorld);
    return out;
  }

  update(pose: ViewModelPose, worldCamera: THREE.Camera, aspect: number, dt: number): void {
    if (pose.weapon !== this.current) {
      if (this.current) this.holder.remove(this.model(this.current));
      this.current = pose.weapon;
      const m = this.model(pose.weapon);
      this.holder.add(m);
      m.getObjectByName('muzzle')?.add(this.flash);
    }
    this.camera.position.copy(worldCamera.position);
    this.camera.quaternion.copy(worldCamera.quaternion);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const k = (tau: number) => 1 - Math.exp(-dt / tau);
    this.kickTarget += (0 - this.kickTarget) * k(0.06);
    this.kick += (this.kickTarget - this.kick) * k(0.018);
    if (this.swing > 0) {
      this.swing += dt / SWING_TIME;
      if (this.swing >= 1) this.swing = 0;
    }
    const sw = swingPose(this.swing, this.swingSide);
    this.reloadBlend += ((pose.reloading ? 1 : 0) - this.reloadBlend) * k(0.08);
    this.lowerBlend += ((pose.throwArmed ? 1 : 0) - this.lowerBlend) * k(0.06);
    if (pose.grounded) this.bobPhase += dt * pose.speed * 2.2;
    const bob = pose.grounded ? Math.min(1, pose.speed / 5.5) : 0;

    const h = this.holder;
    h.position.copy(BASE);
    h.position.x += Math.sin(this.bobPhase) * 0.012 * bob;
    h.position.y += -Math.abs(Math.cos(this.bobPhase)) * 0.012 * bob;
    h.position.z += this.kick * 0.05;
    h.position.x += sw.x;
    h.position.y += sw.y;
    h.position.z += sw.z;
    h.position.y -= pose.equipFrac * 0.3 + this.reloadBlend * 0.12 + this.lowerBlend * 0.25;
    h.rotation.set(this.kick * 0.12 - this.reloadBlend * 0.3 + sw.rx, 0.06 + sw.ry, this.reloadBlend * 0.45 + sw.rz);
    h.visible = pose.visible && !pose.scoped;

    this.flashLeft -= dt;
    this.flash.visible = this.flashLeft > 0 && h.visible;
  }
}

const SWING_TIME = 0.34;

function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/**
 * 칼 휘두르기 자세(u: 0→1). 한쪽으로 살짝 들어 올렸다가(준비) 반대쪽으로 크게 베고(휘두름) 제자리로 돌아온다.
 * side 1: 오른쪽 → 왼쪽, -1: 왼쪽 → 오른쪽
 */
function swingPose(u: number, side: number): { x: number; y: number; z: number; rx: number; ry: number; rz: number } {
  if (u <= 0) return { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const start = { x: side * 0.14, y: 0.1, z: 0.02, rx: 0.25, ry: side * 0.7, rz: side * -1.1 };
  const end = { x: side * -0.32, y: -0.08, z: -0.06, rx: -0.15, ry: side * -1.1, rz: side * -1.3 };
  const zero = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const lerp = (a: typeof zero, b: typeof zero, t: number) => ({
    x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
    rx: a.rx + (b.rx - a.rx) * t, ry: a.ry + (b.ry - a.ry) * t, rz: a.rz + (b.rz - a.rz) * t,
  });
  if (u < 0.12) return lerp(zero, start, smooth(u / 0.12));
  if (u < 0.45) return lerp(start, end, smooth((u - 0.12) / 0.33));
  return lerp(end, zero, smooth((u - 0.45) / 0.55));
}
