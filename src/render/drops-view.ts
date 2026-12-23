/**
 * 바닥에 떨어진 무기(§E-2-1). 손 없는 간단한 옆으로 누운 총 모양 + 발밑 밝은 고리(눈에 띄게).
 * 1인칭 모델은 손이 붙어 있어서 바닥용은 따로 만든다(종류별 길이·탄창 모양만 다르게).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WEAPONS, type WeaponClass, type WeaponId } from '../data/weapons';
import type { Drop } from '../game/drops';

const BODY = new THREE.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.5, roughness: 0.5 });
const GRIP = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, metalness: 0.05, roughness: 0.85 });
const RING = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });

/** 종류별 크기(m): 몸통 길이, 총열 길이, 개머리판 길이 */
const SHAPE: Record<Exclude<WeaponClass, 'knife'>, { body: number; barrel: number; stock: number; mag: number }> = {
  pistol: { body: 0.17, barrel: 0.04, stock: 0, mag: 0.09 },
  smg: { body: 0.32, barrel: 0.12, stock: 0.1, mag: 0.16 },
  rifle: { body: 0.42, barrel: 0.3, stock: 0.22, mag: 0.15 },
  sniper: { body: 0.5, barrel: 0.5, stock: 0.26, mag: 0.08 },
  shotgun: { body: 0.4, barrel: 0.42, stock: 0.24, mag: 0 },
};

const RING_GEO = new THREE.RingGeometry(0.32, 0.4, 24).rotateX(-Math.PI / 2);
const MAX_RINGS = 32;

const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** 총 종류마다 몸통·손잡이 두 덩어리로 합쳐 두고 같이 쓴다 */
const PARTS = new Map<WeaponClass, { body: THREE.BufferGeometry; grip: THREE.BufferGeometry }>();
function partsOf(cls: WeaponClass): { body: THREE.BufferGeometry; grip: THREE.BufferGeometry } {
  let p = PARTS.get(cls);
  if (p) return p;
  const s = SHAPE[cls === 'knife' ? 'pistol' : cls];
  const body = [box(s.body, 0.07, 0.05, 0, 0, 0)];
  if (s.barrel > 0) body.push(box(s.barrel, 0.03, 0.03, s.body / 2 + s.barrel / 2, 0.01, 0));
  if (s.mag > 0) body.push(box(0.04, s.mag, 0.035, s.body * 0.15, -0.035 - s.mag / 2, 0));
  if (cls === 'sniper') body.push(box(0.2, 0.05, 0.05, 0, 0.07, 0));
  const grip = [box(0.04, 0.09, 0.04, -s.body * 0.2, -0.07, 0)];
  if (s.stock > 0) grip.push(box(s.stock, 0.06, 0.04, -s.body / 2 - s.stock / 2, -0.01, 0));
  // x가 총의 길이 방향, 바닥에 눕힌다
  const lay = (g: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(g)!.rotateX(Math.PI / 2).translate(0, 0.04, 0);
  p = { body: lay(body), grip: lay(grip) };
  PARTS.set(cls, p);
  return p;
}

function buildDropModel(id: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const p = partsOf(WEAPONS[id].cls);
  g.add(new THREE.Mesh(p.body, BODY), new THREE.Mesh(p.grip, GRIP));
  return g;
}

const tmp = new THREE.Object3D();

export class DropsView {
  readonly group = new THREE.Group();
  private readonly shown = new Map<number, { obj: THREE.Group; weapon: WeaponId }>();
  /** 발밑 고리는 모두 한 번에 그린다 */
  private readonly rings = new THREE.InstancedMesh(RING_GEO, RING, MAX_RINGS);
  private t = 0;

  constructor() {
    this.rings.count = 0;
    this.rings.frustumCulled = false;
    this.group.add(this.rings);
    // 셰이더와 총 모양을 미리 만들기 위한 숨은 견본(처음 떨어질 때 멈추지 않게)
    const sample = buildDropModel('lancer');
    sample.visible = false;
    this.group.add(sample);
  }

  update(drops: readonly Drop[], dt: number): void {
    this.t += dt;
    const keep = new Set<number>();
    let n = 0;
    for (const d of drops) {
      keep.add(d.id);
      let s = this.shown.get(d.id);
      if (!s || s.weapon !== d.weapon.id) {
        if (s) this.group.remove(s.obj);
        s = { obj: buildDropModel(d.weapon.id), weapon: d.weapon.id };
        // 같은 무기라도 놓인 방향을 조금씩 다르게
        s.obj.rotation.y = (d.id * 2.399) % (Math.PI * 2);
        this.shown.set(d.id, s);
        this.group.add(s.obj);
      }
      s.obj.position.set(d.pos[0], d.pos[1], d.pos[2]);
      if (n === MAX_RINGS) continue;
      tmp.position.set(d.pos[0], d.pos[1] + 0.02, d.pos[2]);
      tmp.scale.setScalar(1 + 0.08 * Math.sin(this.t * 4 + d.id));
      tmp.updateMatrix();
      this.rings.setMatrixAt(n++, tmp.matrix);
    }
    this.rings.count = n;
    if (n > 0) this.rings.instanceMatrix.needsUpdate = true;
    for (const [id, s] of this.shown) {
      if (keep.has(id)) continue;
      this.group.remove(s.obj);
      this.shown.delete(id);
    }
  }
}
