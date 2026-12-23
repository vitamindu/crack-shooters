/**
 * 데스매치 힐팩: 흰 상자에 초록 십자, 둥실둥실 돌면서 발밑에 초록 고리. 밟으면 체력과 방어구가 가득 찬다.
 * 여러 개 깔려도 상자·십자·고리를 한 번씩, 모두 세 번에 그린다.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HealPack } from '../game/match';

const CASE = new THREE.MeshStandardMaterial({ color: 0xf2f4f5, roughness: 0.45, metalness: 0.05, emissive: 0x223322, emissiveIntensity: 0.25 });
const CROSS = new THREE.MeshBasicMaterial({ color: 0x3ee07a });
const RING = new THREE.MeshBasicMaterial({ color: 0x3ee07a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
const CASE_GEO = new THREE.BoxGeometry(0.34, 0.22, 0.24);
/** 앞뒤와 윗면의 십자를 한 덩어리로 */
const CROSS_GEO = mergeGeometries([
  ...[0.1225, -0.1225].flatMap((z) => [new THREE.BoxGeometry(0.16, 0.05, 0.005).translate(0, 0, z), new THREE.BoxGeometry(0.05, 0.16, 0.005).translate(0, 0, z)]),
  new THREE.BoxGeometry(0.16, 0.005, 0.05).translate(0, 0.1125, 0),
  new THREE.BoxGeometry(0.05, 0.005, 0.16).translate(0, 0.1125, 0),
])!;
const RING_GEO = new THREE.RingGeometry(0.34, 0.42, 24).rotateX(-Math.PI / 2);

/** 한 번에 보이는 최대 개수(5대5에서 부활 3초, 7.5초 유지면 30개를 넘지 않는다) */
const MAX = 32;
const tmp = new THREE.Object3D();

export class HealsView {
  readonly group = new THREE.Group();
  private readonly cases = new THREE.InstancedMesh(CASE_GEO, CASE, MAX);
  private readonly crosses = new THREE.InstancedMesh(CROSS_GEO, CROSS, MAX);
  private readonly rings = new THREE.InstancedMesh(RING_GEO, RING, MAX);
  private t = 0;

  constructor() {
    for (const m of [this.cases, this.crosses, this.rings]) {
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);
    }
  }

  update(heals: readonly HealPack[], dt: number): void {
    this.t += dt;
    const n = Math.min(MAX, heals.length);
    for (let i = 0; i < n; i++) {
      const h = heals[i]!;
      tmp.position.set(h.pos[0], h.pos[1] + 0.32 + 0.06 * Math.sin(this.t * 3 + h.id), h.pos[2]);
      tmp.rotation.y = this.t * 1.5 + h.id;
      tmp.scale.setScalar(1);
      tmp.updateMatrix();
      this.cases.setMatrixAt(i, tmp.matrix);
      this.crosses.setMatrixAt(i, tmp.matrix);
      tmp.position.y = h.pos[1] + 0.02;
      tmp.rotation.y = 0;
      tmp.scale.setScalar(1 + 0.08 * Math.sin(this.t * 4 + h.id));
      tmp.updateMatrix();
      this.rings.setMatrixAt(i, tmp.matrix);
    }
    for (const m of [this.cases, this.crosses, this.rings]) {
      m.count = n;
      if (n > 0) m.instanceMatrix.needsUpdate = true;
    }
  }
}
