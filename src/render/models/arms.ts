/**
 * 1인칭 손과 팔(§O O-15): 무기를 쥐는 자세마다 손 모양(hand.ts)을 만들어 소매와 함께 붙인다.
 * 좌표는 무기 모델 좌표(-Z 앞, +Y 위, +X 오른쪽). 왼손은 오른손을 좌우로 뒤집어 쓴다.
 */
import * as THREE from 'three';
import { fingerPoints, handGeometry, type HandPose } from './hand';

type V3 = readonly [number, number, number];

const HAND = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
const CUFF = new THREE.MeshStandardMaterial({ color: 0x1c222b, metalness: 0.08, roughness: 0.78 });
const SLEEVE = new THREE.MeshStandardMaterial({ color: 0x263c59, metalness: 0.04, roughness: 0.88 });
// 무기 사진(무기고)에서 손·팔을 빼도록 표시
for (const m of [HAND, CUFF, SLEEVE]) m.userData.isHand = true;

/** 손가락 끝이 드러난 반장갑인가(시제품 페이지에서만 바꿔 본다) */
export const HAND_STYLE = { fingerless: true };

/** 권총 손잡이: 집게손가락은 방아쇠, 나머지는 손잡이 앞을 감는다 */
const GRIP: HandPose = {
  index: [30, 80, 58],
  middle: [76, 84, 36],
  ring: [77, 76, 30],
  pinky: [80, 56, 4],
  thumb: [[-0.042, 0.032, -0.03], [-0.042, 0.05, -0.062], [-0.034, 0.08, -0.07]],
};
/** 총열 덮개를 아래에서 받쳐 감싼다 */
const CRADLE: HandPose = {
  index: [26, 48, 30],
  middle: [30, 52, 32],
  ring: [34, 54, 34],
  pinky: [40, 54, 34],
  thumb: [[-0.045, 0.044, -0.014], [-0.058, 0.066, -0.036], [-0.058, 0.082, -0.06]],
};
/** 권총을 쥔 오른손을 왼손이 바깥에서 감싼다 */
const WRAP: HandPose = {
  index: [48, 62, 30],
  middle: [50, 64, 32],
  ring: [52, 66, 34],
  pinky: [54, 66, 34],
  thumb: [[-0.043, 0.05, -0.016], [-0.05, 0.08, -0.026], [-0.05, 0.108, -0.03]],
};
/** 칼 손잡이를 주먹으로 쥔다 */
const FIST: HandPose = {
  index: [58, 92, 48],
  middle: [66, 94, 52],
  ring: [70, 96, 54],
  pinky: [74, 96, 54],
  thumb: [[-0.043, 0.05, -0.022], [-0.046, 0.076, -0.044], [-0.03, 0.094, -0.058]],
};
/** 집게손가락만 뻗어 버튼을 누른다 */
const POINT: HandPose = {
  index: [22, 22, 14],
  middle: [66, 86, 50],
  ring: [72, 90, 52],
  pinky: [76, 90, 52],
  thumb: [[-0.043, 0.05, -0.02], [-0.044, 0.076, -0.042], [-0.022, 0.09, -0.052]],
};

/** 검지와 중지를 모아 세우고 나머지는 접는다: 바람과 칼날을 부리는 손(GANGDU) */
const SEAL: HandPose = {
  index: [6, 7, 4],
  middle: [7, 8, 5],
  ring: [80, 94, 52],
  pinky: [82, 94, 52],
  thumb: [[-0.043, 0.048, -0.024], [-0.036, 0.07, -0.05], [-0.008, 0.08, -0.06]],
};
/** 힘을 뺀 빈손 */
const OPEN: HandPose = {
  index: [12, 24, 16],
  middle: [18, 30, 20],
  ring: [26, 36, 24],
  pinky: [32, 38, 24],
  thumb: [[-0.047, 0.044, -0.012], [-0.058, 0.072, -0.02], [-0.06, 0.1, -0.03]],
};

/** 카람빗: 집게손가락이 고리를 바깥에서 안쪽으로 감는다. k: 1 꽉 쥠, 0 살짝 폄(칼을 돌릴 때) */
export function hookPose(k: number): HandPose {
  const mix = (open: number, shut: number): number => open + (shut - open) * k;
  return {
    index: [66, 88, 46],
    middle: [mix(40, 72), mix(50, 98), mix(28, 58)],
    ring: [mix(36, 74), mix(48, 98), mix(28, 60)],
    pinky: [mix(32, 76), mix(46, 96), mix(26, 60)],
    thumb: [[-0.046, 0.046, -0.016], [mix(-0.056, -0.053), 0.078, mix(-0.022, -0.026)], [mix(-0.058, -0.053), 0.106, mix(-0.026, -0.036)]],
  };
}

/** 손가락 튕기기: 엄지 끝을 가운뎃손가락 끝에 맞댄다 */
const PINCH: HandPose = (() => {
  const middle = [48, 62, 34] as const;
  const [x, y, z] = fingerPoints('middle', middle)[3]!;
  return {
    index: [18, 34, 22], middle, ring: [74, 88, 46], pinky: [78, 88, 46],
    thumb: [[-0.046, 0.046, -0.022], [-0.042, 0.066, -0.052], [x - 0.007, y - 0.006, z - 0.007]],
  };
})();
/** 튕긴 뒤: 가운뎃손가락은 손바닥을 때리고 엄지는 집게손가락 쪽으로 미끄러진다 */
const SNAPPED: HandPose = {
  index: [8, 18, 12], middle: [80, 96, 52], ring: [78, 92, 50], pinky: [80, 92, 50],
  thumb: [[-0.046, 0.046, -0.02], [-0.05, 0.074, -0.04], [-0.034, 0.1, -0.05]],
};

const geoCache = new Map<string, THREE.BufferGeometry>();
function geometry(name: string, pose: HandPose): THREE.BufferGeometry {
  const key = `${name}:${HAND_STYLE.fingerless}`;
  let g = geoCache.get(key);
  if (!g) geoCache.set(key, (g = handGeometry(pose, HAND_STYLE)));
  return g;
}

interface Hold {
  left?: boolean;
  /** 손목에서 손가락 쪽 방향 */
  aim: V3;
  /** 손등이 보는 방향 */
  back: V3;
  /** 손의 이 점(손 좌표, 오른손 기준)이 */
  at: V3;
  /** 여기에 온다 */
  to: V3;
  /** 팔꿈치 쪽 끝 */
  elbow: V3;
  /** 있으면 팔꿈치에서 꺾여 이쪽(어깨)으로 간다(칼을 들 때) */
  shoulder?: V3;
}

/** 손 하나와 소매를 g에 붙이고 손 그룹을 돌려준다 */
function attach(g: THREE.Object3D, name: string, pose: HandPose, h: Hold): { hand: THREE.Group; mesh: THREE.Mesh } {
  const y = new THREE.Vector3(...h.aim).normalize();
  const z = new THREE.Vector3(...h.back);
  z.addScaledVector(y, -z.dot(y)).normalize();
  const x = y.clone().cross(z);
  const flip = h.left ? -1 : 1;
  const hand = new THREE.Group();
  hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  hand.position.set(...h.to).sub(new THREE.Vector3(h.at[0] * flip, h.at[1], h.at[2]).applyQuaternion(hand.quaternion));
  hand.scale.x = flip;
  const mesh = new THREE.Mesh(geometry(name, pose), HAND);
  hand.add(mesh);
  g.add(hand);
  // 소매: 손목 살을 덮고 팔꿈치로 굵어진다
  hand.updateMatrix();
  const w1 = new THREE.Vector3(0, -0.03, -0.001).applyMatrix4(hand.matrix);
  const elbow = new THREE.Vector3(...h.elbow);
  const w2 = w1.clone().addScaledVector(y, -0.03).lerp(elbow, 0.08);
  const from = h.shoulder ? w2.clone().addScaledVector(y, -0.018) : w2.clone().lerp(w1, 0.25);
  // 팔꿈치가 화면 안에 있으면 그 자리는 조금 가늘게
  const re = h.shoulder ? 0.054 : 0.062;
  g.add(taper(w1, w2, 0.035, 0.04, CUFF), taper(from, elbow, 0.043, re, SLEEVE));
  if (h.shoulder) {
    // 꺾이는 두 곳(소매 끝, 팔꿈치)은 공으로 메워 이음매가 보이지 않게 한다
    g.add(ball(from, 0.043), ball(elbow, re), taper(elbow, new THREE.Vector3(...h.shoulder), re, 0.07, SLEEVE));
  }
  return { hand, mesh };
}

function ball(at: THREE.Vector3, r: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), SLEEVE);
  m.position.copy(at);
  return m;
}

/** a에서 b로 굵어지는 둥근 통(소매) */
function taper(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, a.distanceTo(b), 16), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

/** 오른손: 손잡이를 쥐고 방아쇠에 집게손가락. (z, y) = 손잡이 자리 */
export function gripHand(g: THREE.Object3D, z: number, y: number): void {
  attach(g, 'grip', GRIP, { aim: [-0.34, 0.18, -0.92], back: [0.92, 0.12, -0.34], at: [0, 0.055, -0.029], to: [0, y - 0.042, z + 0.012], elbow: [0.24, y - 0.3, z + 0.5] });
}

/** 왼손: 총열 덮개 아래를 받친다. (x, y, z) = 덮개 밑면 가운데 */
export function supportHand(g: THREE.Object3D, x: number, y: number, z: number): void {
  attach(g, 'cradle', CRADLE, { left: true, aim: [0.52, 0.3, -0.8], back: [-0.2, -1, 0], at: [0, 0.074, -0.018], to: [x + 0.012, y + 0.012, z], elbow: [x - 0.36, y - 0.3, z + 0.54] });
}

/** 왼손: 권총을 쥔 오른손을 감싼다 */
export function pistolSupportHand(g: THREE.Object3D, z: number, y: number): void {
  attach(g, 'wrap', WRAP, { left: true, aim: [0.5, 0.2, -0.85], back: [-1, -0.2, -0.45], at: [0, 0.07, -0.02], to: [-0.03, y - 0.054, z + 0.014], elbow: [-0.34, y - 0.3, z + 0.5] });
}

/** 오른손: 칼 손잡이 */
export function knifeHand(g: THREE.Object3D): void {
  attach(g, 'fist', FIST, { aim: [-0.62, 0.42, -0.66], back: [0.75, 0.55, -0.3], at: [0, 0.078, -0.03], to: [0, 0.012, 0.036], elbow: [0.215, -0.085, 0.14], shoulder: [0.34, -0.36, 0.34] });
}

/** 폭탄을 받친 왼손 */
export function bombLeftHand(g: THREE.Object3D): void {
  attach(g, 'cradle', CRADLE, { left: true, aim: [0.4, 0.2, -0.9], back: [-0.8, -0.7, 0], at: [0, 0.074, -0.018], to: [-0.165, -0.04, 0.02], elbow: [-0.44, -0.34, 0.56] });
}

/** 키패드를 누르는 오른손(집게손가락 끝이 버튼 위) */
export function bombRightHand(g: THREE.Object3D): void {
  const tip = fingerPoints('index', POINT.index)[3]!;
  attach(g, 'point', POINT, { aim: [-0.5, -0.12, -0.85], back: [0.25, 1, -0.1], at: tip, to: [-0.004, 0.052, 0.05], elbow: [0.34, -0.2, 0.6] });
}

/** 카람빗을 들 때 비어 있는 왼손: 손등이 보이고 손가락은 오른쪽 위로 느슨하게 편다. g 좌표 = 카메라 좌표(왼손이 원점) */
export function openLeftHand(g: THREE.Object3D): void {
  attach(g, 'open', OPEN, { left: true, aim: [0.74, 0.6, -0.28], back: [-0.25, 0.25, 0.95], at: [0, 0.07, 0], to: [0, 0, 0], elbow: [-0.2, -0.1, 0.05], shoulder: [-0.29, -0.36, 0.2] });
}

/** 앵커 받침을 아래에서 쥔 오른손. g 원점 = 받침 바닥 */
export function anchorHoldHand(g: THREE.Object3D): void {
  attach(g, 'cradle', CRADLE, { aim: [-0.62, 0.3, -0.72], back: [0.35, -0.9, 0.2], at: [0, 0.074, -0.018], to: [0, 0.006, 0], elbow: [0.24, -0.2, 0.3] });
}

/** 두 손가락을 세운 손(GANGDU): 손등이 화면을 본다. g 원점 = 손바닥 가운데. 왼손은 대쉬, 오른손은 칼바람 */
export function sealHand(g: THREE.Object3D, left: boolean): void {
  const s = left ? -1 : 1;
  attach(g, 'seal', SEAL, { left, aim: [-0.3 * s, 0.86, -0.42], back: [0.3 * s, 0.36, 0.88], at: [0, 0.06, -0.01], to: [0, 0, 0], elbow: [0.13 * s, -0.27, 0.16], shoulder: [0.27 * s, -0.56, 0.3] });
}

/** 화염병 몸통을 쥔 오른손. g 원점 = 병 몸통 가운데 */
export function bottleHand(g: THREE.Object3D): void {
  attach(g, 'fist', FIST, { aim: [-0.72, 0.3, -0.62], back: [0.62, 0.1, 0.78], at: [0, 0.074, -0.046], to: [0, -0.012, 0], elbow: [0.2, -0.22, 0.16], shoulder: [0.34, -0.6, 0.36] });
}

/** 손가락을 튕기는 오른손(사용자): 엄지 쪽이 화면을 본다. g 원점 = 손가락 끝 */
export function snapHand(g: THREE.Object3D): { setSnapped(on: boolean): void } {
  const at = fingerPoints('middle', PINCH.middle)[3]!;
  const { hand, mesh } = attach(g, 'pinch', PINCH, { aim: [-0.42, 0.86, -0.28], back: [0.75, 0.3, -0.55], at, to: [0, 0, 0], elbow: [0.17, -0.27, 0.12], shoulder: [0.3, -0.5, 0.25] });
  const after = new THREE.Mesh(geometry('snapped', SNAPPED), HAND);
  after.visible = false;
  hand.add(after);
  return {
    setSnapped(on: boolean): void {
      mesh.visible = !on;
      after.visible = on;
    },
  };
}

/** 카람빗을 든 오른손. ring = 고리 한가운데 */
export function karambitHand(g: THREE.Object3D, ring: THREE.Vector3): { setGrip(k: number): void } {
  const p = fingerPoints('index', hookPose(1).index);
  const at = new THREE.Vector3(...p[1]!).lerp(new THREE.Vector3(...p[2]!), 0.45);
  const steps = [0, 0.5, 1];
  const { hand, mesh } = attach(g, 'hook2', hookPose(1), {
    aim: [-0.14, 0.16, -1], back: [1, 0.05, -0.1], at: [at.x, at.y, at.z], to: [ring.x, ring.y, ring.z], elbow: [0.205, -0.055, 0.12], shoulder: [0.33, -0.33, 0.3],
  });
  const all = steps.map((k, i) => {
    if (k === 1) return mesh;
    const m = new THREE.Mesh(geometry(`hook${i}`, hookPose(k)), HAND);
    m.visible = false;
    hand.add(m);
    return m;
  });
  return {
    setGrip(k: number): void {
      const at = Math.round(Math.max(0, Math.min(1, k)) * 2);
      all.forEach((m, i) => { m.visible = i === at; });
    },
  };
}
