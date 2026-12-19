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
  private swing = 0;
  private reloadBlend = 0;
  private lowerBlend = 0;
  private bobPhase = 0;

  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xe4f0ff, 0x5a5046, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(1, 2, 1);
    this.scene.add(sun);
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
    this.kick = 1;
    this.flashLeft = 0.05;
  }

  melee(): void {
    this.swing = 1;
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
    this.kick += (0 - this.kick) * k(0.06);
    this.swing = Math.max(0, this.swing - dt / 0.25);
    this.reloadBlend += ((pose.reloading ? 1 : 0) - this.reloadBlend) * k(0.08);
    this.lowerBlend += ((pose.throwArmed ? 1 : 0) - this.lowerBlend) * k(0.06);
    if (pose.grounded) this.bobPhase += dt * pose.speed * 2.2;
    const bob = pose.grounded ? Math.min(1, pose.speed / 5.5) : 0;

    const h = this.holder;
    h.position.copy(BASE);
    h.position.x += Math.sin(this.bobPhase) * 0.012 * bob;
    h.position.y += -Math.abs(Math.cos(this.bobPhase)) * 0.012 * bob;
    h.position.z += this.kick * 0.05;
    h.position.y -= pose.equipFrac * 0.3 + this.reloadBlend * 0.12 + this.lowerBlend * 0.25;
    h.rotation.set(this.kick * 0.12 - this.reloadBlend * 0.3, 0.06 + this.swing * -1.2 * Math.sin(this.swing * Math.PI), this.reloadBlend * 0.45);
    h.visible = pose.visible && !pose.scoped;

    this.flashLeft -= dt;
    this.flash.visible = this.flashLeft > 0 && h.visible;
  }
}
