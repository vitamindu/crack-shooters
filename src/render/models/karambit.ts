/**
 * 카람빗 "어둠" 스킨 1인칭 모델(시제품, 사용자가 마음에 들 때까지 수정 중).
 * 검은 흑요석 칼날 + 보라 빛 칼날·균열 + 어둠 연기. 집게손가락이 고리에 걸려 있고, 꺼낼 때 고리를 축으로 돈다.
 * 좌표: 뷰모델 모델 좌표(-Z 앞, +Y 위, +X 오른쪽). 'blade' 부품의 축 = 고리 중심.
 */
import * as THREE from 'three';

export const KARAMBIT_RING = new THREE.Vector3(0, 0.058, 0);
/** 칼·주먹을 얼마나 돌리고 키울지(칼날 옆면이 보이게) */
export const KARAMBIT_POSE = { yaw: 1.3, roll: 0.22, scale: 1.45 };

const OBSIDIAN = new THREE.MeshStandardMaterial({ color: 0x0d0b12, metalness: 0.75, roughness: 0.22 });
const OBSIDIAN_DULL = new THREE.MeshStandardMaterial({ color: 0x1a1522, metalness: 0.5, roughness: 0.45 });
const VOID_GLOW = new THREE.MeshStandardMaterial({ color: 0xc58bff, emissive: 0xa646ff, emissiveIntensity: 2.2, roughness: 0.4 });
const VOID_DIM = new THREE.MeshStandardMaterial({ color: 0x5a2a8a, emissive: 0x6a1fc0, emissiveIntensity: 1.2, roughness: 0.5 });
const WRAP = new THREE.MeshStandardMaterial({ color: 0x1b1621, metalness: 0.05, roughness: 0.9 });
const WRAP_BAND = new THREE.MeshStandardMaterial({ color: 0x2b2236, metalness: 0.3, roughness: 0.55 });
const GLOVE = new THREE.MeshStandardMaterial({ color: 0x24262c, metalness: 0.05, roughness: 0.86 });
const KNUCKLE = new THREE.MeshStandardMaterial({ color: 0x353a44, metalness: 0.18, roughness: 0.6 });
const SKIN = new THREE.MeshStandardMaterial({ color: 0xd8a380, roughness: 0.82 });
const SLEEVE = new THREE.MeshStandardMaterial({ color: 0x1e1a26, metalness: 0.04, roughness: 0.88 });
const CUFF = new THREE.MeshStandardMaterial({ color: 0x15121b, metalness: 0.08, roughness: 0.78 });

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
export const BLADE = { r: 0.047, sweep: 4.45, width: 0.034, depth: 0.008 };
const BLADE_ROOT_Y = -0.045;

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

export interface KarambitRig {
  /** 고리를 축으로 도는 부품(칼 전체) */
  spin: THREE.Object3D;
  /** 돌릴 때 펴지는 손가락 */
  fingers: THREE.Object3D;
  /** 연기·빛 움직이기(초) */
  animate(dt: number): void;
}

/** g에 카람빗과 오른손·팔을 붙이고 움직일 부품을 돌려준다 */
export function buildKarambitVoid(outer: THREE.Group, hands = true): KarambitRig {
  // 칼과 주먹은 옆으로 돌려(칼날 옆면이 화면을 보게) 조금 크게, 팔은 바깥 좌표 그대로
  const g = new THREE.Group();
  g.rotation.set(0.1, KARAMBIT_POSE.yaw, KARAMBIT_POSE.roll);
  g.scale.setScalar(KARAMBIT_POSE.scale);
  outer.add(g);
  const pivot = new THREE.Group();
  pivot.name = 'blade';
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
  // 손잡이(아래 → 위) + 감은 띠 + 보라 상감
  box(knife, WRAP, 0.017, 0.088, 0.024, 0, -0.002, 0.002, -0.08);
  for (let i = 0; i < 5; i++) box(knife, WRAP_BAND, 0.019, 0.006, 0.026, 0, -0.032 + i * 0.016, 0.002 - (-0.032 + i * 0.016) * 0.08, -0.08);
  box(knife, VOID_DIM, 0.019, 0.07, 0.003, 0, -0.002, -0.011, -0.08);
  box(knife, OBSIDIAN_DULL, 0.02, 0.012, 0.03, 0, BLADE_ROOT_Y + 0.004, 0.001);
  // 고리(집게손가락이 들어가는 곳), 안쪽은 보라 빛
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0055, 8, 24), OBSIDIAN_DULL);
  ring.rotation.y = Math.PI / 2;
  ring.position.copy(KARAMBIT_RING);
  knife.add(ring);
  const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(0.0128, 0.0014, 6, 24), VOID_GLOW);
  ringGlow.rotation.y = Math.PI / 2;
  ringGlow.position.copy(KARAMBIT_RING);
  knife.add(ringGlow);

  // 보라 빛이 손을 물들인다
  const light = new THREE.PointLight(0xa24dff, 0.06, 0.45, 2);
  light.position.set(0.02, -0.07, -0.04);
  knife.add(light);

  const handRoot = new THREE.Group();
  handRoot.visible = hands;
  g.add(handRoot);
  const armRoot = new THREE.Group();
  armRoot.visible = hands;
  outer.add(armRoot);
  // 오른손: 집게손가락은 고리 안(축과 같이 있어 돌 때도 그대로), 나머지 손가락은 손잡이를 감싼다
  box(handRoot, GLOVE, 0.05, 0.017, 0.017, 0.01, KARAMBIT_RING.y, KARAMBIT_RING.z);
  box(handRoot, GLOVE, 0.022, 0.03, 0.03, 0.03, KARAMBIT_RING.y - 0.004, 0.006);
  const fingers = new THREE.Group();
  fingers.name = 'fingers';
  handRoot.add(fingers);
  box(fingers, GLOVE, 0.03, 0.062, 0.03, -0.012, 0.006, -0.018);
  box(fingers, KNUCKLE, 0.012, 0.058, 0.014, -0.028, 0.006, -0.012);
  box(handRoot, GLOVE, 0.05, 0.07, 0.05, 0.022, 0.006, 0.02);
  box(handRoot, KNUCKLE, 0.022, 0.02, 0.046, 0.0, 0.036, 0.012, 0.35, 0, 0.3);
  limb(armRoot, SKIN, new THREE.Vector3(0.04, -0.012, 0.03), new THREE.Vector3(0.08, -0.05, 0.12), 0.06, 0.054);
  limb(armRoot, CUFF, new THREE.Vector3(0.075, -0.045, 0.11), new THREE.Vector3(0.105, -0.075, 0.17), 0.074, 0.068);
  limb(armRoot, SLEEVE, new THREE.Vector3(0.1, -0.07, 0.16), new THREE.Vector3(0.28, -0.25, 0.56), 0.098, 0.09);

  // 어둠 연기: 검은 연기 + 보라 빛 알갱이가 칼날을 따라 피어오른다
  const tex = smokeTexture();
  const wisps: Wisp[] = [];
  for (let i = 0; i < 34; i++) {
    const glow = i % 3 === 0;
    const mat = new THREE.SpriteMaterial({
      map: tex, color: glow ? 0xb066ff : 0x1c0a2e, transparent: true, depthWrite: false,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0,
    });
    const s = new THREE.Sprite(mat);
    g.add(s);
    wisps.push({ s, glow, phase: i / 34, speed: 0.6 + ((i * 37) % 10) / 14, anchor: ((i * 0.618) % 1), side: i % 2 ? 1 : -1 });
  }
  const tmp = new THREE.Vector3();
  let t = 0;
  return {
    spin: pivot,
    fingers,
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
        const size = w.glow ? 0.007 + life * 0.007 : 0.02 + life * 0.04;
        w.s.scale.set(size, size, 1);
        const fade = Math.sin(life * Math.PI);
        (w.s.material as THREE.SpriteMaterial).opacity = (w.glow ? 1 : 0.7) * fade;
      }
      light.intensity = 0.05 + Math.sin(t * 5.3) * 0.012 + Math.sin(t * 13.1) * 0.006;
    },
  };
}
