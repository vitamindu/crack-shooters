/** 허수아비 모델: 히트박스 데이터(src/data/hitbox.ts)로 그려서 그래픽과 판정이 같다 */
import * as THREE from 'three';
import { HITBOX } from '../data/hitbox';
import type { Dummy } from '../game/dummies';
import { hitboxScaleY } from '../game/dummies';

interface Entry {
  group: THREE.Group;
  mats: THREE.MeshLambertMaterial[];
  flash: number;
}

const BODY_COLOR = 0xc8a46a;
const HEAD_COLOR = 0xe0c896;
const LEG_COLOR = 0x8d7550;

export class DummiesView {
  readonly group = new THREE.Group();
  private entries = new Map<number, Entry>();

  private build(): Entry {
    const g = new THREE.Group();
    const mats = [
      new THREE.MeshLambertMaterial({ color: HEAD_COLOR }),
      new THREE.MeshLambertMaterial({ color: BODY_COLOR }),
      new THREE.MeshLambertMaterial({ color: LEG_COLOR }),
    ];
    const h = HITBOX.head;
    const head = new THREE.Mesh(new THREE.SphereGeometry(h.radius, 16, 12), mats[0]);
    head.position.set(h.center[0], h.center[1], h.center[2]);
    g.add(head);
    for (const [zone, mat] of [['body', mats[1]], ['leg', mats[2]]] as const) {
      const b = HITBOX[zone];
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]), mat);
      m.position.set((b.max[0] + b.min[0]) / 2, (b.max[1] + b.min[1]) / 2, (b.max[2] + b.min[2]) / 2);
      g.add(m);
    }
    // 앞쪽 표시(빨간 과녁 띠): 판정과 무관한 얇은 장식
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.01), new THREE.MeshLambertMaterial({ color: 0xc0392b }));
    const b = HITBOX.body;
    stripe.position.set(0, (b.min[1] + b.max[1]) / 2, b.min[2] - 0.006);
    g.add(stripe);
    this.group.add(g);
    return { group: g, mats, flash: 0 };
  }

  flashHit(id: number): void {
    const e = this.entries.get(id);
    if (e) e.flash = 0.1;
  }

  /** 위치는 보간한 값을 넘긴다 */
  update(dummies: readonly Dummy[], positions: readonly { x: number; z: number }[], dt: number): void {
    for (const e of this.entries.values()) e.group.visible = false;
    dummies.forEach((d, i) => {
      let e = this.entries.get(d.id);
      if (!e) {
        e = this.build();
        this.entries.set(d.id, e);
      }
      const p = positions[i] ?? d;
      e.group.visible = d.alive;
      e.group.position.set(p.x, d.y, p.z);
      e.group.rotation.y = d.yaw;
      e.group.scale.y = hitboxScaleY(d.crouched);
      e.flash = Math.max(0, e.flash - dt);
      const white = e.flash > 0;
      e.mats.forEach((m, k) => m.emissive.setHex(white ? (k === 0 ? 0x664444 : 0x553333) : 0x000000));
    });
  }
}
