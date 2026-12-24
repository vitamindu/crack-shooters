/**
 * 요원 능력의 월드 모습(§P): DR. WOO의 불길, MR. PIG의 보호막. 색은 보는 사람 기준:
 * 불길 테두리는 내 것 초록(회복), 아군 파랑, 상대 빨강 / 보호막은 우리 파랑, 상대 빨강.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AGENTS } from '../data/agents';
import type { Vec3, World } from '../game/map';
import type { Team } from '../game/score';
import { flameSpots } from '../game/skills';

const { radius: RADIUS, duration: DURATION } = AGENTS.woo.molotov!;
/** 불 하나의 불꽃 수와 한 번에 그리는 불의 수 */
const FLAMES = 18;
const MAX_FIRES = 10;
const MAX_SHIELDS = 9;
const BURST = 0.4;

/** 아래 색에서 위 색으로 물든 도형 */
function tint(g: THREE.BufferGeometry, low: number, high: number, h: number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  const p = geo.getAttribute('position');
  const a = new THREE.Color(low);
  const b = new THREE.Color(high);
  const c = new THREE.Color();
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.lerpColors(a, b, Math.min(1, Math.max(0, p.getY(i) / h))).toArray(out, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geo;
}

/** 불꽃 하나: 주황 겉불 안에 노란 속불(뒤에 그려서 위로 보인다) */
const flame = (r: number, h: number): THREE.BufferGeometry => new THREE.LatheGeometry([[0.45 * r, 0], [r, h * 0.22], [0.72 * r, h * 0.5], [0.3 * r, h * 0.78], [0, h]].map(([x, y]) => new THREE.Vector2(x, y)), 5);
const FLAME_GEO = mergeGeometries([tint(flame(0.18, 0.48), 0xff8a1e, 0xe8331a, 0.48), tint(flame(0.1, 0.27), 0xfff2a8, 0xffb52e, 0.27)])!;
const RING_GEO = new THREE.RingGeometry(RADIUS * 0.965, RADIUS, 40).rotateX(-Math.PI / 2);
const SCORCH_GEO = new THREE.CircleGeometry(RADIUS * 0.965, 40).rotateX(-Math.PI / 2);

/** 보호막 껍질: 면마다 밝기가 다른 각진 알 */
const SHELL_GEO = (() => {
  const g = new THREE.IcosahedronGeometry(1, 2).scale(0.62, 1.08, 0.62).translate(0, 0.95, 0);
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let f = 0; f < n / 3; f++) c.fill(0.35 + (((f * 7919) % 13) / 13) * 0.65, f * 9, f * 9 + 9);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
})();

type Owner = 'me' | Team;
const RING_COLOR: Record<Owner, number> = { me: 0x5dff8f, us: 0x4aa8ff, them: 0xff4a4a };
const SHELL_COLOR: Record<Team, number> = { us: 0x3fb4ff, them: 0xff4f42 };

export interface ShownFire {
  id: number;
  pos: Vec3;
  left: number;
  owner: Owner;
}
export interface ShownShield {
  x: number;
  y: number;
  z: number;
  team: Team;
}

interface Ground {
  ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  scorch: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

export class SkillView {
  readonly group = new THREE.Group();
  private readonly flames = new THREE.InstancedMesh(FLAME_GEO, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, depthWrite: false }), FLAMES * MAX_FIRES);
  private readonly grounds: Ground[] = [];
  private readonly shells: Record<Team, THREE.InstancedMesh>;
  private readonly bursts: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; left: number }[] = [];
  private readonly spots = new Map<number, Vec3[]>();
  private readonly tmp = new THREE.Object3D();
  private nextBurst = 0;
  private t = 0;

  constructor() {
    const shellMat = (team: Team): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({
      color: SHELL_COLOR[team], vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false,
    });
    const shell = (team: Team): THREE.InstancedMesh => new THREE.InstancedMesh(SHELL_GEO, shellMat(team), MAX_SHIELDS);
    this.shells = { us: shell('us'), them: shell('them') };
    for (const m of [this.flames, this.shells.us, this.shells.them]) {
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.renderOrder = 2;
      this.group.add(m);
    }
    for (let i = 0; i < MAX_FIRES; i++) {
      const flat = (geo: THREE.BufferGeometry, color: number, opacity: number): Ground['ring'] => {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
        m.visible = false;
        this.group.add(m);
        return m;
      };
      this.grounds.push({ scorch: flat(SCORCH_GEO, 0x3a1408, 0.5), ring: flat(RING_GEO, RING_COLOR.us, 0.9) });
    }
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(SHELL_GEO, shellMat('us'));
      mesh.visible = false;
      this.bursts.push({ mesh, left: 0 });
      this.group.add(mesh);
    }
  }

  /** 보호막이 깨지며 퍼진다 */
  burst(pos: Vec3, team: Team): void {
    const b = this.bursts[this.nextBurst]!;
    this.nextBurst = (this.nextBurst + 1) % this.bursts.length;
    b.mesh.position.set(...pos);
    b.mesh.material.color.setHex(SHELL_COLOR[team]);
    b.left = BURST;
  }

  update(world: World | null, fires: readonly ShownFire[], shields: readonly ShownShield[], dt: number): void {
    this.t += dt;
    let n = 0;
    const shown = world ? fires.slice(0, MAX_FIRES) : [];
    this.grounds.forEach((g, i) => {
      const f = shown[i];
      g.ring.visible = g.scorch.visible = f !== undefined;
      if (!f) return;
      let spots = this.spots.get(f.id);
      if (!spots) this.spots.set(f.id, (spots = flameSpots(world!, f.pos, RADIUS, FLAMES)));
      // 붙을 때 퍼지고 끝날 때 사그라든다
      const k = Math.min(1, 0.35 + (DURATION - f.left) / 0.3, f.left / 0.7);
      g.ring.position.set(f.pos[0], f.pos[1] + 0.03, f.pos[2]);
      g.scorch.position.set(f.pos[0], f.pos[1] + 0.02, f.pos[2]);
      g.ring.material.color.setHex(RING_COLOR[f.owner]);
      g.ring.material.opacity = 0.9 * k;
      g.scorch.material.opacity = 0.5 * k;
      spots.forEach(([x, y, z], j) => {
        const wave = Math.sin(this.t * (9 + (j % 5)) + j * 1.7);
        const size = (0.8 + ((j * 7) % 5) * 0.14) * k;
        this.tmp.position.set(x, y, z);
        this.tmp.rotation.set(wave * 0.13, j * 1.3 + this.t * 1.5, Math.cos(this.t * 7 + j) * 0.13);
        this.tmp.scale.set(size, size * (1 + wave * 0.28), size);
        this.tmp.updateMatrix();
        this.flames.setMatrixAt(n++, this.tmp.matrix);
      });
    });
    for (const id of this.spots.keys()) if (!shown.some((f) => f.id === id)) this.spots.delete(id);
    this.flames.count = n;

    const c = { us: 0, them: 0 };
    this.tmp.rotation.set(0, this.t * 0.6, 0);
    this.tmp.scale.setScalar(1 + 0.015 * Math.sin(this.t * 6));
    for (const s of shields) {
      if (c[s.team] >= MAX_SHIELDS) continue;
      this.tmp.position.set(s.x, s.y, s.z);
      this.tmp.updateMatrix();
      this.shells[s.team].setMatrixAt(c[s.team]++, this.tmp.matrix);
    }
    this.shells.us.count = c.us;
    this.shells.them.count = c.them;
    for (const m of [this.flames, this.shells.us, this.shells.them]) if (m.count > 0) m.instanceMatrix.needsUpdate = true;

    for (const b of this.bursts) {
      b.left = Math.max(0, b.left - dt);
      const k = b.left / BURST;
      b.mesh.visible = k > 0;
      b.mesh.material.opacity = 0.8 * k;
      b.mesh.scale.setScalar(1 + (1 - k) * 0.5);
    }
  }
}
