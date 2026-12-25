/**
 * 카람빗 "어둠" 스킨 1인칭 모델(시제품, 사용자가 마음에 들 때까지 수정 중).
 * 검은 흑요석 칼날 + 보라 빛 칼날·균열 + 어둠 연기. 집게손가락이 고리에 걸려 있고, 꺼낼 때 고리를 축으로 돈다.
 * 좌표: 뷰모델 모델 좌표(-Z 앞, +Y 위, +X 오른쪽). 'blade' 부품의 축 = 고리 중심.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BillboardPool, type Piece } from '../instance-pool';
import { karambitHand, openLeftHand } from './arms';

export const KARAMBIT_RING = new THREE.Vector3(0, 0.058, 0);
/** 칼·주먹을 얼마나 돌리고 키울지(칼날 옆면이 보이게) */
export const KARAMBIT_POSE = { yaw: 1.35, roll: 0.22, scale: 1.45 };

const OBSIDIAN = new THREE.MeshStandardMaterial({ color: 0x0d0b12, metalness: 0.75, roughness: 0.22 });
const OBSIDIAN_DULL = new THREE.MeshStandardMaterial({ color: 0x1a1522, metalness: 0.5, roughness: 0.45 });
const VOID_GLOW = new THREE.MeshStandardMaterial({ color: 0xc58bff, emissive: 0xa646ff, emissiveIntensity: 2.2, roughness: 0.4 });
const VOID_DIM = new THREE.MeshStandardMaterial({ color: 0x5a2a8a, emissive: 0x6a1fc0, emissiveIntensity: 1.2, roughness: 0.5 });

/**
 * 칼날: 거의 원에 가까운 초승달(v2, 사용자 요청: 두껍게, 더 구부려 원 느낌).
 * 손잡이 아래 끝(원점)에서 아래로 내려가 앞으로 돌고 다시 위로 말려 올라간다. 오목한 안쪽이 날.
 * (앞 f, 위 v) 좌표, 중심선은 반지름 BLADE.r 원
 */
export const BLADE = { r: 0.052, sweep: 3.05, width: 0.034, depth: 0.008 };
/**
 * 칼날이 시작하는 자리와 기울기(1.0.0, 사용자 참고 사진): 고리는 주먹 맨 위, 손잡이는 주먹 속을 지나고
 * 칼날은 새끼손가락 아래로 나와 왼쪽 위로 휜다
 */
const BLADE_ROOT = new THREE.Vector3(-0.006, 0.058 - 0.07, 0.006);
const BLADE_TILT = 0.75;

/** u(0 뿌리..1 끝)에서 중심선 각도와 폭 */
function bladeAt(u: number): { a: number; w: number } {
  return { a: Math.PI + u * BLADE.sweep, w: BLADE.width * Math.pow(1 - u, 0.7) };
}
/** u, 안팎(o: +1 바깥 등, -1 안쪽 날, 0 중심선) → (f, v) */
function bladeFV(u: number, o: number): [number, number] {
  const { a, w } = bladeAt(u);
  const rr = BLADE.r + (o * w) / 2;
  return [BLADE.r + Math.cos(a) * rr, Math.sin(a) * rr];
}

/** (f, v) → 모델 좌표 */
function bladePoint(f: number, v: number, x = 0): THREE.Vector3 {
  return new THREE.Vector3(x, v, -f);
}

function bladeMesh(): THREE.Mesh {
  const s = new THREE.Shape();
  const N = 40;
  const [f0, v0] = bladeFV(0, 1);
  s.moveTo(f0, v0);
  for (let i = 1; i <= N; i++) s.lineTo(...bladeFV(i / N, 1));
  for (let i = N; i >= 0; i--) s.lineTo(...bladeFV(i / N, -1));
  const depth = BLADE.depth;
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0018, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(geo, OBSIDIAN);
  m.rotation.y = Math.PI / 2; // 모양의 +x(앞) → 모델 -z
  return m;
}

function tube(points: THREE.Vector3[], r: number, mat: THREE.Material): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 32, r, 5, false), mat);
}

function smokeTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface Wisp { s: Piece; base: THREE.Vector3; glow: boolean; phase: number; speed: number; side: number }

export interface KarambitRig {
  /** 고리를 축으로 도는 부품(칼 전체) */
  spin: THREE.Object3D;
  /** 손가락 쥐기(0 편 손 .. 1 꽉 쥔 손). 집게손가락은 고리에 걸린 채 그대로 */
  setGrip(k: number): void;
  /** 비어 있는 왼손(카메라 좌표에 둔다. viewmodel.ts가 자리를 잡는다) */
  left: THREE.Group | null;
  /** 연기·빛 움직이기(초). 조각은 camera를 본다 */
  animate(dt: number, camera: THREE.Camera): void;
}

/** 안 움직이는 조각을 재질마다 하나로 합친다(조각마다 따로 그리면 그리기 호출이 스무 번 넘게 든다) */
function fuse(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()) as THREE.BufferGeometry;
    geo.deleteAttribute('uv');
    geo.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    const mat = o.material as THREE.Material;
    byMat.set(mat, [...(byMat.get(mat) ?? []), geo]);
  });
  root.clear();
  for (const [mat, geos] of byMat) root.add(new THREE.Mesh(mergeGeometries(geos)!, mat));
}

/** g에 카람빗과 오른손·팔을 붙이고 움직일 부품을 돌려준다 */
export function buildKarambitVoid(outer: THREE.Group, hands = true): KarambitRig {
  // 칼과 주먹은 옆으로 돌려(칼날 옆면이 화면을 보게) 조금 크게, 팔은 바깥 좌표 그대로
  const g = new THREE.Group();
  g.rotation.set(0.1, KARAMBIT_POSE.yaw, KARAMBIT_POSE.roll);
  g.scale.setScalar(KARAMBIT_POSE.scale);
  outer.add(g);
  const pivot = new THREE.Group();
  pivot.name = 'karambitSpin';
  pivot.position.copy(KARAMBIT_RING);
  const knife = new THREE.Group();
  knife.position.copy(KARAMBIT_RING).multiplyScalar(-1);
  pivot.add(knife);
  g.add(pivot);

  // 칼날 + 빛나는 날 + 등 홈 + 균열
  const blade = new THREE.Group();
  blade.position.copy(BLADE_ROOT);
  blade.rotation.x = BLADE_TILT;
  knife.add(blade);
  blade.add(bladeMesh());
  const edgePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 30; i++) edgePts.push(bladePoint(...bladeFV(Math.min(0.985, i / 30), -0.92)));
  blade.add(tube(edgePts, 0.0026, VOID_GLOW));
  const half = BLADE.depth / 2 + 0.0019;
  for (const side of [-1, 1]) {
    const mid: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) mid.push(bladePoint(...bladeFV(0.04 + i * 0.036, 0.35), side * half));
    blade.add(tube(mid, 0.0012, VOID_DIM));
    // 균열(룬): 등 쪽에서 날 쪽으로 갈라지는 짧은 빛줄
    for (const u of [0.12, 0.27, 0.42, 0.57, 0.72]) {
      const a = bladePoint(...bladeFV(u, 0.75), side * half);
      const b = bladePoint(...bladeFV(u + 0.03, -0.2), side * half);
      blade.add(tube([a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.0015, 0)), b], 0.0007, VOID_GLOW));
    }
  }
  // 손잡이: 고리 아래에서 주먹 속을 지나 칼날까지(살짝 휜 통) + 칼날 쪽 받침
  const grip = tube([
    new THREE.Vector3(0, KARAMBIT_RING.y - 0.016, 0),
    new THREE.Vector3(-0.007, KARAMBIT_RING.y - 0.032, 0.008),
    new THREE.Vector3(-0.008, KARAMBIT_RING.y - 0.05, 0.009),
    BLADE_ROOT.clone(),
  ], 0.0085, OBSIDIAN_DULL);
  knife.add(grip);
  const guard = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), OBSIDIAN_DULL);
  guard.scale.set(0.0095, 0.012, 0.0195);
  blade.add(guard);
  // 고리(집게손가락이 들어가는 곳), 안쪽은 보라 빛
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0055, 8, 24), OBSIDIAN_DULL);
  ring.rotation.y = Math.PI / 2;
  ring.position.copy(KARAMBIT_RING);
  knife.add(ring);
  const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(0.0128, 0.0014, 6, 24), VOID_GLOW);
  ringGlow.rotation.y = Math.PI / 2;
  ringGlow.position.copy(KARAMBIT_RING);
  knife.add(ringGlow);

  blade.updateMatrix();
  const toPivot = new THREE.Matrix4().makeTranslation(knife.position.x, knife.position.y, knife.position.z).multiply(blade.matrix);
  fuse(knife);

  // (v0.10.5: 보라 점광원은 뺐다. 손 화면 모든 재질의 빛 계산이 늘어 프레임이 떨어진다)

  // 오른손(1.0.0): 집게손가락이 바깥쪽에서 고리로 들어와 몸 쪽으로 빠져나온다
  g.updateMatrix();
  const hand = hands ? karambitHand(outer, KARAMBIT_RING.clone().applyMatrix4(g.matrix)) : null;

  let left: THREE.Group | null = null;
  if (hands) {
    left = new THREE.Group();
    left.matrixAutoUpdate = false;
    openLeftHand(left);
    outer.add(left);
  }

  // 어둠 연기: 검은 연기 + 보라 빛 알갱이가 칼날을 따라 피어오른다
  const tex = smokeTexture();
  const quad = new THREE.PlaneGeometry(1, 1);
  const smoke = new BillboardPool(g, 12, quad, 0x1c0a2e, { map: tex, blending: THREE.NormalBlending });
  const glows = new BillboardPool(g, 6, quad, 0xb066ff, { map: tex });
  const wisps: Wisp[] = Array.from({ length: 18 }, (_, i) => {
    const glow = i % 3 === 0;
    const side = i % 2 ? 1 : -1;
    const base = bladePoint(...bladeFV(((i * 0.618) % 1) * 0.95, 0), side * 0.005).applyMatrix4(toPivot);
    return { s: (glow ? glows : smoke).take(), base, glow, phase: i / 18, speed: 0.6 + ((i * 37) % 10) / 14, side };
  });
  const tmp = new THREE.Vector3();
  const eye = new THREE.Camera();
  let t = 0;
  return {
    spin: pivot,
    setGrip: (k) => hand?.setGrip(k),
    left,
    animate(dt: number, camera: THREE.Camera) {
      t += dt;
      pivot.updateMatrix();
      for (const w of wisps) {
        const life = (t * w.speed * 0.9 + w.phase) % 1;
        tmp.copy(w.base).applyMatrix4(pivot.matrix);
        const drift = life * 0.06;
        w.s.position.set(tmp.x + w.side * drift * 0.35 + Math.sin((t + w.phase * 9) * 3) * 0.004, tmp.y + drift, tmp.z + drift * 0.25);
        w.s.scale.setScalar(w.glow ? 0.007 + life * 0.007 : 0.016 + life * 0.03);
        w.s.opacity = (w.glow ? 1 : 0.7) * Math.sin(life * Math.PI);
      }
      // 조각은 칼과 같은 좌표에 있으니 카메라 방향도 그 좌표로 바꾼다
      g.getWorldQuaternion(eye.quaternion).invert().multiply(camera.quaternion);
      for (const p of [smoke, glows]) {
        p.face(eye);
        p.flush();
      }
    },
  };
}
