/**
 * 카람빗 "어둠" 스킨 1인칭 모델(시제품, 사용자가 마음에 들 때까지 수정 중).
 * 검은 흑요석 칼날 + 보라 빛 칼날·균열 + 어둠 연기. 집게손가락이 고리에 걸려 있고, 꺼낼 때 고리를 축으로 돈다.
 * 좌표: 뷰모델 모델 좌표(-Z 앞, +Y 위, +X 오른쪽). 'blade' 부품의 축 = 고리 중심.
 */
import * as THREE from 'three';
import { fingerPoints, handGeometry, type HandPose } from './hand';

export const KARAMBIT_RING = new THREE.Vector3(0, 0.058, 0);
/** 칼·주먹을 얼마나 돌리고 키울지(칼날 옆면이 보이게) */
export const KARAMBIT_POSE = { yaw: 1.35, roll: 0.22, scale: 1.45 };

const OBSIDIAN = new THREE.MeshStandardMaterial({ color: 0x0d0b12, metalness: 0.75, roughness: 0.22 });
const OBSIDIAN_DULL = new THREE.MeshStandardMaterial({ color: 0x1a1522, metalness: 0.5, roughness: 0.45 });
const VOID_GLOW = new THREE.MeshStandardMaterial({ color: 0xc58bff, emissive: 0xa646ff, emissiveIntensity: 2.2, roughness: 0.4 });
const VOID_DIM = new THREE.MeshStandardMaterial({ color: 0x5a2a8a, emissive: 0x6a1fc0, emissiveIntensity: 1.2, roughness: 0.5 });
const GLOVE = new THREE.MeshStandardMaterial({ color: 0x3b3f48, metalness: 0.05, roughness: 0.8 });
const KNUCKLE = new THREE.MeshStandardMaterial({ color: 0x4d5360, metalness: 0.15, roughness: 0.62 });
const SKIN = new THREE.MeshStandardMaterial({ color: 0xd8a380, roughness: 0.82 });
const SLEEVE = new THREE.MeshStandardMaterial({ color: 0x1e1a26, metalness: 0.04, roughness: 0.88 });
const CUFF = new THREE.MeshStandardMaterial({ color: 0x15121b, metalness: 0.08, roughness: 0.78 });
// 무기 사진(무기고)에서 손·팔을 빼도록 표시
for (const m of [GLOVE, KNUCKLE, SKIN, SLEEVE, CUFF]) m.userData.isHand = true;

function box(g: THREE.Object3D, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}

function limb(g: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, w: number, h: number): void {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a).normalize();
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  g.add(m);
}

/**
 * 칼날: 거의 원에 가까운 초승달(v2, 사용자 요청: 두껍게, 더 구부려 원 느낌).
 * 손잡이 아래 끝(원점)에서 아래로 내려가 앞으로 돌고 다시 위로 말려 올라간다. 오목한 안쪽이 날.
 * (앞 f, 위 v) 좌표, 중심선은 반지름 BLADE.r 원
 */
export const BLADE = { r: 0.052, sweep: 3.85, width: 0.034, depth: 0.008 };
/** 손잡이 없이 고리 바로 아래에서 칼날이 시작한다(v3, 사용자 요청) */
const BLADE_ROOT_Y = 0.058 - 0.021;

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
  return new THREE.Vector3(x, BLADE_ROOT_Y + v, -f);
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
  m.position.set(0, BLADE_ROOT_Y, 0);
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

interface Wisp { s: THREE.Sprite; glow: boolean; phase: number; speed: number; anchor: number; side: number }

/** 손 시제품(§O O-15): 손을 손목 축으로 얼마나 돌리나(0 = 엄지가 위, 90 = 손등이 위)와 장갑 */
export interface KarambitGrip {
  roll: number;
  /** 손이 향하는 방향(바깥 좌표, -Z 앞) */
  aim: readonly [number, number, number];
  fingerless: boolean;
}
export const KARAMBIT_GRIPS: Record<'A' | 'B' | 'C', KarambitGrip> = {
  A: { roll: 12, aim: [-0.3, 0.3, -0.9], fingerless: false },
  B: { roll: 62, aim: [-0.34, 0.26, -0.9], fingerless: false },
  C: { roll: 38, aim: [-0.32, 0.28, -0.9], fingerless: true },
};

/** 집게손가락은 고리를 지나 뻗고, 나머지는 주먹을 쥔다. k: 1 꽉 쥠, 0 살짝 폄(칼을 돌릴 때) */
function gripPose(k: number): HandPose {
  const mix = (open: number, shut: number): number => open + (shut - open) * k;
  return {
    index: [16, 26, 30],
    middle: [mix(48, 78), mix(62, 98), mix(34, 62)],
    ring: [mix(44, 80), mix(60, 100), mix(34, 64)],
    pinky: [mix(38, 82), mix(56, 98), mix(32, 62)],
    thumb: [[-0.041, 0.05, -0.02], [mix(-0.049, -0.036), 0.083, mix(-0.03, -0.034)], [mix(-0.05, -0.018), mix(0.112, 0.1), mix(-0.036, -0.044)]],
  };
}

const HAND_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
HAND_MAT.userData.isHand = true;

/** 새 손과 팔을 붙인다. ringAt: 고리 한가운데(바깥 좌표) */
function attachHand(outer: THREE.Group, ringAt: THREE.Vector3, grip: KarambitGrip): { root: THREE.Group; setGrip(k: number): void } {
  const root = new THREE.Group();
  outer.add(root);
  const y = new THREE.Vector3(...grip.aim).normalize();
  // 엄지가 위인 손: 새끼손가락 쪽이 아래. 거기서 손목 축(y)으로 roll만큼 돌린다
  const x = new THREE.Vector3(0, -1, 0).addScaledVector(y, y.y).normalize().applyAxisAngle(y, (-grip.roll * Math.PI) / 180);
  const z = x.clone().cross(y);
  const hand = new THREE.Group();
  hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  root.add(hand);
  // 집게손가락 첫 마디 끝 가까이가 고리에 걸린다
  const p = fingerPoints('index', gripPose(1).index);
  const hold = new THREE.Vector3(...p[0]!).lerp(new THREE.Vector3(...p[1]!), 0.86);
  hand.position.copy(ringAt).sub(hold.clone().applyQuaternion(hand.quaternion));
  const steps = [0, 0.5, 1].map((k) => {
    const m = new THREE.Mesh(handGeometry(gripPose(k), { fingerless: grip.fingerless }), HAND_MAT);
    m.visible = k === 1;
    hand.add(m);
    return m;
  });
  // 소매: 손목에서 화면 오른쪽 아래로
  hand.updateMatrix();
  const w1 = new THREE.Vector3(0, -0.032, -0.001).applyMatrix4(hand.matrix);
  const back = y.clone().negate();
  const w2 = w1.clone().addScaledVector(back, 0.06).add(new THREE.Vector3(0.012, -0.012, 0));
  const w3 = w2.clone().addScaledVector(back, 0.34).add(new THREE.Vector3(0.11, -0.13, 0.05));
  root.add(taper(w1, w2, 0.037, 0.042, CUFF), taper(w2.clone().lerp(w1, 0.2), w3, 0.044, 0.066, SLEEVE));
  return {
    root,
    setGrip(k: number): void {
      const at = Math.round(Math.max(0, Math.min(1, k)) * 2);
      steps.forEach((m, i) => { m.visible = i === at; });
    },
  };
}

/** a에서 b로 굵어지는 둥근 통(소매) */
function taper(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, a.distanceTo(b), 18), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

export interface KarambitRig {
  /** 고리를 축으로 도는 부품(칼 전체) */
  spin: THREE.Object3D;
  /** 손가락 쥐기(0 편 손 .. 1 꽉 쥔 손). 집게손가락은 고리에 걸린 채 그대로 */
  setGrip(k: number): void;
  /** 연기·빛 움직이기(초) */
  animate(dt: number): void;
}

/** g에 카람빗과 오른손·팔을 붙이고 움직일 부품을 돌려준다 */
export function buildKarambitVoid(outer: THREE.Group, hands = true, grip: KarambitGrip | null = null): KarambitRig {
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
  knife.add(bladeMesh());
  const edgePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 30; i++) edgePts.push(bladePoint(...bladeFV(Math.min(0.985, i / 30), -0.92)));
  knife.add(tube(edgePts, 0.0026, VOID_GLOW));
  const half = BLADE.depth / 2 + 0.0019;
  for (const side of [-1, 1]) {
    const mid: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) mid.push(bladePoint(...bladeFV(0.04 + i * 0.036, 0.35), side * half));
    knife.add(tube(mid, 0.0012, VOID_DIM));
    // 균열(룬): 등 쪽에서 날 쪽으로 갈라지는 짧은 빛줄
    for (const u of [0.12, 0.27, 0.42, 0.57, 0.72]) {
      const a = bladePoint(...bladeFV(u, 0.75), side * half);
      const b = bladePoint(...bladeFV(u + 0.03, -0.2), side * half);
      knife.add(tube([a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.0015, 0)), b], 0.0007, VOID_GLOW));
    }
  }
  // 고리와 칼날 잇는 목
  box(knife, OBSIDIAN_DULL, 0.012, 0.01, 0.03, 0, BLADE_ROOT_Y + 0.002, 0);
  // 고리(집게손가락이 들어가는 곳), 안쪽은 보라 빛
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0055, 8, 24), OBSIDIAN_DULL);
  ring.rotation.y = Math.PI / 2;
  ring.position.copy(KARAMBIT_RING);
  knife.add(ring);
  const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(0.0128, 0.0014, 6, 24), VOID_GLOW);
  ringGlow.rotation.y = Math.PI / 2;
  ringGlow.position.copy(KARAMBIT_RING);
  knife.add(ringGlow);

  // (v0.10.5: 보라 점광원은 뺐다. 손 화면 모든 재질의 빛 계산이 늘어 프레임이 떨어진다)

  const handRoot = new THREE.Group();
  // 손등이 화면 쪽: 손을 Y축으로 반 바퀴 돌려(오른손 그대로) 손가락이 화면 쪽에서 고리를 지나
  // 칼날 목을 감고 손끝이 화면 가운데(왼쪽)를 향하게 한다
  handRoot.rotation.y = Math.PI;
  handRoot.visible = hands && !grip;
  g.add(handRoot);
  const armRoot = new THREE.Group();
  armRoot.visible = hands && !grip;
  outer.add(armRoot);
  // 오른손(v3): 마디가 있는 손가락. 집게손가락은 고리를 지나 살짝 구부러지고(돌 때 축),
  // 가운데·약지·새끼는 칼날 목을 감아 쥐며, 엄지는 위에서 고리 옆을 누른다
  const R = KARAMBIT_RING;
  // 손바닥·손등: 둥근 덩어리
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), GLOVE);
  palm.scale.set(0.016, 0.04, 0.027);
  palm.position.set(0.046, R.y - 0.03, 0.008);
  handRoot.add(palm);
  const curlers: { joints: THREE.Group[]; rest: number[] }[] = [];
  const finger = (y: number, z: number, lens: number[], curl: number[], r: number, grip: boolean) => {
    let parent: THREE.Object3D = handRoot;
    const joints: THREE.Group[] = [];
    let x = 0.03;
    for (let i = 0; i < lens.length; i++) {
      const j = new THREE.Group();
      j.position.set(i === 0 ? x : -lens[i - 1]!, i === 0 ? y : 0, i === 0 ? z : 0);
      j.rotation.y = curl[i]!;
      parent.add(j);
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(r * (1 - i * 0.08), lens[i]!, 3, 8), i === 0 ? GLOVE : KNUCKLE);
      seg.rotation.z = Math.PI / 2;
      seg.position.x = -lens[i]! / 2;
      j.add(seg);
      joints.push(j);
      parent = j;
    }
    x = 0;
    if (grip) curlers.push({ joints, rest: curl });
  };
  // 집게(고리 통과)
  finger(R.y, R.z, [0.03, 0.017, 0.014], [0, 0.5, 0.6], 0.0085, false);
  // 가운데·약지·새끼: 칼날 목을 감아 쥔다
  finger(R.y - 0.019, -0.002, [0.022, 0.016, 0.013], [0.35, 1.45, 1.25], 0.0088, true);
  finger(R.y - 0.036, 0.0, [0.021, 0.015, 0.012], [0.35, 1.45, 1.25], 0.0084, true);
  finger(R.y - 0.051, 0.003, [0.018, 0.013, 0.011], [0.4, 1.4, 1.2], 0.0076, true);
  // 엄지: 손바닥 아래쪽에서 나와 감은 손가락 위를 가로질러(손가락과 같은 쪽으로) 덮는다
  const thumb = new THREE.Group();
  thumb.position.set(0.036, R.y - 0.032, -0.016);
  thumb.rotation.set(0, Math.PI / 2 - 0.25, 0.3);
  handRoot.add(thumb);
  const t1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.022, 3, 8), GLOVE);
  t1.rotation.z = Math.PI / 2;
  t1.position.x = -0.011;
  thumb.add(t1);
  const t2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.014, 3, 8), KNUCKLE);
  t2.rotation.z = Math.PI / 2 + 0.5;
  t2.position.set(-0.03, -0.004, 0);
  thumb.add(t2);
  const setGrip = (k: number) => {
    for (const f of curlers) f.joints.forEach((j, i) => { j.rotation.y = f.rest[i]! * (0.15 + 0.85 * k); });
    thumb.rotation.z = 0.3 - (1 - k) * 0.4;
  };
  // 손목: 손바닥 아래 끝(바깥 좌표로 옮겨 팔을 잇는다)
  g.updateMatrix();
  handRoot.updateMatrix();
  const wrist = new THREE.Vector3(0.046, R.y - 0.062, 0.012).applyMatrix4(handRoot.matrix).applyMatrix4(g.matrix);
  const w2 = wrist.clone().add(new THREE.Vector3(0.035, -0.045, 0.085));
  const w3 = w2.clone().add(new THREE.Vector3(0.025, -0.03, 0.06));
  limb(armRoot, SKIN, wrist, w2, 0.05, 0.046);
  limb(armRoot, CUFF, w2.clone().lerp(wrist, 0.15), w3, 0.066, 0.06);
  limb(armRoot, SLEEVE, w3.clone().lerp(w2, 0.1), w3.clone().add(new THREE.Vector3(0.18, -0.18, 0.4)), 0.094, 0.086);

  const fresh = grip && hands ? attachHand(outer, KARAMBIT_RING.clone().applyMatrix4(g.matrix), grip) : null;

  // 어둠 연기: 검은 연기 + 보라 빛 알갱이가 칼날을 따라 피어오른다
  const tex = smokeTexture();
  const wisps: Wisp[] = [];
  for (let i = 0; i < 18; i++) {
    const glow = i % 3 === 0;
    const mat = new THREE.SpriteMaterial({
      map: tex, color: glow ? 0xb066ff : 0x1c0a2e, transparent: true, depthWrite: false,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0,
    });
    const s = new THREE.Sprite(mat);
    // 처음엔 크기 0(움직이기 전 무기 사진의 테두리 계산에 안 잡히게)
    s.scale.set(0, 0, 0);
    g.add(s);
    wisps.push({ s, glow, phase: i / 18, speed: 0.6 + ((i * 37) % 10) / 14, anchor: ((i * 0.618) % 1), side: i % 2 ? 1 : -1 });
  }
  const tmp = new THREE.Vector3();
  let t = 0;
  return {
    spin: pivot,
    setGrip: fresh ? fresh.setGrip : setGrip,
    animate(dt: number) {
      t += dt;
      g.updateMatrixWorld(true);
      for (const w of wisps) {
        const life = (t * w.speed * 0.9 + w.phase) % 1;
        tmp.copy(bladePoint(...bladeFV(w.anchor * 0.95, 0), w.side * 0.005));
        knife.localToWorld(tmp);
        g.worldToLocal(tmp);
        const drift = life * 0.06;
        w.s.position.set(tmp.x + w.side * drift * 0.35 + Math.sin((t + w.phase * 9) * 3) * 0.004, tmp.y + drift, tmp.z + drift * 0.25);
        const size = w.glow ? 0.007 + life * 0.007 : 0.016 + life * 0.03;
        w.s.scale.set(size, size, 1);
        const fade = Math.sin(life * Math.PI);
        (w.s.material as THREE.SpriteMaterial).opacity = (w.glow ? 1 : 0.7) * fade;
      }
    },
  };
}
