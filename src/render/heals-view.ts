/**
 * 데스매치 힐팩: 흰 상자에 초록 십자, 둥실둥실 돌면서 발밑에 초록 고리. 밟으면 체력이 가득 찬다.
 */
import * as THREE from 'three';
import type { HealPack } from '../game/match';

const CASE = new THREE.MeshStandardMaterial({ color: 0xf2f4f5, roughness: 0.45, metalness: 0.05, emissive: 0x223322, emissiveIntensity: 0.25 });
const CROSS = new THREE.MeshBasicMaterial({ color: 0x3ee07a });
const RING = new THREE.MeshBasicMaterial({ color: 0x3ee07a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
const CASE_GEO = new THREE.BoxGeometry(0.34, 0.22, 0.24);
const BAR_H = new THREE.BoxGeometry(0.16, 0.05, 0.005);
const BAR_V = new THREE.BoxGeometry(0.05, 0.16, 0.005);
const TOP_H = new THREE.BoxGeometry(0.16, 0.005, 0.05);
const TOP_V = new THREE.BoxGeometry(0.05, 0.005, 0.16);
const RING_GEO = new THREE.RingGeometry(0.34, 0.42, 24);

function buildHeal(): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Group();
  box.name = 'box';
  const c = new THREE.Mesh(CASE_GEO, CASE);
  c.castShadow = true;
  box.add(c);
  // 앞뒤와 윗면에 십자
  for (const z of [0.1225, -0.1225]) {
    for (const geo of [BAR_H, BAR_V]) {
      const m = new THREE.Mesh(geo, CROSS);
      m.position.z = z;
      box.add(m);
    }
  }
  for (const geo of [TOP_H, TOP_V]) {
    const m = new THREE.Mesh(geo, CROSS);
    m.position.y = 0.1125;
    box.add(m);
  }
  g.add(box);
  const ring = new THREE.Mesh(RING_GEO, RING);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  ring.name = 'ring';
  g.add(ring);
  return g;
}

export class HealsView {
  readonly group = new THREE.Group();
  private readonly shown = new Map<number, THREE.Group>();
  private t = 0;

  constructor() {
    // 셰이더 미리 만들기용 숨은 견본
    const sample = buildHeal();
    sample.visible = false;
    this.group.add(sample);
  }

  update(heals: readonly HealPack[], dt: number): void {
    this.t += dt;
    const keep = new Set<number>();
    for (const h of heals) {
      keep.add(h.id);
      let obj = this.shown.get(h.id);
      if (!obj) {
        obj = buildHeal();
        this.shown.set(h.id, obj);
        this.group.add(obj);
      }
      obj.position.set(h.pos[0], h.pos[1], h.pos[2]);
      const box = obj.getObjectByName('box')!;
      box.position.y = 0.32 + 0.06 * Math.sin(this.t * 3 + h.id);
      box.rotation.y = this.t * 1.5 + h.id;
      const ring = obj.getObjectByName('ring');
      if (ring) ring.scale.setScalar(1 + 0.08 * Math.sin(this.t * 4 + h.id));
    }
    for (const [id, obj] of this.shown) {
      if (keep.has(id)) continue;
      this.group.remove(obj);
      this.shown.delete(id);
    }
  }
}
