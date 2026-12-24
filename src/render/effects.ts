/** 월드 이펙트: 예광, 탄흔, 폭발, 연막, 날아가는 투척물, 던지기 궤적. 수명은 화면 전용 값이다. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../game/map';
import type { Projectile, Smoke } from '../game/throwables';
import { GRENADE, SMOKE, THROW } from '../data/throwables';
import { BillboardPool, InstancePool } from './instance-pool';
import { buildThrowableMesh } from './models/weapons';
import { bladeGeometry } from './models/ult-weapons';

const MAX_DECALS = 64;
const TRACER_LIFE = 0.09;
/** 수류탄 폭발(1.0.0): 섬광 → 불덩이 → 충격파 고리 → 불티 → 검은 연기 */
const BLAST = { flash: 0.14, fire: 0.62, ring: 0.45, ember: 0.95, soot: 2.1, fires: 20, embers: 34, soots: 13 } as const;
/** 연막은 적 테두리 빛(renderOrder 2)보다 나중에 그려 완전히 덮는다 */
const SMOKE_ORDER = 5;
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
const POOL = { tracer: 48, muzzle: 24, spark: 40, fire: 60, ring: 3, ember: 102, soot: 39, glow: 6, burst: 3, blood: 72 } as const;
/** 피격 입자(§H1-1): 몸 6개, 머리 12개. 수명·중력은 화면 전용 */
const BLOOD_LIFE = 0.38;
const BLOOD_GRAVITY = 9;
/** 물감포의 물감 색 */
export const PAINT = [0xff4f8b, 0x35c6ff, 0xffd23e, 0x8a5bff, 0x4be08a] as const;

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

/** 뭉게뭉게한 덩어리 질감(흰색, 투명도만): 불꽃과 연기가 같이 쓴다. 코드로 그린다 */
let puffTex: THREE.CanvasTexture | null = null;
function puffTexture(): THREE.CanvasTexture {
  if (puffTex) return puffTex;
  const n = 128;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const blob = (x: number, y: number, r: number, a: number): void => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`);
    gr.addColorStop(0.5, `rgba(255,255,255,${a * 0.55})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  };
  blob(64, 64, 46, 0.75);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const d = 8 + ((i * 13) % 27);
    blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 12 + ((i * 7) % 13), 0.42);
  }
  puffTex = new THREE.CanvasTexture(c);
  return puffTex;
}

/**
 * 연막 한 덩이의 모양(판정 반경 1 기준): 반지름 안에 구 16개를 한 덩어리로. 구 바깥 끝이 판정 반경 안에 든다.
 * 맨 앞면만 칠해서 구끼리 만나는 선이 그대로 드러나므로 촘촘하게 나눈다.
 */
function smokeGeometry(): THREE.BufferGeometry {
  const n = 16;
  return mergeGeometries(Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 * 2.618;
    const r = 0.5 * ((i % 4) / 4 + 0.25);
    return new THREE.SphereGeometry(0.36 + (i % 3) * 0.07, 36, 24).translate(Math.cos(a) * r, 0.35 + (i % 5) * 0.1, Math.sin(a) * r);
  }))!;
}

/** 연막 겉면. inside(0~1): 카메라가 연막 안에 있으면 음영 없이 고른 회백색으로 칠한다(안에서 구 모양이 보이지 않게) */
function smokeSkin(inside: { value: number } = { value: 0 }): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ color: 0xb8bcc0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, emissive: 0x4a4d50 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uInside = inside;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uInside;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(0.53, 0.55, 0.56), gl_FrontFacing ? uInside : 1.0);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'smoke-skin';
  return mat;
}

interface SmokeView {
  group: THREE.Group;
  depth: THREE.Mesh;
  skin: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  inside: { value: number };
}

/** 충격파: 바깥 끝만 밝고 안쪽으로 흐려지는 고리 */
function shockTexture(): THREE.CanvasTexture {
  const n = 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0.55, 'rgba(255,255,255,0)');
  gr.addColorStop(0.86, 'rgba(255,255,255,0.45)');
  gr.addColorStop(0.95, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, n, n);
  return new THREE.CanvasTexture(c);
}

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const decal = new THREE.Object3D();

export class WorldEffects {
  readonly group = new THREE.Group();
  private timed: Timed[] = [];
  /** 탄흔: 한 번에 그린다 */
  private decals: THREE.InstancedMesh;
  private decalNext = 0;
  private projectiles = new Map<number, THREE.Mesh>();
  private smokes = new Map<number, SmokeView>();
  private smokeGeo = smokeGeometry();
  private trajectory: THREE.Line;
  private decalGeo = new THREE.CircleGeometry(0.045, 8);
  private flashGeo = new THREE.OctahedronGeometry(0.12, 0);
  /** 예광: 길이 1짜리 막대를 z로 늘린다 */
  private tracerGeo = new THREE.BoxGeometry(0.012, 0.012, 1);
  private sparkGeo = new THREE.SphereGeometry(0.04, 6, 4);
  private ballGeo = new THREE.SphereGeometry(1, 16, 12);
  private decalMat = new THREE.MeshBasicMaterial({ color: 0x1b1b1b, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  private smokeMat = smokeSkin();
  /** 연막의 가장 앞면 깊이만 먼저 적는다: 겹친 구를 모두 칠하지 않고 맨 앞 한 겹만 칠하게 */
  private smokeDepthMat = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  private tracers: InstancePool;
  private muzzles: InstancePool;
  private sparks: InstancePool;
  private fires: BillboardPool;
  private glows: BillboardPool;
  private rings: MeshPool;
  private embers: InstancePool;
  private soots: BillboardPool;
  private puffGeo = new THREE.PlaneGeometry(1, 1);
  private ringGeo = new THREE.PlaneGeometry(2, 2);
  private emberGeo = new THREE.BoxGeometry(0.035, 0.035, 0.3);
  private bursts: MeshPool;
  private blood: InstancePool;
  private drops: InstancePool;
  private blades: InstancePool;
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
    this.tracers = new InstancePool(this.group, POOL.tracer, this.tracerGeo, ALLY);
    this.muzzles = new InstancePool(this.group, POOL.muzzle, this.flashGeo, 0xffffff);
    this.sparks = new InstancePool(this.group, POOL.spark, this.sparkGeo, 0xffe2a0);
    this.soots = new BillboardPool(this.group, POOL.soot, this.puffGeo, 0xffffff, { map: puffTexture(), blending: THREE.NormalBlending });
    this.fires = new BillboardPool(this.group, POOL.fire, this.puffGeo, 0xffffff, { map: puffTexture(), blending: THREE.NormalBlending, order: 1 });
    this.glows = new BillboardPool(this.group, POOL.glow, this.puffGeo, 0xffffff, { map: puffTexture(), order: 1 });
    const shock = shockTexture();
    this.rings = new MeshPool(this.group, POOL.ring, this.ringGeo, 0xffdfae, (c) => new THREE.MeshBasicMaterial({ map: shock, color: c, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.embers = new InstancePool(this.group, POOL.ember, this.emberGeo, 0xffb347);
    this.bursts = new MeshPool(this.group, POOL.burst, this.ballGeo, 0xffffff);
    this.blood = new InstancePool(this.group, POOL.blood, this.bloodGeo, 0xc01a1a, { blending: THREE.NormalBlending });
    this.drops = new InstancePool(this.group, 110, this.sparkGeo, 0xffffff, { blending: THREE.NormalBlending });
    // 던지는 쪽(+z)을 앞으로 돌린 칼날
    const blade = bladeGeometry().rotateY(Math.PI);
    blade.deleteAttribute('color');
    this.blades = new InstancePool(this.group, 24, blade, 0xdff8ff, { blending: THREE.NormalBlending });
    for (const kind of ['grenade', 'smoke', 'flash', 'molotov', 'rocket'] as const) this.samples.add(buildThrowableMesh(kind, THROW.radius));
    this.samples.add(new THREE.Mesh(this.sparkGeo, this.smokeMat), new THREE.Mesh(this.sparkGeo, this.smokeDepthMat));
    this.decals = new THREE.InstancedMesh(this.decalGeo, this.decalMat, MAX_DECALS);
    this.decals.count = 0;
    this.decals.frustumCulled = false;
    this.group.add(this.decals);
    this.samples.visible = false;
    this.group.add(this.samples);
  }

  addTracer(from: THREE.Vector3, to: Vec3, enemy = false, colorOverride?: number | null): void {
    const end = tmpA.set(to[0], to[1], to[2]);
    const len = from.distanceTo(end);
    if (len < 0.5) return;
    const m = this.tracers.take();
    m.color.setHex(colorOverride ?? (enemy ? ENEMY : ALLY));
    m.opacity = 0.9;
    m.scale.set(1, 1, len);
    m.position.copy(from).add(end).multiplyScalar(0.5);
    m.lookAt(end);
    this.add(m, TRACER_LIFE, (k) => (m.opacity = 0.9 * k));
  }

  /** 봇 총구 화염(팀 색이 섞인 짧은 빛) */
  addMuzzleFlash(pos: Vec3, enemy: boolean): void {
    const m = this.muzzles.take();
    m.color.setHex(enemy ? 0xffb27a : 0xbfd8ff);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    this.add(m, MUZZLE_LIFE, (k) => {
      m.opacity = k;
      m.scale.setScalar(0.6 + 0.4 * k);
    });
  }

  addImpact(point: Vec3, normal: Vec3): void {
    const n = tmpB.set(normal[0], normal[1], normal[2]);
    decal.position.set(point[0], point[1], point[2]).addScaledVector(n, 0.004);
    decal.quaternion.setFromUnitVectors(Z_AXIS, n);
    decal.updateMatrix();
    this.decals.setMatrixAt(this.decalNext, decal.matrix);
    this.decals.instanceMatrix.needsUpdate = true;
    this.decals.count = Math.max(this.decals.count, this.decalNext + 1);
    this.decalNext = (this.decalNext + 1) % MAX_DECALS;
    const spark = this.sparks.take();
    spark.position.copy(decal.position);
    this.add(spark, 0.07, (k) => {
      spark.opacity = k;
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
        m.opacity = Math.min(1, k * 2);
      });
    }
  }

  /** 라운드·모드가 바뀔 때 탄흔을 지운다 */
  clearDecals(): void {
    this.decals.count = 0;
    this.decalNext = 0;
  }

  /**
   * 폭발: 빛(PointLight)은 쓰지 않는다. 빛 개수가 바뀌면 모든 재질 셰이더를 다시 만들어 화면이 멈추고,
   * 늘 켜 두면 화면 모든 점의 계산이 늘어난다. 대신 겹친 불꽃·빛무리로 밝게 보인다.
   */
  addExplosion(pos: Vec3, scale = 1): void {
    const [x, y, z] = pos;
    const slow = Math.sqrt(scale);
    const out = (k: number): number => 1 - k * k * k;
    // 번쩍: 짧은 흰 섬광 + 주황 빛무리
    const flash = this.glows.take();
    flash.spin = Math.random() * Math.PI * 2;
    flash.position.set(x, y + 0.6 * scale, z);
    flash.color.setHex(0xfff3d0);
    this.add(flash, BLAST.flash * slow, (k) => {
      flash.scale.setScalar((5 + (1 - k) * 5) * scale);
      flash.opacity = k;
    });
    const glow = this.glows.take();
    glow.spin = Math.random() * Math.PI * 2;
    glow.position.set(x, y + 0.9 * scale, z);
    glow.color.setHex(0xff7a22);
    this.add(glow, BLAST.fire * slow, (k) => {
      glow.scale.setScalar((7 + (1 - k) * 4) * scale);
      glow.opacity = k * k * 0.55;
    });
    // 불덩이: 사방으로 부풀며 솟고, 노랑 → 주황 → 검붉은색으로 식는다
    for (let i = 0; i < BLAST.fires; i++) {
      const m = this.fires.take();
      m.spin = Math.random() * Math.PI * 2;
      const a = (i / BLAST.fires) * Math.PI * 2 * 2.618;
      const far = (0.3 + Math.random() * 2.1) * scale;
      const up = (0.4 + Math.random() * 2.3) * scale;
      const size = (1.5 + Math.random() * 1.6) * scale;
      const heat = 0.75 + Math.random() * 0.25;
      this.add(m, BLAST.fire * slow * (0.65 + Math.random() * 0.35), (k) => {
        const u = out(k);
        const h = k * heat;
        m.position.set(x + Math.cos(a) * far * u, y + 0.25 + up * u, z + Math.sin(a) * far * u);
        m.scale.setScalar(size * (0.4 + u * 0.9));
        m.color.setRGB(0.35 + 0.65 * Math.min(1, h * 2), 0.03 + 0.72 * h * h, 0.01 + 0.3 * h ** 4);
        m.opacity = Math.min(1, k * 2.2);
      });
    }
    // 충격파: 바닥을 훑으며 피해 범위까지 퍼진다
    const ring = this.rings.take();
    ring.position.set(x, y + 0.08, z);
    ring.rotation.set(-Math.PI / 2, 0, 0);
    this.add(ring, BLAST.ring * slow, (k) => {
      ring.scale.setScalar(0.5 + out(k) * 1.05 * (scale > 1 ? 3.4 * scale : GRENADE.radius));
      ring.material.opacity = k * 0.7;
    });
    // 불티: 포물선으로 튀는 밝은 조각
    for (let i = 0; i < BLAST.embers; i++) {
      const m = this.embers.take();
      const a = Math.random() * Math.PI * 2;
      const sp = (4 + Math.random() * 8) * slow;
      const vx = Math.cos(a) * sp;
      const vz = Math.sin(a) * sp;
      const vy = (3 + Math.random() * 6.5) * slow;
      const life = BLAST.ember * slow * (0.55 + Math.random() * 0.45);
      this.add(m, life, (k) => {
        const t = life * (1 - k);
        const fall = vy - 14 * t;
        m.position.set(x + vx * t, Math.max(y - 0.05, y + vy * t - 7 * t * t), z + vz * t);
        m.lookAt(tmpA.set(m.position.x + vx, m.position.y + fall, m.position.z + vz));
        m.scale.setScalar(slow * (0.5 + 0.5 * k));
        m.opacity = Math.min(1, k * 1.8);
      });
    }
    // 검은 연기: 불이 꺼진 자리에서 천천히 솟아 흩어진다
    for (let i = 0; i < BLAST.soots; i++) {
      const m = this.soots.take();
      m.spin = Math.random() * Math.PI * 2;
      const a = (i / BLAST.soots) * Math.PI * 2;
      const far = (0.4 + Math.random() * 1.1) * scale;
      const up = (1.2 + Math.random() * 1.6) * scale;
      const size = (2 + Math.random() * 1.6) * scale;
      const tone = 0.05 + Math.random() * 0.09;
      m.color.setRGB(tone * 1.1, tone, tone * 0.95);
      this.add(m, BLAST.soot * slow * (0.7 + Math.random() * 0.3), (k) => {
        const u = 1 - k * k;
        m.position.set(x + Math.cos(a) * far * (0.4 + u), y + 0.2 + up * u, z + Math.sin(a) * far * (0.4 + u));
        m.scale.setScalar(size * (0.5 + u * 1.1));
        m.opacity = Math.min(1, (1 - k) * 5) * Math.min(1, k * 1.4) * 0.8;
      });
    }
  }

  /** 포탄 꼬리의 물감 방울과 옅은 연기 */
  private drip(p: Projectile): void {
    const m = this.drops.take();
    const [x, y, z] = [p.x + (Math.random() - 0.5) * 0.12, p.y + (Math.random() - 0.5) * 0.12, p.z + (Math.random() - 0.5) * 0.12];
    m.color.setHex(PAINT[Math.floor(Math.random() * PAINT.length)]!);
    this.add(m, 0.45, (k) => {
      m.position.set(x, y - (1 - k) ** 2 * 0.9, z);
      m.scale.setScalar(0.5 + k * 0.9);
      m.opacity = Math.min(1, k * 2);
    });
  }

  /** 물감포 폭발: 색색의 물감 구름과 튀는 방울, 퍼지는 고리(얼룩은 ult-view가 벽과 바닥에 남긴다) */
  addPaintBlast(pos: Vec3, normal: Vec3): void {
    const [x, y, z] = pos;
    const flash = this.glows.take();
    flash.position.set(x, y, z);
    flash.color.setHex(0xffffff);
    this.add(flash, 0.13, (k) => {
      flash.scale.setScalar(4 + (1 - k) * 5);
      flash.opacity = k;
    });
    for (let i = 0; i < 26; i++) {
      const m = this.soots.take();
      m.spin = Math.random() * Math.PI * 2;
      m.color.setHex(PAINT[i % PAINT.length]!);
      const a = i * 2.4;
      const up = (i / 26) * 2 - 1;
      const far = (1.1 + Math.random() * 1.5) * Math.sqrt(1 - up * up * 0.7);
      const size = 1.3 + Math.random() * 1.3;
      const [dx, dy, dz] = [Math.cos(a) * far + normal[0] * 0.8, up * 1.5 + 0.5 + normal[1] * 0.6, Math.sin(a) * far + normal[2] * 0.8];
      this.add(m, 0.5 + Math.random() * 0.45, (k) => {
        const u = 1 - k * k * k;
        m.position.set(x + dx * u, y + dy * u, z + dz * u);
        m.scale.setScalar(size * (0.35 + u));
        m.opacity = Math.min(1, k * 1.5) * 0.92;
      });
    }
    const ring = this.rings.take();
    ring.position.set(x, y + 0.05, z);
    ring.rotation.set(-Math.PI / 2, 0, 0);
    this.add(ring, 0.4, (k) => {
      ring.scale.setScalar(0.5 + (1 - k * k * k) * 5);
      ring.material.opacity = k * 0.75;
    });
    for (let i = 0; i < 46; i++) {
      const m = this.drops.take();
      m.color.setHex(PAINT[i % PAINT.length]!);
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 7;
      const vx = Math.cos(a) * sp + normal[0] * 3;
      const vz = Math.sin(a) * sp + normal[2] * 3;
      const vy = 2 + Math.random() * 6;
      const life = 0.55 + Math.random() * 0.45;
      const size = 1 + Math.random() * 2.2;
      this.add(m, life, (k) => {
        const t = life * (1 - k);
        m.position.set(x + vx * t, y + vy * t - 8 * t * t, z + vz * t);
        m.scale.setScalar(size * (0.4 + 0.6 * k));
        m.opacity = Math.min(1, k * 2.5);
      });
    }
  }

  /** 던져진 칼날 하나가 끝점까지 날아간다(판정은 이미 났다) */
  addBlade(from: THREE.Vector3, to: Vec3): void {
    const m = this.blades.take();
    const start = from.clone();
    const end = new THREE.Vector3(...to);
    const len = Math.max(0.3, start.distanceTo(end));
    m.position.copy(start);
    m.lookAt(end);
    const q = m.quaternion.clone();
    const life = Math.min(0.5, len / 90) + 0.25;
    const fly = Math.min(0.5, len / 90);
    this.add(m, life, (k) => {
      const t = life * (1 - k);
      m.position.lerpVectors(start, end, Math.min(1, t / fly));
      m.quaternion.copy(q);
      m.scale.setScalar(2.1);
      // 꽂힌 뒤 잠깐 남았다 사라진다
      m.opacity = Math.min(1, (life - t) / 0.15);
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
  sync(projectiles: readonly Projectile[], smokes: readonly Smoke[], dt: number, camera: THREE.Camera): void {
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
      if (p.kind === 'rocket') {
        // 앞을 보고 돌며 날아가고 물감 방울을 흘린다
        m.lookAt(tmpA.set(p.x + p.vx, p.y + p.vy, p.z + p.vz));
        m.rotateZ((performance.now() / 1000) * 9);
        this.drip(p);
      } else m.rotation.x += dt * Math.hypot(p.vx, p.vz) * 3;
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
      let v = this.smokes.get(s.id);
      if (!v) {
        v = this.buildSmoke(s);
        this.smokes.set(s.id, v);
        this.group.add(v.group);
      }
      const age = SMOKE.duration - s.left;
      const grow = Math.min(1, age / 1.0);
      const fade = Math.min(1, s.left / 2);
      v.group.scale.setScalar(s.radius * (0.3 + 0.7 * grow));
      const c = v.group.position;
      const size = v.group.scale.x;
      const deep = 1 - tmpA.set(c.x, c.y + size * 0.5, c.z).distanceTo(camera.position) / size;
      v.inside.value = Math.max(0, Math.min(1, deep * 5));
      // 한 겹만 칠하므로, 여러 겹이 겹쳐 짙던 만큼 짙게. 다 피었을 때는 완전히 안 비친다
      v.skin.material.opacity = 1 - (1 - fade) ** 5;
    }
    for (const [id, v] of this.smokes) {
      if (!liveSmoke.has(id)) {
        this.group.remove(v.group);
        this.smokes.delete(id);
        v.skin.material.dispose();
      }
    }
    // 먼 연막부터 하나씩: 앞의 연막이 걷히는 중이어도 뒤의 연막이 제대로 비친다
    const far = (v: SmokeView): number => v.group.position.distanceToSquared(camera.position);
    [...this.smokes.values()].sort((p, q) => far(q) - far(p)).forEach((v, i) => {
      v.depth.renderOrder = SMOKE_ORDER + i * 0.02;
      v.skin.renderOrder = SMOKE_ORDER + i * 0.02 + 0.01;
    });

    let w = 0;
    for (const t of this.timed) {
      t.life -= dt;
      const k = Math.max(0, t.life / t.total);
      t.update?.(k);
      if (t.life <= 0) t.obj.visible = false;
      else this.timed[w++] = t;
    }
    this.timed.length = w;
    for (const p of [this.soots, this.fires, this.glows]) {
      p.face(camera);
      p.flush();
    }
    for (const p of [this.tracers, this.muzzles, this.sparks, this.embers, this.blood, this.drops, this.blades]) p.flush();
  }

  private buildSmoke(s: Smoke): SmokeView {
    const group = new THREE.Group();
    group.position.set(s.x, s.y, s.z);
    const depth = new THREE.Mesh(this.smokeGeo, this.smokeDepthMat);
    const inside = { value: 0 };
    const skin = new THREE.Mesh(this.smokeGeo, smokeSkin(inside));
    group.add(depth, skin);
    return { group, depth, skin, inside };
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
