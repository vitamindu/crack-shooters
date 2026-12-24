/**
 * 능력을 쓰는 1인칭 오른손(§P): LEE의 앵커 들기와 튕기기, DR. WOO의 화염병 들기와 던지기, GANGDU의 대쉬(왼손). 카메라에 붙는다.
 * 튕기는 동작: 올리기 → 엄지와 가운뎃손가락을 대고 있다가 snap초에 튕김 → 내리기
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AGENTS } from '../data/agents';
import { buildHeldAnchor } from './anchors-view';
import { buildHeldOrb } from './ult-view';
import { buildHeldTrap } from './traps-view';
import { anchorHoldHand, bottleHand, sealHand, snapHand } from './models/arms';
import { buildThrowableMesh } from './models/weapons';

const SNAP_AT = AGENTS.lee.anchor!.snap;
/** 튕긴 뒤 손이 머무는 시간과 내려가는 시간(초) */
const STAY = 0.14;
const DROP = 0.2;
const HOLD_POS = new THREE.Vector3(0.17, -0.2, -0.5);
const SNAP_POS = new THREE.Vector3(0.115, -0.085, -0.42);

const BOTTLE_POS = new THREE.Vector3(0.16, -0.12, -0.46);
/** 던지는 동작(초): 앞으로 뻗었다 내려간다 */
const THROW_TIME = 0.32;

/** 대쉬(초): 왼손 두 손가락으로 바람을 가르고 내려간다 */
const DASH_TIME = 0.48;

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** 끝으로 갈수록 가늘어지는 납작한 호(XY 평면) */
function windArc(r: number, len: number, w: number): THREE.BufferGeometry {
  const n = 18;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * len;
    const half = (w / 2) * Math.sin((i / n) * Math.PI) ** 0.6;
    for (const k of [r - half, r + half]) pos.push(Math.cos(a) * k, Math.sin(a) * k, 0);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export class AnchorHands {
  readonly group = new THREE.Group();
  private readonly hold = new THREE.Group();
  private readonly snap = new THREE.Group();
  private readonly anchor = buildHeldAnchor();
  private readonly trap = buildHeldTrap();
  private readonly orb = buildHeldOrb();
  private readonly spark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly setSnapped: (on: boolean) => void;
  private readonly bottle = new THREE.Group();
  private readonly flask = buildThrowableMesh('molotov', 0);
  private bottleUp = 0;
  private hadBottle = false;
  /** 던진 뒤 지난 시간(음수면 쉬는 중) */
  private throwT = -1;
  private readonly dash = new THREE.Group();
  private readonly wind: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private dashT = -1;
  private wasDashing = false;
  private raise = 0;
  /** 튕기기를 시작한 뒤 지난 시간(음수면 쉬는 중) */
  private snapT = -1;
  private t = 0;
  private warming = false;

  constructor(scale: number) {
    this.anchor.scale.setScalar(0.3);
    this.anchor.position.set(0, 0.012, 0);
    this.trap.scale.setScalar(0.42);
    // 줄이 나오는 쪽을 위로 해서 손바닥에 얹는다
    this.trap.rotation.x = -Math.PI / 2 + 0.25;
    this.trap.position.set(0, 0.022, 0);
    this.orb.position.set(0, 0.07, 0);
    this.hold.add(this.anchor, this.trap, this.orb);
    anchorHoldHand(this.hold);
    this.bottle.add(this.flask);
    bottleHand(this.bottle);
    this.setSnapped = snapHand(this.snap).setSnapped;
    // 튕기는 순간 손끝의 빛
    this.spark = new THREE.Mesh(
      // 네 갈래 별
      mergeGeometries([0, Math.PI / 2].map((r) => new THREE.OctahedronGeometry(0.02, 0).scale(0.22, 1.6, 0.22).rotateZ(r)))!,
      new THREE.MeshBasicMaterial({ color: 0x8fe0ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.snap.add(this.spark);
    // 대쉬: 손끝이 지나간 자리에 남는 바람 줄기 셋(가늘어지는 호)
    this.wind = new THREE.Mesh(
      mergeGeometries([0, 1, 2].map((i) => windArc(0.2 + i * 0.045, 1.5 - i * 0.28, 0.011 - i * 0.002)))!,
      new THREE.MeshBasicMaterial({ color: 0xbdf3ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    );
    sealHand(this.dash, true);
    this.dash.scale.setScalar(scale);
    this.dash.visible = this.wind.visible = false;
    this.group.add(this.dash, this.wind);
    this.hold.scale.setScalar(scale);
    this.snap.scale.setScalar(scale);
    this.bottle.scale.setScalar(scale);
    this.hold.visible = this.snap.visible = this.bottle.visible = false;
    this.group.add(this.hold, this.snap, this.bottle);
  }

  /** 총을 내려 둘 때인가(들고 있거나 튕기는 중) */
  get busy(): boolean {
    return (this.snapT >= 0 && this.snapT < SNAP_AT + STAY) || (this.throwT >= 0 && this.throwT < THROW_TIME * 0.7);
  }

  /** 셰이더를 미리 만들 때는 카메라 뒤에 보이게 둔다 */
  warm(on: boolean): void {
    this.warming = on;
    this.group.position.z = on ? 8 : 0;
    this.hold.visible = this.snap.visible = this.bottle.visible = this.dash.visible = this.wind.visible = on;
  }

  /** 대쉬하는 왼손이 화면에 있는가(총을 받치던 왼손을 숨긴다) */
  get dashing(): boolean {
    return this.dashT >= 0;
  }

  updateDash(active: boolean, dt: number): void {
    if (this.warming) return;
    if (active && !this.wasDashing) this.dashT = 0;
    this.wasDashing = active;
    if (this.dashT < 0) return;
    this.dashT += dt;
    const u = this.dashT / DASH_TIME;
    if (u >= 1) {
      this.dashT = -1;
      this.dash.visible = this.wind.visible = false;
      return;
    }
    this.dash.visible = this.wind.visible = true;
    // 왼쪽 아래에서 올라와 가운데로 가르며 손끝을 앞으로 뻗고, 옆으로 내려간다
    const cut = smooth(u / 0.32);
    const fall = smooth((u - 0.58) / 0.42);
    this.dash.position.set(-0.3 + cut * 0.15 - fall * 0.1, -0.3 + cut * 0.19 - fall * 0.34, -0.42 - cut * 0.08);
    this.dash.rotation.set(0.35 - cut * 0.85, 0, 0.75 - cut * 0.95 + fall * 0.3);
    this.wind.position.set(-0.24, -0.2, -0.5);
    this.wind.rotation.set(-0.5, 0.25, 1.1 - cut * 1.35);
    this.wind.scale.setScalar(0.8 + u * 0.5);
    this.wind.material.opacity = 0.75 * smooth(u / 0.16) * (1 - smooth((u - 0.3) / 0.45));
  }

  /** 화염병: held 들고 있는가, thrown 이미 던졌는가(놓은 것이 던진 것인지 도로 넣은 것인지) */
  updateBottle(held: boolean, thrown: boolean, sway: number, dt: number): void {
    if (this.warming) return;
    if (this.hadBottle && !held && thrown) this.throwT = 0;
    this.hadBottle = held;
    if (held) this.throwT = -1;
    this.bottleUp = Math.min(1, Math.max(0, this.bottleUp + (held ? dt / 0.16 : -dt / 0.12)));
    if (this.throwT >= 0) {
      this.throwT += dt;
      const u = this.throwT / THROW_TIME;
      this.bottleUp = 0;
      if (u >= 1) this.throwT = -1;
      this.bottle.visible = u < 1;
      this.flask.visible = false;
      const out = smooth(u / 0.35);
      const fall = smooth((u - 0.4) / 0.6);
      this.bottle.position.set(BOTTLE_POS.x - out * 0.09, BOTTLE_POS.y + out * 0.07 - fall * 0.4, BOTTLE_POS.z - out * 0.16);
      this.bottle.rotation.set(-out * 0.45, 0, out * 0.25);
      return;
    }
    const up = smooth(this.bottleUp);
    this.bottle.visible = up > 0;
    this.flask.visible = true;
    // 던지기 전에 살짝 뒤로 젖혀 든다
    this.bottle.position.set(BOTTLE_POS.x + sway, BOTTLE_POS.y - (1 - up) * 0.34, BOTTLE_POS.z);
    this.bottle.rotation.set(0.18 - (1 - up) * 0.5, 0, -0.12);
  }

  /** held: 앵커나 트랩, 파동의 구슬을 든 중, snapLeft: 이동까지 남은 시간(0이면 아님) */
  update(held: 'anchor' | 'trap' | 'rift' | null, snapLeft: number, sway: number, dt: number): void {
    if (this.warming) return;
    if (held) {
      this.anchor.visible = held === 'anchor';
      this.trap.visible = held === 'trap';
      this.orb.visible = held === 'rift';
    }
    this.t += dt;
    this.raise = Math.min(1, Math.max(0, this.raise + (held ? dt / 0.16 : -dt / 0.12)));
    const up = smooth(this.raise);
    this.hold.visible = up > 0;
    this.hold.position.set(HOLD_POS.x + sway, HOLD_POS.y - (1 - up) * 0.3, HOLD_POS.z);
    this.hold.rotation.set(-(1 - up) * 0.5, 0, 0);
    this.anchor.children[1]!.rotation.y = this.t * 1.8;
    this.orb.rotation.set(this.t * 1.1, this.t * 1.7, 0);
    this.orb.scale.setScalar(1 + Math.sin(this.t * 9) * 0.06);

    if (snapLeft > 0 && (this.snapT < 0 || this.snapT > SNAP_AT + 0.05)) this.snapT = 0;
    if (this.snapT < 0) return;
    this.snapT += dt;
    const after = this.snapT - SNAP_AT;
    if (after > STAY + DROP) {
      this.snapT = -1;
      this.snap.visible = false;
      return;
    }
    this.snap.visible = true;
    this.setSnapped(after >= 0);
    const rise = smooth(this.snapT / (SNAP_AT * 0.75));
    const fall = smooth((after - STAY) / DROP);
    // 튕기는 순간 손목이 안으로 툭 꺾인다
    const flick = after >= 0 ? Math.exp(-after / 0.07) : 0;
    this.snap.position.set(SNAP_POS.x + fall * 0.05, SNAP_POS.y - (1 - rise) * 0.26 - fall * 0.3 - flick * 0.012, SNAP_POS.z + flick * 0.02);
    this.snap.rotation.set(flick * 0.12, 0, flick * 0.22 - (1 - rise) * 0.4);
    this.spark.material.opacity = flick;
    this.spark.scale.setScalar(1 + (1 - flick) * 2.5);
  }
}
