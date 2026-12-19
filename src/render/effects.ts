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

/** 이펙트 풀 크기: 전투 중 쏠 때마다 새로 만들지 않고 돌려 쓴다(프레임 드랍 방지) */
const POOL = { tracer: 48, muzzle: 24, spark: 40, blast: 4, burst: 3, blood: 72 } as const;
/** 피격 입자(§H1-1): 몸 6개, 머리 12개. 수명·중력은 화면 전용 */
const BLOOD_LIFE = 0.38;
const BLOOD_GRAVITY = 9;

function additive(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
}

/** 미리 만들어 둔 메시를 차례로 돌려 쓴다. 안 쓰는 동안은 숨겨 둔다 */
class MeshPool {
  readonly items: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private next = 0;

  constructor(group: THREE.Group, n: number, geo: THREE.BufferGeometry, color: number, mat: (c: number) => THREE.MeshBasicMaterial = additive) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat(color));
      m.visible = false;
      m.frustumCulled = false;
      group.add(m);
      this.items.push(m);
    }
  }

  take(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
    const m = this.items[this.next]!;
    this.next = (this.next + 1) % this.items.length;
    m.visible = true;
    m.scale.setScalar(1);
    m.rotation.set(0, 0, 0);
    m.material.opacity = 1;
    return m;
  }
}

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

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
  /** 예광: 길이 1짜리 막대를 z로 늘린다 */
  private tracerGeo = new THREE.BoxGeometry(0.012, 0.012, 1);
  private sparkGeo = new THREE.SphereGeometry(0.04, 6, 4);
  private ballGeo = new THREE.SphereGeometry(1, 16, 12);
  private decalMat = new THREE.MeshBasicMaterial({ color: 0x1b1b1b, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  private smokeMat = new THREE.MeshLambertMaterial({ color: 0xb8bcc0, transparent: true, opacity: 0.9, depthWrite: false });
  private tracers: MeshPool;
  private muzzles: MeshPool;
  private sparks: MeshPool;
  private blasts: MeshPool;
  private bursts: MeshPool;
  private blood: MeshPool;
  private bloodGeo = new THREE.TetrahedronGeometry(0.035, 0);
  /** 셰이더를 미리 만들기 위한 숨은 견본(투척물·연막). 그려지지는 않는다 */
  private samples = new THREE.Group();

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 200), 3));
    this.trajectory = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.25, gapSize: 0.15, transparent: true, opacity: 0.85 }));
    this.trajectory.visible = false;
    this.trajectory.frustumCulled = false;
    this.group.add(this.trajectory);
    this.tracers = new MeshPool(this.group, POOL.tracer, this.tracerGeo, ALLY);
    this.muzzles = new MeshPool(this.group, POOL.muzzle, this.flashGeo, 0xffffff);
    this.sparks = new MeshPool(this.group, POOL.spark, this.sparkGeo, 0xffe2a0);
    this.blasts = new MeshPool(this.group, POOL.blast, this.ballGeo, 0xffa040);
    this.bursts = new MeshPool(this.group, POOL.burst, this.ballGeo, 0xffffff);
    this.blood = new MeshPool(this.group, POOL.blood, this.bloodGeo, 0xc01a1a, (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 1, depthWrite: false }));
    for (const kind of ['grenade', 'smoke', 'flash'] as const) this.samples.add(buildThrowableMesh(kind, THROW.radius));
    this.samples.add(new THREE.Mesh(this.sparkGeo, this.smokeMat));
    const d = new THREE.Mesh(this.decalGeo, this.decalMat);
    this.samples.add(d);
    this.samples.visible = false;
    this.group.add(this.samples);
  }

  addTracer(from: THREE.Vector3, to: Vec3, enemy = false, colorOverride?: number | null): void {
    const end = tmpA.set(to[0], to[1], to[2]);
    const len = from.distanceTo(end);
    if (len < 0.5) return;
    const m = this.tracers.take();
    const mat = m.material;
    mat.color.setHex(colorOverride ?? (enemy ? ENEMY : ALLY));
    mat.opacity = 0.9;
    m.scale.set(1, 1, len);
    m.position.copy(from).add(end).multiplyScalar(0.5);
    m.lookAt(end);
    this.add(m, TRACER_LIFE, (k) => (mat.opacity = 0.9 * k));
  }

  /** 봇 총구 화염(팀 색이 섞인 짧은 빛) */
  addMuzzleFlash(pos: Vec3, enemy: boolean): void {
    const m = this.muzzles.take();
    const mat = m.material;
    mat.color.setHex(enemy ? 0xffb27a : 0xbfd8ff);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    this.add(m, MUZZLE_LIFE, (k) => {
      mat.opacity = k;
      m.scale.setScalar(0.6 + 0.4 * k);
    });
  }

  addImpact(point: Vec3, normal: Vec3): void {
    const n = tmpB.set(normal[0], normal[1], normal[2]);
    let d = this.decals[this.decalNext];
    if (!d) {
      d = new THREE.Mesh(this.decalGeo, this.decalMat);
      this.decals[this.decalNext] = d;
      this.group.add(d);
    }
    this.decalNext = (this.decalNext + 1) % MAX_DECALS;
    d.visible = true;
    d.position.set(point[0], point[1], point[2]).addScaledVector(n, 0.004);
    d.quaternion.setFromUnitVectors(Z_AXIS, n);
    const spark = this.sparks.take();
    spark.position.copy(d.position);
    this.add(spark, 0.07, (k) => {
      spark.material.opacity = k;
      spark.scale.setScalar(1 + (1 - k) * 1.5);
    });
  }

  /**
   * 피격 입자(§H1-1): 맞은 자리에서 탄이 날아간 쪽(dir, 수평 단위 벡터)으로 검붉은 조각이 튄다. 머리는 더 많이.
   */
  addBlood(point: Vec3, dirX: number, dirZ: number, head: boolean): void {
    const n = head ? 12 : 6;
    for (let i = 0; i < n; i++) {
      const m = this.blood.take();
      const mat = m.material;
      const sp = 1.2 + Math.random() * 1.8;
      const vx = dirX * sp + (Math.random() - 0.5) * 1.6;
      const vy = 0.3 + Math.random() * 1.1;
      const vz = dirZ * sp + (Math.random() - 0.5) * 1.6;
      const x0 = point[0], y0 = point[1], z0 = point[2];
      const s0 = (head ? 0.9 : 0.7) + Math.random() * 0.6;
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      m.position.set(x0, y0, z0);
      m.scale.setScalar(s0);
      this.add(m, BLOOD_LIFE, (k) => {
        const t = BLOOD_LIFE * (1 - k);
        m.position.set(x0 + vx * t, y0 + vy * t - 0.5 * BLOOD_GRAVITY * t * t, z0 + vz * t);
        m.scale.setScalar(s0 * (0.5 + 0.5 * k));
        mat.opacity = Math.min(1, k * 2);
      });
    }
  }

  /** 라운드·모드가 바뀔 때 탄흔을 지운다 */
  clearDecals(): void {
    for (const d of this.decals) d.visible = false;
  }

  /**
   * 폭발: 빛(PointLight)은 쓰지 않는다. 빛 개수가 바뀌면 모든 재질 셰이더를 다시 만들어 화면이 멈추고,
   * 늘 켜 두면 화면 모든 점의 계산이 늘어난다. 대신 밝은 공을 크게 터뜨린다.
   */
  addExplosion(pos: Vec3, scale = 1): void {
    const ball = this.blasts.take();
    const mat = ball.material;
    ball.position.set(pos[0], pos[1], pos[2]);
    this.add(ball, EXPLOSION_LIFE * Math.sqrt(scale), (k) => {
      ball.scale.setScalar((0.3 + (1 - k) * 2.6) * scale);
      mat.opacity = k;
    });
  }

  addFlashBurst(pos: Vec3): void {
    const ball = this.bursts.take();
    const mat = ball.material;
    ball.scale.setScalar(0.6);
    ball.position.set(pos[0], pos[1], pos[2]);
    this.add(ball, 0.25, (k) => (mat.opacity = k));
  }

  /** 풀 메시를 다시 쓸 때는 앞선 수명 기록을 지운다(먼저 꺼져 버리지 않게) */
  private add(obj: THREE.Object3D, life: number, update?: (k: number) => void): void {
    const i = this.timed.findIndex((t) => t.obj === obj);
    if (i >= 0) this.timed.splice(i, 1);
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
        g.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        });
      }
    }

    let w = 0;
    for (const t of this.timed) {
      t.life -= dt;
      const k = Math.max(0, t.life / t.total);
      t.update?.(k);
      if (t.life <= 0) t.obj.visible = false;
      else this.timed[w++] = t;
    }
    this.timed.length = w;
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
