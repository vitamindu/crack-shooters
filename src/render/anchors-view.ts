/**
 * LEE의 앵커(§P P-8): 받침 위에 선 기둥과 떠서 도는 마름모. 우리 팀은 파랑, 상대는 빨강.
 * 맞는 상자(game/anchor.ts ANCHOR_SHAPE)와 크기가 같다. 몸통·마름모를 팀마다 한 번씩만 그린다.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ANCHOR_SHAPE } from '../game/anchor';
import type { Vec3 } from '../game/map';
import type { Team } from '../game/score';

const R = ANCHOR_SHAPE.half;
const BODY_GEO = mergeGeometries([
  new THREE.CylinderGeometry(R * 0.85, R, 0.08, 6).translate(0, 0.04, 0),
  new THREE.CylinderGeometry(0.06, 0.12, 0.3, 6).translate(0, 0.22, 0),
  // 마름모를 감싸는 세 발톱
  ...[0, 1, 2].map((i) => new THREE.BoxGeometry(0.035, 0.24, 0.05).rotateX(0.35).translate(0, 0.44, 0.14).rotateY((i * Math.PI * 2) / 3)),
])!;
const CORE_GEO = new THREE.OctahedronGeometry(0.13, 0).scale(1, 1.35, 1).translate(0, 0.6, 0);
const RING_GEO = new THREE.RingGeometry(R * 1.1, R * 1.35, 24).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
const GLOW_GEO = mergeGeometries([CORE_GEO.toNonIndexed(), RING_GEO.toNonIndexed()])!;
const PILLAR_GEO = new THREE.CylinderGeometry(0.45, 0.45, 2, 16, 1, true).translate(0, 1, 0);

const COLOR: Record<Team, number> = { us: 0x4aa8ff, them: 0xff4a4a };
/** 손에 든 앵커(1인칭). 원점은 받침 바닥 */
export function buildHeldAnchor(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(BODY_GEO, bodyMat()), new THREE.Mesh(CORE_GEO, new THREE.MeshBasicMaterial({ color: COLOR.us })));
  return g;
}
function bodyMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.5, metalness: 0.4, flatShading: true });
}

/** 경기 최대 인원(한 팀 5명) */
const MAX = 5;
/** 이동할 때 두 자리에 서는 빛기둥(초) */
const PULSE = 0.45;

export interface ShownAnchor {
  pos: Vec3;
  team: Team;
}

export class AnchorsView {
  readonly group = new THREE.Group();
  private readonly body = new THREE.InstancedMesh(BODY_GEO, bodyMat(), MAX * 2);
  private readonly glow: Record<Team, THREE.InstancedMesh>;
  private readonly pulses: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; left: number }[] = [];
  /** 놓일 자리 미리보기(반투명) */
  private readonly ghost = new THREE.Mesh(
    mergeGeometries([BODY_GEO.toNonIndexed(), GLOW_GEO])!,
    new THREE.MeshBasicMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }),
  );
  private next = 0;
  private t = 0;
  private readonly tmp = new THREE.Object3D();

  constructor() {
    const glow = (team: Team): THREE.InstancedMesh => new THREE.InstancedMesh(GLOW_GEO, new THREE.MeshBasicMaterial({ color: COLOR[team], side: THREE.DoubleSide }), MAX);
    this.glow = { us: glow('us'), them: glow('them') };
    for (const m of [this.body, this.glow.us, this.glow.them]) {
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);
    }
    this.ghost.visible = false;
    this.group.add(this.ghost);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: COLOR.us, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(PILLAR_GEO, mat);
      mesh.visible = false;
      this.pulses.push({ mesh, left: 0 });
      this.group.add(mesh);
    }
  }

  /** 빛기둥 하나(이동한 두 자리, 부서진 자리) */
  pulse(pos: Vec3, team: Team): void {
    const p = this.pulses[this.next]!;
    this.next = (this.next + 1) % this.pulses.length;
    p.mesh.position.set(...pos);
    p.mesh.material.color.setHex(COLOR[team]);
    p.left = PULSE;
  }

  /** 놓일 자리(없으면 숨긴다) */
  preview(pos: Vec3 | null): void {
    this.ghost.visible = pos !== null;
    if (pos) this.ghost.position.set(...pos);
    this.ghost.material.opacity = 0.42 + 0.1 * Math.sin(this.t * 5);
  }

  update(anchors: readonly ShownAnchor[], dt: number): void {
    this.t += dt;
    const n = { us: 0, them: 0 };
    const shown = anchors.slice(0, MAX * 2);
    shown.forEach((a, i) => {
      this.tmp.position.set(...a.pos);
      this.tmp.rotation.y = 0;
      this.tmp.updateMatrix();
      this.body.setMatrixAt(i, this.tmp.matrix);
      this.tmp.rotation.y = this.t * 1.8;
      this.tmp.updateMatrix();
      if (n[a.team] < MAX) this.glow[a.team].setMatrixAt(n[a.team]++, this.tmp.matrix);
    });
    this.body.count = shown.length;
    this.glow.us.count = n.us;
    this.glow.them.count = n.them;
    for (const m of [this.body, this.glow.us, this.glow.them]) if (m.count > 0) m.instanceMatrix.needsUpdate = true;
    for (const p of this.pulses) {
      p.left = Math.max(0, p.left - dt);
      const k = p.left / PULSE;
      p.mesh.visible = k > 0;
      p.mesh.material.opacity = 0.55 * k;
      p.mesh.scale.set(0.4 + 0.6 * k, 1.3 - 0.3 * k, 0.4 + 0.6 * k);
    }
  }
}
