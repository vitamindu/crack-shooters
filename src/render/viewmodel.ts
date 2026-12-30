/** 1인칭 무기 장면: 월드와 따로 그려 벽에 파묻히지 않게 한다. 반동·재장전·교체·걷기 흔들림·폭탄 설치 동작 */
import * as THREE from 'three';
import { AnchorHands } from './anchor-hands';
import { equippedSkinFor, WEAPON_SKINS, type EquippedSkins, type SkinId, type SkinMuzzleStyle } from '../data/skins';
import { WEAPONS, type WeaponId } from '../data/weapons';
import type { PlayerState } from '../game/player';
import { currentWeapon, type Loadout } from '../game/weapons';
import { buildBombViewModel, buildCasing, buildViewModel, type GunRig } from './models/weapons';
import { SEAL_AT } from './models/ult-weapons';
import type { KarambitRig } from './models/karambit';

const BASE = new THREE.Vector3(0.2, -0.2, -0.62);
const ADS_BASE = new THREE.Vector3(0, -0.092, -0.41);
const BOMB_BASE = new THREE.Vector3(0, -0.17, -0.5);
/**
 * 칼바람 칼날이 화면 둘레에 뜨는 자리: 가로·세로는 화면 반폭·반높이에 대한 비율, 기울기는 끝이 화면 안쪽을 보게.
 * 뒤에서부터 던져지므로 남은 것이 되도록 고르게 남는 순서다. 가운데(조준하는 곳)와 지도·점수판 자리, 아래쪽 두 손 자리는 비운다
 */
const BLADE_RING = [[-0.37, 0.6], [0.37, 0.6], [-0.76, -0.3], [0.61, 0.14], [-0.6, 0.1]] as const;
const BLADE_DEPTH = 0.62;
const FORWARD = new THREE.Vector3(0, 0, -1);
/** 모델 크기 배율(화면 전용) */
const SCALE = 0.75;
/**
 * 어둠 카람빗 꺼내기(사용자가 시제품 4차로 고름): 손이 올라오는 동안 칼이 집게손가락(고리)을 축으로
 * 화면에서 보아 시계 방향으로 한 바퀴(점점 느려짐), 끝에 손가락을 쥐며 낚아챈다. 시간은 꺼낸 뒤부터(초)
 */
const KARAMBIT_DRAW = { spinStart: 0.05, spinEnd: 0.6, settle: 0.2 };
/** 카람빗은 조금 더 높고 가깝게 든다(BASE에 더함) */
const KARAMBIT_OFFSET = new THREE.Vector3(-0.01, 0.06, 0.12);
/** 카람빗을 들 때 빈 왼손 자리(카메라 좌표) */
const KARAMBIT_LEFT = new THREE.Vector3(-0.215, -0.15, -0.46);
/** 무기 교체(§H1-6): 꺼내는 시간 앞부분은 이전 총을 내리고, 나머지에 새 총을 올린다 */
const SWAP_SPLIT = 0.35;
/** 탄피: 개수(돌려 쓰기)·수명·중력(카메라 좌표) */
const CASINGS = 12;
const CASING_LIFE = 0.55;
const CASING_GRAVITY = 5.5;
/** 볼트액션(쏜 뒤 지연·들어올림·당김·밀기·내림), 펌프(지연·당김·밀기) 시간 */
const BOLT_STEPS = [0.18, 0.08, 0.12, 0.12, 0.08] as const;
const PUMP_STEPS = [0.1, 0.13, 0.13] as const;

interface Casing {
  mesh: THREE.Mesh;
  left: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
}

/** 0..1 구간 진행(경계 밖은 0 또는 1) */
function span(t: number, a: number, b: number): number {
  return Math.min(1, Math.max(0, (t - a) / (b - a)));
}

/** a..b 사이에서 0→1→0 */
function bump(t: number, a: number, b: number): number {
  const u = span(t, a, b);
  return u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0;
}

const flashTexCache = new Map<SkinMuzzleStyle, THREE.Texture>();
function flashTexture(style: SkinMuzzleStyle): THREE.Texture {
  const cached = flashTexCache.get(style);
  if (cached) return cached;
  const c = document.createElement('canvas');
  const size = style === 'neon_punk' ? 128 : style === 'milicon' || style === 'prime' ? 96 : 64;
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const half = size / 2;
  if (style === 'prime') {
    // 프라임: 골드-화이트 코어 + 바이올렛 에너지 4방 레이저 스파크
    const outer = g.createRadialGradient(half, half, 0, half, half, half);
    outer.addColorStop(0, 'rgba(255,255,255,1)');
    outer.addColorStop(0.24, 'rgba(255,226,132,0.95)');
    outer.addColorStop(0.55, 'rgba(138,112,255,0.72)');
    outer.addColorStop(1, 'rgba(90,62,210,0)');
    g.fillStyle = outer;
    g.fillRect(0, 0, size, size);

    g.save();
    g.translate(half, half);
    for (const angle of [0, Math.PI / 2, Math.PI / 4, (Math.PI * 3) / 4]) {
      const major = angle === 0 || angle === Math.PI / 2;
      const len = half * (major ? 0.94 : 0.66);
      const w = major ? 5 : 3.5;
      g.save();
      g.rotate(angle);
      g.fillStyle = major ? 'rgba(255, 224, 128, 0.94)' : 'rgba(166, 146, 255, 0.88)';
      g.beginPath();
      g.moveTo(-len, 0);
      g.lineTo(0, -w);
      g.lineTo(len, 0);
      g.lineTo(0, w);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.restore();
  } else if (style === 'milicon') {
    // 소음기용 절제된 크림슨-주황 전술 스파크 화염
    const outer = g.createRadialGradient(half, half, 0, half, half, half);
    outer.addColorStop(0, 'rgba(255,250,235,1)');
    outer.addColorStop(0.26, 'rgba(255,155,70,0.92)');
    outer.addColorStop(0.58, 'rgba(220,38,62,0.72)');
    outer.addColorStop(1, 'rgba(180,20,40,0)');
    g.fillStyle = outer;
    g.fillRect(0, 0, size, size);

    g.save();
    g.translate(half, half);
    for (const angle of [0, Math.PI / 2, Math.PI / 4, (Math.PI * 3) / 4]) {
      const major = angle === 0 || angle === Math.PI / 2;
      const len = half * (major ? 0.88 : 0.62);
      const w = major ? 5.5 : 4;
      g.save();
      g.rotate(angle);
      g.fillStyle = major ? 'rgba(255, 84, 96, 0.9)' : 'rgba(255, 190, 110, 0.85)';
      g.beginPath();
      g.moveTo(-len, 0);
      g.lineTo(0, -w);
      g.lineTo(len, 0);
      g.lineTo(0, w);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.restore();
  } else if (style === 'neon_punk') {
    // 외곽 마젠타 네온 글로우
    const outer = g.createRadialGradient(half, half, 0, half, half, half);
    outer.addColorStop(0, 'rgba(255,255,255,1)');
    outer.addColorStop(0.22, 'rgba(72,248,255,0.95)');
    outer.addColorStop(0.52, 'rgba(244,44,214,0.75)');
    outer.addColorStop(1, 'rgba(217,38,196,0)');
    g.fillStyle = outer;
    g.fillRect(0, 0, size, size);

    // 4각 사이버 스타 플레어(시안·마젠타 교차)
    g.save();
    g.translate(half, half);
    const rays = [
      { angle: 0, len: half * 0.96, w: 9, color: 'rgba(255, 62, 224, 0.92)' },
      { angle: Math.PI / 2, len: half * 0.96, w: 9, color: 'rgba(255, 62, 224, 0.92)' },
      { angle: Math.PI / 4, len: half * 0.72, w: 7, color: 'rgba(56, 246, 255, 0.92)' },
      { angle: (Math.PI * 3) / 4, len: half * 0.72, w: 7, color: 'rgba(56, 246, 255, 0.92)' },
    ];
    for (const r of rays) {
      g.save();
      g.rotate(r.angle);
      g.fillStyle = r.color;
      g.beginPath();
      g.moveTo(-r.len, 0);
      g.lineTo(0, -r.w);
      g.lineTo(r.len, 0);
      g.lineTo(0, r.w);
      g.closePath();
      g.fill();
      g.restore();
    }
    // 중심 화이트-골드 코어
    const core = g.createRadialGradient(0, 0, 0, 0, 0, 18);
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(0.6, 'rgba(255,232,140,0.85)');
    core.addColorStop(1, 'rgba(255,232,140,0)');
    g.fillStyle = core;
    g.beginPath();
    g.arc(0, 0, 18, 0, Math.PI * 2);
    g.fill();
    g.restore();
  } else {
    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(150,200,255,0.9)');
    grad.addColorStop(1, 'rgba(59,130,246,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  flashTexCache.set(style, tex);
  return tex;
}

export interface ViewModelPose {
  weapon: WeaponId;
  skin?: SkinId;
  reloading: boolean;
  /** 꺼내는 중 남은 비율 0..1 */
  equipFrac: number;
  /** 수평 속도(m/s), 걷기 흔들림용 */
  speed: number;
  grounded: boolean;
  /** 저격 원형 스코프 등 총기를 숨기는 줌 */
  scoped: boolean;
  /** 소총 ADS: 총기를 중앙으로 끌어올려 조준 */
  ads?: boolean;
  visible: boolean;
  /** LEE(§P P-8): 앵커를 든 중 / 튕겨 이동하기까지 남은 시간(초) */
  anchorHeld?: boolean;
  anchorSnap?: number;
  /** GANGDU(§P P-7): 대쉬하는 중 */
  dashing?: boolean;
  /** DR. WOO(§P P-10): 화염병을 든 중 / 이미 던졌는가 */
  trapHeld?: boolean;
  molotovHeld?: boolean;
  molotovThrown?: boolean;
  /** MR. PIG(§P-1): 파동을 쏠 준비 중 */
  riftHeld?: boolean;
  /** 남은 탄(칼바람은 남은 칼날만 보인다) */
  rounds?: number;
  /** 폭탄 설치 진행률(0..1). 설치 중이 아니면 null */
  plantingProgress?: number | null;
  /** 폭탄을 손에 들고 있다(컴퓨터 조작의 4, §F-3). 설치도 든 자세에서 이어진다 */
  bombOut?: boolean;
  /** 재장전 진행(0..1, 한 발씩 넣는 총은 한 발마다 0→1) */
  reloadProgress?: number;
  /** 탄창이 빈 채로 재장전(끝에 노리쇠를 당긴다) */
  reloadEmpty?: boolean;
  /** 한 발씩 넣는 재장전 */
  reloadPerShell?: boolean;
}

export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 16 / 10, 0.01, 10);
  private holder = new THREE.Group();
  private bombHolder = new THREE.Group();
  private bombModel: THREE.Group | null = null;
  /** 폭탄을 들어 올린 정도(0 아래, 1 다 듦. 설치 전에는 앞이 보이게 조금 낮게) */
  private bombLift = 0;
  private models = new Map<string, THREE.Group>();
  private currentKey: string | null = null;
  /** 지금 손에 보이는 무기(교체 중 내리는 동안은 이전 무기) */
  private currentWeapon: WeaponId | null = null;
  private flash: THREE.Sprite;
  private flashStyle: SkinMuzzleStyle = 'default';
  private flashLeft = 0;
  private kick = 0;
  private kickTarget = 0;
  /** 휘두르기 진행(0이면 쉬는 중, 0→1로 진행) */
  private swing = 0;
  private swingSide = -1;
  private reloadBlend = 0;
  private lowerBlend = 0;
  /** 앵커 손동작이 끝난 뒤 총이 다시 올라오는 시간 */
  private lowered = 0;
  private adsBlend = 0;
  private spare: THREE.Group | null = null;
  private readonly anchorHands = new AnchorHands(SCALE);
  private bobPhase = 0;
  /** 연사·권총: 노리쇠·슬라이드가 뒤로 간 정도(1→0) */
  private boltKick = 0;
  /** 지금 무기를 꺼낸 뒤 지난 시간(초, 카람빗 돌리기용) */
  private drawT = 0;
  /** 볼트·펌프: 쏜 뒤 지난 시간(-1이면 쉬는 중) */
  private cycleT = -1;
  private cycleEjected = true;
  private orbitT = 0;
  /** 칼바람: 손마다 던진 뒤 지난 시간(초), 지난 프레임에 남아 있던 칼날 수 */
  private readonly flick = { left: 9, right: 9 };
  private bladesShown = 0;
  private dashTilt = 0;
  private readonly bladeDir = new THREE.Vector3();
  private casings: Casing[] = [];
  private casingNext = 0;
  private shellCasings: Casing[] = [];
  private shellNext = 0;
  private tmp = new THREE.Vector3();
  private leftM = new THREE.Matrix4();

  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xdfeeff, 0x7c6248, 1.35));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.0);
    key.position.set(1.5, 2.4, 1.4);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9bc8ff, 0.9);
    rim.position.set(-1.8, 1.0, -1.5);
    this.scene.add(rim);
    this.holder.scale.setScalar(SCALE);
    this.bombHolder.scale.setScalar(SCALE);
    this.bombHolder.visible = false;
    this.camera.add(this.holder, this.bombHolder, this.anchorHands.group);
    this.scene.add(this.camera);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTexture('default'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.scale.set(0.16, 0.16, 1);
    this.flash.visible = false;
    for (let i = 0; i < CASINGS; i++) {
      for (const shell of [false, true]) {
        const mesh = buildCasing(shell);
        mesh.visible = false;
        mesh.frustumCulled = false;
        this.camera.add(mesh);
        (shell ? this.shellCasings : this.casings).push({ mesh, left: 0, vx: 0, vy: 0, vz: 0, spin: 0 });
      }
    }
  }

  private shown(): THREE.Group | undefined {
    return this.currentKey ? this.models.get(this.currentKey) : undefined;
  }

  private rig(): GunRig | null {
    return (this.shown()?.userData.rig as GunRig | undefined) ?? null;
  }

  private partOf(name: string): THREE.Object3D | undefined {
    return this.shown()?.getObjectByName(name);
  }

  /** 배출구에서 탄피를 오른쪽 위로 튕긴다(카메라 좌표) */
  private eject(): void {
    const rig = this.rig();
    const at = this.partOf('eject');
    if (!rig || !at || !this.holder.visible) return;
    const pool = rig.shell ? this.shellCasings : this.casings;
    const i = rig.shell ? this.shellNext++ % CASINGS : this.casingNext++ % CASINGS;
    const c = pool[i]!;
    this.camera.updateMatrixWorld(true);
    at.getWorldPosition(this.tmp);
    this.camera.worldToLocal(this.tmp);
    c.mesh.position.copy(this.tmp);
    c.mesh.rotation.set(Math.random() * 3, 0, Math.PI / 2);
    c.mesh.scale.setScalar(SCALE);
    c.mesh.visible = true;
    c.left = CASING_LIFE;
    c.vx = 0.7 + Math.random() * 0.5;
    c.vy = 0.8 + Math.random() * 0.5;
    c.vz = 0.15 + Math.random() * 0.25;
    c.spin = 14 + Math.random() * 10;
  }

  private stepCasings(dt: number): void {
    for (const c of [...this.casings, ...this.shellCasings]) {
      if (c.left <= 0) continue;
      c.left -= dt;
      c.vy -= CASING_GRAVITY * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.spin * dt;
      if (c.left <= 0) c.mesh.visible = false;
    }
  }

  private ensureBomb(): THREE.Group {
    if (!this.bombModel) {
      this.bombModel = buildBombViewModel();
      this.bombHolder.add(this.bombModel);
    }
    return this.bombModel;
  }

  private model(id: WeaponId, skin: SkinId = 'default'): THREE.Group {
    const key = `${id}:${skin}`;
    let m = this.models.get(key);
    if (!m) {
      m = buildViewModel(id, WEAPONS[id].cls, skin);
      this.models.set(key, m);
    }
    return m;
  }

  /**
   * 모든 무기·폭탄 모델을 미리 만들어 숨겨 둔다(셰이더를 경기 시작 때 한꺼번에 만들려고).
   * 처음 줍거나 사거나 폭탄을 들 때 화면이 멈추지 않게 한다.
   */
  prepareAll(equipped?: EquippedSkins): void {
    // 숨기면 셰이더 미리 만들기(compile)가 건너뛴다: 보이게 두되 카메라 뒤 멀리 둔다
    this.releaseSpares();
    const spare = new THREE.Group();
    this.spare = spare;
    spare.position.set(0, 0, 8);
    spare.scale.setScalar(SCALE);
    this.camera.add(spare);
    for (const id of Object.keys(WEAPONS) as WeaponId[]) {
      const skin = equipped ? equippedSkinFor(equipped, id).id : 'default';
      const m = this.model(id, skin);
      if (!m.parent) spare.add(m);
    }
    this.ensureBomb();
    this.anchorHands.warm(true);
  }

  /** 미리 만들기가 끝나면 안 쓰는 총을 장면에서 뺀다(두면 안 보여도 매 프레임 자세를 계산한다). 모델과 셰이더는 남아 있다 */
  releaseSpares(): void {
    this.anchorHands.warm(false);
    this.spare?.removeFromParent();
    this.spare?.clear();
    this.spare = null;
  }

  fire(): void {
    this.kickTarget = 1;
    if (!this.partOf('orbit')) this.flashLeft = this.flashStyle === 'neon_punk' ? 0.065 : 0.05;
    (this.flash.material as THREE.SpriteMaterial).rotation = Math.random() * Math.PI * 2;
    const rig = this.rig();
    if (!rig) return;
    if (rig.cycle === 'auto' || rig.cycle === 'slide') {
      this.boltKick = 1;
      this.eject();
    } else if (rig.cycle === 'bolt' || rig.cycle === 'pump') {
      this.cycleT = 0;
      this.cycleEjected = false;
    }
  }

  melee(): void {
    // 오른쪽→왼쪽, 왼쪽→오른쪽을 번갈아 휘두른다
    this.swingSide = -this.swingSide;
    this.swing = 1e-6;
  }

  /** 총구의 월드 위치(예광 시작점): 월드 카메라 기준으로 환산. 칼바람이면 이번에 던진 것 중 nth번째 칼날 자리 */
  muzzleWorld(worldCamera: THREE.Camera, out: THREE.Vector3, nth = 0): THREE.Vector3 {
    const left = this.partOf('orbit')?.children.filter((b) => b.visible) ?? [];
    const m = left[left.length - 1 - nth] ?? this.partOf('muzzle');
    if (!m) return out.copy(worldCamera.position);
    this.camera.updateMatrixWorld(true);
    m.getWorldPosition(out);
    // 무기 카메라 기준 → 월드 카메라 기준(같은 위치·회전을 쓴다)
    out.applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(worldCamera.matrixWorld);
    return out;
  }

  update(pose: ViewModelPose, worldCamera: THREE.Camera, aspect: number, dt: number): void {
    // 교체(§H1-6): 꺼내는 시간 앞부분은 이전 총을 내리고, 그다음 새 총으로 바꿔 올린다(스킨만 바뀌면 바로)
    const skin: SkinId = pose.skin ?? 'default';
    const key = `${pose.weapon}:${skin}`;
    // 앵커를 들거나 튕기는 동안은 총을 아래로 내려 둔다(꺼내는 동작 대신)
    const handsOff = pose.visible && ((pose.anchorHeld ?? false) || (pose.trapHeld ?? false) || (pose.riftHeld ?? false) || (pose.molotovHeld ?? false) || (pose.anchorSnap ?? 0) > 0 || this.anchorHands.busy);
    if (handsOff) this.lowered = 0.3;
    else this.lowered = Math.max(0, this.lowered - dt);
    const sameGun = this.currentWeapon === pose.weapon;
    const e = this.lowered > 0 && sameGun ? 0 : pose.equipFrac;
    const lowering = key !== this.currentKey && this.currentWeapon !== pose.weapon && this.currentKey !== null && pose.visible && e > 1 - SWAP_SPLIT;
    if (key !== this.currentKey && !lowering) {
      if (this.currentKey) {
        const prev = this.models.get(this.currentKey);
        if (prev) this.holder.remove(prev);
      }
      this.currentKey = key;
      this.currentWeapon = pose.weapon;
      const m = this.model(pose.weapon, skin);
      this.holder.add(m);
      m.getObjectByName('muzzle')?.add(this.flash);
      this.cycleT = -1;
      this.boltKick = 0;
      this.drawT = 0;
    }
    this.drawT += dt;
    // 내리는 정도(0..1): 이전 총은 앞부분 동안 내려가고, 새 총은 나머지 동안 올라온다
    const down = lowering ? span(1 - e, 0, SWAP_SPLIT) : span(e, 0, 1 - SWAP_SPLIT);
    const downS = smooth(down);
    const muzzleStyle = WEAPON_SKINS[skin].muzzleStyle;
    if (muzzleStyle !== this.flashStyle) {
      this.flashStyle = muzzleStyle;
      const mat = this.flash.material as THREE.SpriteMaterial;
      mat.map = flashTexture(muzzleStyle);
      mat.needsUpdate = true;
      const s = muzzleStyle === 'neon_punk' ? 0.25 : 0.16;
      this.flash.scale.set(s, s, 1);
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
    const bombOut = pose.visible && (pose.bombOut ?? false);
    const planting = bombOut || (pose.plantingProgress !== undefined && pose.plantingProgress !== null && pose.visible);
    this.reloadBlend += ((pose.reloading ? 1 : 0) - this.reloadBlend) * k(0.08);
    this.lowerBlend += ((planting || handsOff ? 1 : 0) - this.lowerBlend) * k(0.06);
    this.adsBlend += ((pose.ads && !pose.reloading && !planting ? 1 : 0) - this.adsBlend) * k(0.055);
    if (pose.grounded) this.bobPhase += dt * pose.speed * 2.2;
    const bob = (pose.grounded ? Math.min(1, pose.speed / 5.5) : 0) * (1 - this.adsBlend * 0.65);

    const h = this.holder;
    h.position.copy(BASE).lerp(ADS_BASE, this.adsBlend);
    h.position.x += Math.sin(this.bobPhase) * 0.012 * bob;
    h.position.y += -Math.abs(Math.cos(this.bobPhase)) * 0.012 * bob;
    h.position.z += this.kick * (0.05 - 0.02 * this.adsBlend);
    h.position.x += sw.x;
    h.position.y += sw.y;
    h.position.z += sw.z;
    h.position.y -= downS * 0.3 + this.reloadBlend * 0.12 + this.lowerBlend * (this.lowered > 0 ? 0.4 : 0.25);
    h.rotation.set(
      this.kick * (0.12 - 0.05 * this.adsBlend) - this.reloadBlend * 0.3 + sw.rx - downS * 0.55,
      0.06 * (1 - this.adsBlend) + sw.ry,
      this.reloadBlend * 0.45 + sw.rz + downS * 0.25,
    );
    // 대쉬: 왼손이 바람을 가르는 동안 든 것은 오른쪽으로 기울인다
    this.anchorHands.updateDash(pose.visible && (pose.dashing ?? false), dt);
    this.dashTilt += ((this.anchorHands.dashing ? 1 : 0) - this.dashTilt) * k(0.05);
    h.position.x += this.dashTilt * 0.035;
    h.position.y -= this.dashTilt * 0.03;
    h.rotation.z -= this.dashTilt * 0.28;
    const kr = this.shown()?.userData.karambit as KarambitRig | undefined;
    if (kr) this.animateKarambit(kr, lowering, dt);
    this.animateParts(pose, lowering ? 0 : down, dt);
    h.visible = pose.visible && !pose.scoped && !planting;

    if (planting) {
      const bm = this.ensureBomb();
      // 이미 들고 있으면 들어 올리는 앞부분(0.14)은 건너뛴다
      const pp = plantPose(bombOut ? Math.max(0.14, pose.plantingProgress ?? 0) : pose.plantingProgress!);
      this.bombLift = bombOut ? this.bombLift + ((pose.plantingProgress == null ? 0.72 : 1) - this.bombLift) * k(0.07) : 1;
      this.bombHolder.visible = true;
      this.bombHolder.position.set(BOMB_BASE.x + pp.x, BOMB_BASE.y + pp.y - 0.28 * (1 - this.bombLift) - Math.abs(Math.cos(this.bobPhase)) * 0.008 * bob, BOMB_BASE.z + pp.z);
      this.bombHolder.rotation.set(pp.rx, 0, pp.rz);
      const rh = bm.getObjectByName('bombRightHand');
      if (rh) {
        rh.position.set(pp.handX, pp.handY, pp.handZ);
        rh.rotation.x = pp.handRx;
      }
      const led = bm.getObjectByName('bombLed') as THREE.Mesh | undefined;
      if (led && led.material instanceof THREE.MeshStandardMaterial) {
        led.material.emissive.setHex(pp.ledOn ? 0xff2222 : 0x330505);
        led.material.color.setHex(pp.ledOn ? 0xff4444 : 0x771818);
      }
    } else {
      this.bombHolder.visible = false;
      this.bombLift = 0;
    }

    this.anchorHands.update(!pose.visible ? null : pose.anchorHeld ? 'anchor' : pose.trapHeld ? 'trap' : pose.riftHeld ? 'rift' : null, pose.visible ? (pose.anchorSnap ?? 0) : 0, Math.sin(this.bobPhase) * 0.01 * bob, dt);
    this.anchorHands.updateBottle(pose.visible && (pose.molotovHeld ?? false), pose.visible && (pose.molotovThrown ?? false), Math.sin(this.bobPhase) * 0.01 * bob, dt);

    this.flashLeft -= dt;
    this.flash.visible = this.flashLeft > 0 && h.visible;
    this.stepCasings(dt);
  }

  /** 어둠 카람빗: 자리, 꺼낼 때 시계 방향 한 바퀴·손가락 펴기·낚아채기, 연기 */
  private animateKarambit(kr: KarambitRig, lowering: boolean, dt: number): void {
    const h = this.holder;
    h.position.add(KARAMBIT_OFFSET);
    const t = lowering ? 9 : this.drawT;
    const su = Math.min(1, Math.max(0, (t - KARAMBIT_DRAW.spinStart) / (KARAMBIT_DRAW.spinEnd - KARAMBIT_DRAW.spinStart)));
    const spinning = su > 0 && su < 1;
    const ct = t - KARAMBIT_DRAW.spinEnd;
    const catchK = ct > 0 ? Math.sin(Math.min(1, ct / KARAMBIT_DRAW.settle) * Math.PI) * Math.exp(-ct / 0.12) : 0;
    const flick = spinning ? Math.sin(Math.PI * Math.min(1, su * 2)) * 0.1 : 0;
    h.position.y -= catchK * 0.012;
    h.rotation.x += flick - catchK * 0.06;
    h.rotation.z += flick * 0.5;
    kr.spin.rotation.x = (1 - Math.pow(1 - su, 3)) * Math.PI * 2 + catchK * 0.3;
    kr.setGrip(1 - (spinning ? Math.min(1, su * 10, (1 - su) * 8) : 0));
    kr.animate(dt, this.camera);
    if (kr.left) {
      kr.left.visible = !this.anchorHands.dashing;
      // 왼손은 휘두르는 칼을 따라가지 않게 카메라 자리에 둔다. 꺼낼 때 아래에서 올라온다
      const up = lowering ? 0 : smooth(t / 0.35);
      this.leftM.makeScale(SCALE, SCALE, SCALE).setPosition(
        KARAMBIT_LEFT.x - Math.sin(this.bobPhase) * 0.008, KARAMBIT_LEFT.y - (1 - up) * 0.25 - this.lowerBlend * 0.25 + catchK * 0.006, KARAMBIT_LEFT.z,
      );
      h.updateMatrix();
      kr.left.matrix.copy(h.matrix).invert().multiply(this.leftM);
      kr.left.matrixWorldNeedsUpdate = true;
    }
  }

  /** 움직이는 부품(§H1-6): 노리쇠·슬라이드·펌프, 탄창, 왼팔, 칼날 */
  private animateParts(pose: ViewModelPose, raise: number, dt: number): void {
    const rig = this.rig();
    if (!rig) return;
    const bolt = this.partOf('bolt');
    const mag = this.partOf('mag');
    const left = this.partOf('leftArm');
    const blade = this.partOf('blade');
    const r = pose.reloading ? pose.reloadProgress ?? 0 : 0;

    // 칼바람: 칼날이 화면 둘레를 감싸고 떠다닌다. 꺼낼 때 손에서 퍼져 나가고, 던지면 앞으로 튄다
    const orbit = this.partOf('orbit');
    if (orbit) {
      this.orbitT += dt;
      const open = 1 - smooth(raise);
      const t = this.orbitT;
      // 손과 함께 흔들리지 않게 카메라 자리에 둔다
      this.holder.updateMatrix();
      orbit.matrixAutoUpdate = false;
      orbit.matrix.copy(this.holder.matrix).invert();
      orbit.matrixWorldNeedsUpdate = true;
      const halfH = Math.tan((this.camera.fov * Math.PI) / 360) * BLADE_DEPTH;
      orbit.children.forEach((b, i) => {
        const [rx, ry] = BLADE_RING[i]!;
        const sway = Math.sin(t * 1.7 + i * 1.3);
        const x = rx * halfH * this.camera.aspect * (1 + 0.02 * Math.cos(t * 1.1 + i));
        const y = ry * halfH + sway * 0.008;
        b.visible = i < (pose.rounds ?? 5);
        b.position.set(BASE.x + (x - BASE.x) * open, BASE.y + (y - BASE.y) * open - (1 - open) * 0.1, -BLADE_DEPTH - this.kick * 0.12);
        // 끝은 앞을 보며 화면 가운데로 모이고, 면이 보이게 조금 돌아 있다
        this.tmp.set(-x, -y, 0).normalize();
        this.bladeDir.set(this.tmp.x * 0.62, this.tmp.y * 0.62, -0.78).normalize();
        b.quaternion.setFromUnitVectors(FORWARD, this.bladeDir);
        b.rotateZ(Math.atan2(y, x) + Math.PI / 2 + sway * 0.12 + (1 - open) * 7);
        b.scale.setScalar(0.74);
      });
    }
    // 칼바람 손: 칼날이 빠진 쪽 손이 두 손가락을 앞으로 뻗는다(왼쪽·오른쪽이 번갈아). 한꺼번에 던지면 양손
    if (orbit) {
      const rounds = pose.rounds ?? 5;
      const gone = this.bladesShown - rounds;
      this.bladesShown = rounds;
      const leftBlade = (BLADE_RING[rounds]?.[0] ?? 0) < 0;
      if (gone > 1 || (gone === 1 && leftBlade)) this.flick.left = 0;
      if (gone > 1 || (gone === 1 && !leftBlade)) this.flick.right = 0;
      for (const side of ['left', 'right'] as const) {
        const t = (this.flick[side] += dt);
        const seal = this.partOf(side === 'left' ? 'sealL' : 'sealR')!;
        const out = smooth(t / 0.07) * (1 - smooth((t - 0.12) / 0.26));
        const [x, y, z] = SEAL_AT[side];
        const s = side === 'left' ? -1 : 1;
        seal.visible = side === 'right' || !this.anchorHands.dashing;
        seal.rotation.set(-out * 0.78, 0, out * 0.18 * s);
        seal.position.set(x - out * 0.05 * s, y + out * 0.035, z - out * 0.13);
      }
    }
    // 칼: 꺼내며 손잡이 축으로 한 바퀴
    if (blade) blade.rotation.x = -smooth(raise) * Math.PI * 2;

    // 쏠 때: 연사·권총은 바로 뒤로 튀었다 돌아오고, 볼트·펌프는 쏜 뒤 손으로 당긴다
    let boltZ = 0;
    let boltRot = 0;
    this.boltKick = Math.max(0, this.boltKick - dt / 0.07);
    if (rig.cycle === 'auto' || rig.cycle === 'slide') boltZ = rig.travel * this.boltKick;
    let cycleLeft = 0;
    if (this.cycleT >= 0) {
      this.cycleT += dt;
      const steps: readonly number[] = rig.cycle === 'bolt' ? BOLT_STEPS : PUMP_STEPS;
      let t = this.cycleT;
      const ph: number[] = [];
      for (const d of steps) {
        ph.push(Math.min(1, Math.max(0, t / d)));
        t -= d;
      }
      if (rig.cycle === 'bolt') {
        const up = ph[1]! - ph[4]!;
        const back = ph[2]! - ph[3]!;
        boltRot = -1.1 * smooth(up);
        boltZ = rig.travel * smooth(back);
        if (!this.cycleEjected && ph[2]! >= 1) {
          this.cycleEjected = true;
          this.eject();
        }
        cycleLeft = up;
      } else {
        const back = ph[1]! - ph[2]!;
        boltZ = rig.travel * smooth(back);
        if (!this.cycleEjected && ph[1]! >= 1) {
          this.cycleEjected = true;
          this.eject();
        }
        cycleLeft = back;
      }
      if (t > 0) this.cycleT = -1;
    }

    // 재장전: 탄창 빼기 → 아래서 새 탄창 교체 → 새 탄창 끼우기(찰칵 반동) → (비었으면) 노리쇠 당기기
    let magY = 0;
    let magZ = 0;
    let magVisible = true;
    let handGrip = 0;
    let seatBump = 0;
    const reach = new THREE.Vector3();
    if (pose.reloading && pose.reloadPerShell) {
      const k = bump(r, 0.05, 0.95);
      reach.set(0.012, -0.045, 0.2).multiplyScalar(k);
      handGrip = k;
      seatBump = bump(r, 0.45, 0.72) * 0.7;
    } else if (pose.reloading) {
      const out = smooth(span(r, 0.12, 0.38));
      const inn = smooth(span(r, 0.5, 0.78));
      const drop = out * (1 - inn);
      magY = -0.34 * drop;
      magZ = 0.045 * drop;
      // 빈 탄창을 내린 뒤 화면 아래에서 새 탄창으로 바꿔 쥐는 구간
      magVisible = !(r > 0.4 && r < 0.48);
      handGrip = smooth(span(r, 0.04, 0.16)) * (1 - smooth(span(r, 0.8, 0.95)));
      if (rig.cycle === 'slide') reach.set(0.024, -0.052, 0.012).multiplyScalar(handGrip);
      else reach.set(0.012, -0.055, 0.135).multiplyScalar(handGrip);
      reach.y += magY;
      reach.z += magZ;
      // 새 탄창이 찰칵 결합되는 순간 총기가 위로 톡 튀는 타격감
      seatBump = bump(r, 0.74, 0.86);
      if (pose.reloadEmpty) {
        const pull = bump(r, 0.8, 0.96);
        if (rig.cycle === 'bolt') {
          boltRot = -1.1 * Math.min(1, pull * 1.6);
          boltZ = rig.travel * pull;
        } else boltZ = Math.max(boltZ, rig.travel * 1.4 * pull);
      }
    }
    if (bolt) {
      const rest = bolt.userData.rest as THREE.Vector3;
      bolt.position.set(rest.x, rest.y, rest.z + boltZ);
      bolt.rotation.z = boltRot;
    }
    if (mag) {
      const rest = mag.userData.rest as THREE.Vector3;
      mag.visible = magVisible;
      mag.position.set(rest.x, rest.y + magY, rest.z + magZ);
      mag.rotation.x = magY * 0.75;
    }
    if (left) {
      left.visible = !this.anchorHands.dashing;
      const rest = left.userData.rest as THREE.Vector3;
      left.position.set(rest.x + reach.x, rest.y + reach.y, rest.z + reach.z);
      left.rotation.set(magY * 0.45, 0, -handGrip * 0.16);
    }
    // 탄창 결합 찰칵 반동 및 볼트 당김 비틀림
    this.holder.position.y += seatBump * 0.022;
    this.holder.rotation.x += seatBump * 0.07;
    this.holder.rotation.z += cycleLeft * 0.12;
  }
}

const SWING_TIME = 0.34;

function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

export interface PlantMotionPose {
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  handX: number;
  handY: number;
  handZ: number;
  handRx: number;
  ledOn: boolean;
}

/** 키패드 입력 순서(좌/중/우 × 상/하) */
const KEY_TAPS: readonly [number, number][] = [
  [-0.07, 0.0],
  [-0.03, 0.025],
  [-0.08, 0.045],
  [-0.04, 0.0],
  [-0.01, 0.028],
  [-0.06, 0.042],
  [-0.02, 0.01],
  [-0.05, 0.03],
];

/**
 * 폭탄 설치 모션(progress: 0→1).
 * 0.00~0.14: 아래에서 들어 올림 / 0.14~0.84: 키패드 8회 타이핑 / 0.84~1.00: 바닥으로 내려놓기.
 */
export function plantPose(progress: number): PlantMotionPose {
  const u = Math.min(1, Math.max(0, progress));
  if (u < 0.14) {
    const t = smooth(u / 0.14);
    return {
      x: 0,
      y: -0.28 * (1 - t),
      z: 0.08 * (1 - t),
      rx: -0.35 * (1 - t),
      rz: 0,
      handX: 0.02 * (1 - t),
      handY: 0.04 * (1 - t),
      handZ: 0.03 * (1 - t),
      handRx: 0,
      ledOn: false,
    };
  }
  if (u < 0.84) {
    const phase = ((u - 0.14) / 0.7) * KEY_TAPS.length;
    const idx = Math.min(KEY_TAPS.length - 1, Math.floor(phase));
    const local = phase - Math.floor(phase);
    const [kx, kz] = KEY_TAPS[idx]!;
    // 각 입력마다 톡 누르고 올라오는 포물선(0.35~0.65에서 최저점)
    const press = Math.sin(Math.min(1, Math.max(0, local)) * Math.PI);
    const tap = press * press;
    return {
      x: 0,
      y: -tap * 0.012,
      z: 0,
      rx: tap * 0.04,
      rz: Math.sin(phase * 0.8) * 0.02,
      handX: kx,
      handY: 0.018 - tap * 0.044,
      handZ: kz - tap * 0.014,
      handRx: tap * 0.18,
      ledOn: tap > 0.45,
    };
  }
  // 0.84~1.00: 설치 완료 직전 바닥 쪽으로 꾹 내려놓기
  const t = smooth((u - 0.84) / 0.16);
  return {
    x: 0,
    y: -0.26 * t,
    z: -0.14 * t,
    rx: -0.55 * t,
    rz: 0,
    handX: 0.04 * t,
    handY: -0.02 * t,
    handZ: 0.02 * t,
    handRx: -0.1 * t,
    ledOn: true,
  };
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

export interface ViewModelSource {
  p: Pick<PlayerState, 'alive' | 'vx' | 'vz' | 'grounded'> & Partial<Pick<PlayerState, 'anchorHeld' | 'trapHeld' | 'anchorSnap' | 'dashLeft' | 'molotovHeld' | 'skillUsed' | 'riftHeld'>>;
  loadout: Loadout;
  plantingProgress: number | null;
}

/**
 * 1인칭 뷰모델 포즈 결정: 본인이 살아 있으면 본인, 죽은 뒤 아군을 관전 중이면 아군의 무기와 손을 표시한다.
 * 관전할 아군도 없으면 숨긴다(탑뷰 관전).
 */
export function resolveViewModelPose(
  self: ViewModelSource,
  ally: ViewModelSource | null,
  equipped?: EquippedSkins,
): ViewModelPose {
  const isSelf = self.p.alive;
  const src = isSelf ? self : ally;
  const target = src ?? self;
  const w = currentWeapon(target.loadout);
  const def = WEAPONS[w.id];
  const scoped = target.loadout.scopeLevel > 0;
  const ads = scoped && def.scopeStyle === 'full';
  const skin: SkinId = isSelf && equipped ? equippedSkinFor(equipped, w.id).id : 'default';
  return {
    weapon: w.id,
    skin,
    reloading: w.reloading,
    equipFrac: def.equipTime > 0 ? target.loadout.equipLeft / def.equipTime : 0,
    speed: Math.hypot(target.p.vx, target.p.vz),
    grounded: target.p.grounded,
    scoped: scoped && !ads,
    ads,
    visible: src !== null,
    anchorHeld: isSelf && (self.p.anchorHeld ?? false),
    anchorSnap: isSelf ? (self.p.anchorSnap ?? 0) : 0,
    trapHeld: isSelf && (self.p.trapHeld ?? false),
    riftHeld: isSelf && (self.p.riftHeld ?? false),
    rounds: w.mag,
    dashing: isSelf && (self.p.dashLeft ?? 0) > 0,
    molotovHeld: isSelf && (self.p.molotovHeld ?? false),
    molotovThrown: isSelf && (self.p.skillUsed ?? false),
    plantingProgress: src ? src.plantingProgress : null,
    reloadProgress: w.reloading && def.reloadTime > 0 ? Math.min(1, Math.max(0, 1 - w.reloadLeft / def.reloadTime)) : 0,
    reloadEmpty: w.mag === 0,
    reloadPerShell: def.reloadPerShell,
  };
}

