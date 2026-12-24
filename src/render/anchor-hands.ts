/**
 * LEE의 1인칭 손(§P P-8): 앵커를 든 오른손, 순간이동할 때 튕기는 오른손. 카메라에 붙는다.
 * 튕기는 동작: 올리기 → 엄지와 가운뎃손가락을 대고 있다가 snap초에 튕김 → 내리기
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AGENTS } from '../data/agents';
import { buildHeldAnchor } from './anchors-view';
import { anchorHoldHand, snapHand } from './models/arms';

const SNAP_AT = AGENTS.lee.anchor!.snap;
/** 튕긴 뒤 손이 머무는 시간과 내려가는 시간(초) */
const STAY = 0.14;
const DROP = 0.2;
const HOLD_POS = new THREE.Vector3(0.17, -0.2, -0.5);
const SNAP_POS = new THREE.Vector3(0.115, -0.085, -0.42);

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

export class AnchorHands {
  readonly group = new THREE.Group();
  private readonly hold = new THREE.Group();
  private readonly snap = new THREE.Group();
  private readonly anchor = buildHeldAnchor();
  private readonly spark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly setSnapped: (on: boolean) => void;
  private raise = 0;
  /** 튕기기를 시작한 뒤 지난 시간(음수면 쉬는 중) */
  private snapT = -1;
  private t = 0;
  private warming = false;

  constructor(scale: number) {
    this.anchor.scale.setScalar(0.3);
    this.anchor.position.set(0, 0.012, 0);
    this.hold.add(this.anchor);
    anchorHoldHand(this.hold);
    this.setSnapped = snapHand(this.snap).setSnapped;
    // 튕기는 순간 손끝의 빛
    this.spark = new THREE.Mesh(
      // 네 갈래 별
      mergeGeometries([0, Math.PI / 2].map((r) => new THREE.OctahedronGeometry(0.02, 0).scale(0.22, 1.6, 0.22).rotateZ(r)))!,
      new THREE.MeshBasicMaterial({ color: 0x8fe0ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.snap.add(this.spark);
    this.hold.scale.setScalar(scale);
    this.snap.scale.setScalar(scale);
    this.hold.visible = this.snap.visible = false;
    this.group.add(this.hold, this.snap);
  }

  /** 총을 내려 둘 때인가(들고 있거나 튕기는 중) */
  get busy(): boolean {
    return this.snapT >= 0 && this.snapT < SNAP_AT + STAY;
  }

  /** 셰이더를 미리 만들 때는 카메라 뒤에 보이게 둔다 */
  warm(on: boolean): void {
    this.warming = on;
    this.group.position.z = on ? 8 : 0;
    this.hold.visible = this.snap.visible = on;
  }

  /** held: 앵커를 든 중, snapLeft: 이동까지 남은 시간(0이면 아님) */
  update(held: boolean, snapLeft: number, sway: number, dt: number): void {
    if (this.warming) return;
    this.t += dt;
    this.raise = Math.min(1, Math.max(0, this.raise + (held ? dt / 0.16 : -dt / 0.12)));
    const up = smooth(this.raise);
    this.hold.visible = up > 0;
    this.hold.position.set(HOLD_POS.x + sway, HOLD_POS.y - (1 - up) * 0.3, HOLD_POS.z);
    this.hold.rotation.set(-(1 - up) * 0.5, 0, 0);
    this.anchor.children[1]!.rotation.y = this.t * 1.8;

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
