/** 월드 이펙트: 예광, 탄흔, 폭발, 연막, 날아가는 투척물, 던지기 궤적. 수명은 화면 전용 값이다. */
import * as THREE from 'three';
import type { Vec3 } from '../game/map';
import type { Projectile, Smoke } from '../game/throwables';
import { SMOKE, THROW } from '../data/throwables';
import { buildThrowableMesh } from './models/weapons';

const MAX_DECALS = 64;
const TRACER_LIFE = 0.09;
const EXPLOSION_LIFE = 0.4;
/** 팀 색(H3, 보는 사람 기준): 예광·총구 화염 */
const ALLY = 0x5b9bff;
const ENEMY = 0xff5a4a;
const MUZZLE_LIFE = 0.06;

interface Timed {
  obj: THREE.Object3D;
  life: number;
  total: number;
  update?: (k: number) => void;
}

export class WorldEffects {
  readonly group = new THREE.Group();
  private timed: Timed[] = [];
  private decals: THREE.Mesh[] = [];
  private decalNext = 0;
  private projectiles = new Map<number, THREE.Mesh>();
  private smokes = new Map<number, THREE.Group>();
  private trajectory: THREE.Line;
  private decalGeo = new THREE.CircleGeometry(0.045, 8);
  private flashGeo = new THREE.OctahedronGeometry(0.12, 0);
  private decalMat = new THREE.MeshBasicMaterial({ color: 0x1b1b1b, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  private sparkMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  private smokeMat = new THREE.MeshLambertMaterial({ color: 0xb8bcc0, transparent: true, opacity: 0.9, depthWrite: false });

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 200), 3));
    this.trajectory = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.25, gapSize: 0.15, transparent: true, opacity: 0.85 }));
    this.trajectory.visible = false;
    this.trajectory.frustumCulled = false;
    this.group.add(this.trajectory);
  }

  addTracer(from: THREE.Vector3, to: Vec3, enemy = false): void {
    const end = new THREE.Vector3(to[0], to[1], to[2]);
    const len = from.distanceTo(end);
    if (len < 0.5) return;
    const mat = new THREE.MeshBasicMaterial({ color: enemy ? ENEMY : ALLY, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, len), mat);
    m.position.copy(from).add(end).multiplyScalar(0.5);
    m.lookAt(end);
    this.add(m, TRACER_LIFE, (k) => (mat.opacity = 0.9 * k));
  }

  /** 봇 총구 화염(팀 색이 섞인 짧은 빛) */
  addMuzzleFlash(pos: Vec3, enemy: boolean): void {
    const mat = new THREE.MeshBasicMaterial({ color: enemy ? 0xffb27a : 0xbfd8ff, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(this.flashGeo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    this.add(m, MUZZLE_LIFE, (k) => {
      mat.opacity = k;
      m.scale.setScalar(0.6 + 0.4 * k);
    });
  }

  addImpact(point: Vec3, normal: Vec3): void {
    const n = new THREE.Vector3(normal[0], normal[1], normal[2]);
    let d = this.decals[this.decalNext];
    if (!d) {
      d = new THREE.Mesh(this.decalGeo, this.decalMat);
      this.decals[this.decalNext] = d;
      this.group.add(d);
    }
    this.decalNext = (this.decalNext + 1) % MAX_DECALS;
    d.visible = true;
    d.position.set(point[0], point[1], point[2]).addScaledVector(n, 0.004);
    d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), this.sparkMat.clone());
    spark.position.copy(d.position);
    this.add(spark, 0.07, (k) => {
      (spark.material as THREE.MeshBasicMaterial).opacity = k;
      spark.scale.setScalar(1 + (1 - k) * 1.5);
    });
  }

  /** 라운드·모드가 바뀔 때 탄흔을 지운다 */
  clearDecals(): void {
    for (const d of this.decals) d.visible = false;
  }

  addExplosion(pos: Vec3, scale = 1): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat);
    ball.position.set(pos[0], pos[1], pos[2]);
    const light = new THREE.PointLight(0xffa060, 40, 14 * scale);
    light.position.copy(ball.position);
    this.group.add(light);
    this.add(ball, EXPLOSION_LIFE * Math.sqrt(scale), (k) => {
      ball.scale.setScalar((0.3 + (1 - k) * 2.6) * scale);
      mat.opacity = k;
      light.intensity = 40 * k * k;
      if (k <= 0) this.group.remove(light);
    });
  }

  addFlashBurst(pos: Vec3): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), mat);
    ball.position.set(pos[0], pos[1], pos[2]);
    this.add(ball, 0.25, (k) => (mat.opacity = k));
  }

  /** 다 쓴 이펙트의 GPU 자원을 돌려준다(같이 쓰는 지오메트리는 남긴다) */
  private dispose(obj: THREE.Object3D): void {
    obj.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (o.geometry !== this.flashGeo && o.geometry !== this.decalGeo) o.geometry.dispose();
      const m = o.material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else if (m !== this.decalMat && m !== this.sparkMat && m !== this.smokeMat) m.dispose();
    });
  }

  private add(obj: THREE.Object3D, life: number, update?: (k: number) => void): void {
    this.group.add(obj);
    this.timed.push({ obj, life, total: life, update });
  }

  /** 날아가는 투척물·연막은 시뮬레이션 상태를 그대로 그린다 */
  sync(projectiles: readonly Projectile[], smokes: readonly Smoke[], dt: number): void {
    const alive = new Set<number>();
    for (const p of projectiles) {
      alive.add(p.id);
      let m = this.projectiles.get(p.id);
      if (!m) {
        m = buildThrowableMesh(p.kind, THROW.radius);
        this.projectiles.set(p.id, m);
        this.group.add(m);
      }
      m.position.set(p.x, p.y, p.z);
      m.rotation.x += dt * Math.hypot(p.vx, p.vz) * 3;
    }
    for (const [id, m] of this.projectiles) {
      if (!alive.has(id)) {
        this.group.remove(m);
        this.projectiles.delete(id);
      }
    }

    const liveSmoke = new Set<number>();
    for (const s of smokes) {
      liveSmoke.add(s.id);
      let g = this.smokes.get(s.id);
      if (!g) {
        g = this.buildSmoke(s);
        this.smokes.set(s.id, g);
        this.group.add(g);
      }
      const age = SMOKE.duration - s.left;
      const grow = Math.min(1, age / 1.0);
      const fade = Math.min(1, s.left / 2);
      g.scale.setScalar(0.3 + 0.7 * grow);
      this.smokeOpacity(g, 0.92 * fade);
    }
    for (const [id, g] of this.smokes) {
      if (!liveSmoke.has(id)) {
        this.group.remove(g);
        this.smokes.delete(id);
      }
    }

    for (const t of [...this.timed]) {
      t.life -= dt;
      const k = Math.max(0, t.life / t.total);
      t.update?.(k);
      if (t.life <= 0) {
        this.group.remove(t.obj);
        this.timed.splice(this.timed.indexOf(t), 1);
        this.dispose(t.obj);
      }
    }
  }

  private buildSmoke(s: Smoke): THREE.Group {
    const g = new THREE.Group();
    g.position.set(s.x, s.y, s.z);
    // 결정적 배치(화면 전용): 반지름 안에 구 여러 개
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 * 2.618;
      // 구 바깥 끝이 판정 반경 안에 들도록: 중심 거리 ≤ 0.5r, 구 반지름 ≤ 0.5r
      const r = s.radius * 0.5 * ((i % 4) / 4 + 0.25);
      const m = new THREE.Mesh(new THREE.SphereGeometry(s.radius * (0.36 + (i % 3) * 0.07), 10, 8), this.smokeMat.clone());
      m.position.set(Math.cos(a) * r, s.radius * 0.35 + (i % 5) * s.radius * 0.1, Math.sin(a) * r);
      g.add(m);
    }
    return g;
  }

  private smokeOpacity(g: THREE.Group, o: number): void {
    for (const c of g.children) ((c as THREE.Mesh).material as THREE.MeshLambertMaterial).opacity = o;
  }

  showTrajectory(points: readonly [number, number, number][] | null): void {
    if (!points || points.length < 2) {
      this.trajectory.visible = false;
      return;
    }
    const attr = this.trajectory.geometry.getAttribute('position') as THREE.BufferAttribute;
    const n = Math.min(points.length, attr.count);
    for (let i = 0; i < n; i++) attr.setXYZ(i, points[i]![0], points[i]![1], points[i]![2]);
    attr.needsUpdate = true;
    this.trajectory.geometry.setDrawRange(0, n);
    this.trajectory.computeLineDistances();
    this.trajectory.visible = true;
  }
}
