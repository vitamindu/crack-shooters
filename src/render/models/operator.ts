/**
 * 3인칭 캐릭터 "실사 특수부대" 모델(시제품 B 채택). 비율·히트박스(src/data/hitbox.ts)는 이전 모델과 같다.
 * 근육 실루엣의 전투복, 몰리 띠 플레이트 캐리어, 레일·귀 보호대 헬멧, 발라클라바·고글, 무릎 보호대, 전투화.
 * 양 팀 겉모습은 같고, 적은 테두리 빛(setOutline: 빨강·노랑·보라 중 설정)으로 구분한다.
 *
 * 관절(상체·머리·팔·허벅지·정강이) 7개의 조각을 모두 도형 하나로 합치고, 꼭짓점마다 관절 번호를 적어 둔다.
 * 셰이더가 그 번호의 관절 행렬로 꼭짓점을 옮기므로 캐릭터 하나가 그리기 호출 한 번이다(적 테두리·아군 실루엣도 한 번씩).
 * 색은 꼭짓점 색, 무늬는 모음 질감(아틀라스) 한 장. 도형·질감은 모두 같이 쓰고 재질만 봇마다 만든다(관절 자세·피격 번쩍임).
 * 앞쪽은 -z, 발바닥은 y=0.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HITBOX } from '../../data/hitbox';
import type { AgentId } from '../../data/agents';
import type { EnemyOutline } from '../../data/settings';
import { headGangdu } from './head-gangdu';
import { headLee } from './head-lee';
import { headPig } from './head-pig';
import { headMuseong } from './head-museong';
import { headWoo } from './head-woo';
import { headH } from './head-h';

export type Team = 'us' | 'them';
export type RigMaterial = THREE.MeshLambertMaterial;

export interface OperatorRig {
  root: THREE.Group;
  /** 쓰러짐 회전 축(발바닥 기준) */
  body: THREE.Group;
  /** 상체(호흡·움찔·비틀림) */
  upper: THREE.Group;
  /** 머리 중심 */
  headGroup: THREE.Group;
  /** 어깨 높이 축: 시선 pitch로 팔과 총이 함께 돈다 */
  arms: THREE.Group;
  legL: { hip: THREE.Group; knee: THREE.Group };
  legR: { hip: THREE.Group; knee: THREE.Group };
  /** 셰이더에 넘기는 관절(번호 순서: 상체·머리·팔·왼 허벅지·왼 정강이·오른 허벅지·오른 정강이) */
  joints: THREE.Group[];
  /** 관절 행렬(몸·테두리·실루엣이 같이 쓴다) */
  pose: { value: THREE.Matrix4[] };
  /** 이 봇만의 재질(피격 번쩍임). userData.baseEmissive에 원래 발광색 */
  mats: RigMaterial[];
  agent: AgentId;
}

/** 장비 바탕색: 팀 색을 빼고 레인저 그린으로 통일(적 구분은 테두리 빛, setOutline) */
const VEST = 0x3c4234;
const HELMET = 0x474c3f;
const PATCH = 0x6b6650;

const H = HITBOX.head;
const B = HITBOX.body;
const L = HITBOX.leg;
const LEG_H = L.max[1] - L.min[1];
const THIGH = LEG_H * 0.5;
/** 팔 축 위치(이전 모델과 같다) */
const ARMS_AT = new THREE.Vector3(0, B.max[1] - 0.1, -0.02);

// ── 도형 도우미(임시 그룹에 놓고 나중에 합친다) ─────────────────

function put(parent: THREE.Object3D, o: THREE.Object3D, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Object3D {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  parent.add(o);
  return o;
}

/** 모서리가 둥근 상자. 작은 조각(6cm 미만)은 멀리서 둥근 게 안 보여 그냥 상자(삼각형 12개) */
function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material): THREE.Mesh {
  if (Math.max(w, h, d) < 0.06) return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat);
}

function sphere(r: number, mat: THREE.Material, ws = 10, hs = 7, phiLen = Math.PI * 2, thetaStart = 0, thetaLen = Math.PI): THREE.Mesh {
  return new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs, 0, phiLen, thetaStart, thetaLen), mat);
}

function cyl(rTop: number, rBot: number, h: number, segs: number, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
}

const UP = new THREE.Vector3(0, 1, 0);

/** a에서 b까지 끝이 둥근 원뿔대(팔다리) */
function limb(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, rA: number, rB: number, mat: THREE.Material, segs = 8): void {
  const g = new THREE.Group();
  const dir = b.clone().sub(a);
  const len = dir.length();
  put(g, new THREE.Mesh(new THREE.CylinderGeometry(rB, rA, len, segs, 1, true), mat), 0, len / 2, 0);
  put(g, sphere(rA, mat, segs, 5));
  put(g, sphere(rB, mat, segs, 5), 0, len, 0);
  g.position.copy(a);
  g.quaternion.setFromUnitVectors(UP, dir.normalize());
  parent.add(g);
}

/**
 * 임시 그룹의 조각을 모두 하나의 도형으로 합친다(그 관절 기준 좌표). 꼭짓점마다 관절 번호(joint)를 적는다.
 * 조각의 색은 꼭짓점 색으로, 무늬는 모음 질감(아틀라스)의 칸으로 옮긴다.
 */
function bake(temp: THREE.Group, joint: number): THREE.BufferGeometry {
  temp.updateMatrixWorld(true);
  const geos: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  temp.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    const part = (m.material as THREE.Material).userData as PartInfo;
    const n = g.getAttribute('position').count;
    // 무늬 칸으로 UV를 옮긴다(칸 가장자리 2px는 비워 이웃 칸이 번지지 않게)
    const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
    const out = new Float32Array(n * 2);
    const [u0, v0] = tileOrigin(part.tile);
    const span = 0.5 - (2 * TILE_PAD) / ATLAS;
    for (let k = 0; k < n; k++) {
      const u = uv ? Math.min(1, Math.max(0, uv.getX(k))) : 0.5;
      const v = uv ? Math.min(1, Math.max(0, uv.getY(k))) : 0.5;
      out[k * 2] = u0 + TILE_PAD / ATLAS + u * span;
      out[k * 2 + 1] = v0 + TILE_PAD / ATLAS + v * span;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
    c.setHex(part.color);
    if (part.tile !== TILE.plain) c.multiplyScalar(1 / TILE_BASE_LINEAR);
    const col = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('joint', new THREE.BufferAttribute(new Float32Array(n).fill(joint), 1));
    geos.push(g);
  });
  return mergeGeometries(geos, false)!;
}

// ── 관절 자세를 셰이더로 ─────────────────────────────────────

const JOINTS = 7;
/** 관절 번호에 맞는 캐릭터 기준 행렬(봇마다 하나) */
type JointUniform = { value: THREE.Matrix4[] };
const JOINT_GLSL = `uniform mat4 joints[${JOINTS}];\nattribute float joint;\n`;

/** three 기본 재질의 꼭짓점을 관절 행렬로 옮긴다 */
function poseByJoint(mat: THREE.Material, joints: JointUniform): void {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.joints = joints;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${JOINT_GLSL}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3(joints[int(joint + 0.5)]) * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (joints[int(joint + 0.5)] * vec4(transformed, 1.0)).xyz;');
  };
  mat.customProgramCacheKey = () => 'op-joints';
}

const rootInverse = new THREE.Matrix4();

/** 몸·테두리·실루엣 메시: 그리기 직전에 관절 자세를 캐릭터 기준으로 옮겨 담는다 */
function posedMesh(rig: Pick<OperatorRig, 'root' | 'joints'>, geo: THREE.BufferGeometry, mat: THREE.Material, uniform: JointUniform): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.onBeforeRender = () => {
    rootInverse.copy(rig.root.matrixWorld).invert();
    rig.joints.forEach((g, i) => uniform.value[i]!.multiplyMatrices(rootInverse, g.matrixWorld));
  };
  return mesh;
}

/** 드러난 순간의 모습(MUSEONG 궁극기): 그때 자세 그대로 굳은 실루엣. 처음에 만들어 두고 freeze로 자세를 옮겨 담는다 */
export interface Ghost {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  freeze(): void;
}

export function buildGhost(rig: OperatorRig): Ghost {
  const pose: JointUniform = { value: rig.joints.map(() => new THREE.Matrix4()) };
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff3b30, transparent: true, opacity: 0, depthWrite: false, depthFunc: THREE.AlwaysDepth, fog: false, toneMapped: false,
    // 팔다리가 겹친 곳도 한 번만 칠한다
    stencilWrite: true, stencilRef: 5, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  });
  poseByJoint(mat, pose);
  const mesh = new THREE.Mesh(bodyGeometry(rig.agent), mat);
  mesh.userData.outline = 'silhouette';
  mesh.renderOrder = 7;
  mesh.visible = false;
  return {
    mesh,
    freeze() {
      // 화면 밖에 있던 사람은 자세가 계산돼 있지 않다
      rig.root.updateMatrixWorld(true);
      rootInverse.copy(rig.root.matrixWorld).invert();
      rig.joints.forEach((g, i) => pose.value[i]!.multiplyMatrices(rootInverse, g.matrixWorld));
    },
  };
}

/** 서 있거나 쓰러졌을 때 몸 전체가 드는 구(시야 밖 거르기용) */
const BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 2.2);

// ── 코드로 만든 질감(팀과 상관없는 것은 한 번만) ───────────────

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 모음 질감: 2×2 칸(민무늬·천 굵게·천 촘촘·몰리 띠). 무늬는 회색이고 색은 꼭짓점 색이 입힌다 */
const ATLAS = 512;
const TILE_PAD = 2;
const TILE = { plain: 0, fabric: 1, fabricFine: 2, molle: 3 } as const;
type TileId = (typeof TILE)[keyof typeof TILE];
/** 무늬 칸의 바탕 밝기(꼭짓점 색을 이만큼 밝혀 원래 색을 맞춘다) */
const TILE_BASE = 0.92;
/** 질감은 sRGB라 셰이더에서는 선형 값으로 곱해진다 */
const TILE_BASE_LINEAR = Math.pow((TILE_BASE + 0.055) / 1.055, 2.4);

/** 칸의 UV 원점(왼쪽 아래). 캔버스는 위가 v=1 */
function tileOrigin(tile: TileId): [number, number] {
  const col = tile % 2;
  const row = Math.floor(tile / 2);
  return [col * 0.5, 0.5 - row * 0.5];
}

function drawFabric(g: CanvasRenderingContext2D, x0: number, y0: number, size: number, seed: number, repeat: number): void {
  const r = rng(seed);
  const cell = size / repeat;
  // 한 칸 무늬를 repeat×repeat로 반복해 그린다(아틀라스는 반복 감기를 못 쓰므로)
  const spots: [number, number, number, number, boolean, number][] = [];
  for (let i = 0; i < 260; i++) spots.push([r() * cell, r() * cell, 1.5 + r() * 7, 1.5 + r() * 7, r() < 0.5, 0.03 + r() * 0.05]);
  for (let ry = 0; ry < repeat; ry++) {
    for (let rx = 0; rx < repeat; rx++) {
      const ox = x0 + rx * cell;
      const oy = y0 + ry * cell;
      for (const [x, y, w, h, dark, a] of spots) {
        g.fillStyle = `rgba(${dark ? '0,0,0' : '255,255,255'},${a})`;
        g.fillRect(ox + x, oy + y, w, h);
      }
    }
  }
  g.globalAlpha = 0.07;
  for (let y = 0; y < size; y += 2) {
    g.fillStyle = y % 4 === 0 ? '#000' : '#fff';
    g.fillRect(x0, y0 + y, size, 1);
  }
  g.globalAlpha = 1;
}

function drawMolle(g: CanvasRenderingContext2D, x0: number, y0: number, s: number, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < 220; i++) {
    g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.06})`;
    g.fillRect(x0 + r() * s, y0 + r() * s, 3 + r() * 10, 3 + r() * 10);
  }
  for (let row = 0; row < 4; row++) {
    const y = y0 + 28 + row * 60;
    g.fillStyle = 'rgba(0,0,0,0.38)';
    g.fillRect(x0, y, s, 18);
    g.fillStyle = 'rgba(255,255,255,0.1)';
    g.fillRect(x0, y, s, 4);
    for (let x = 20; x < s; x += 48) {
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(x0 + x, y - 2, 4, 22);
    }
  }
}

let atlas: THREE.Texture | null = null;
function atlasTexture(): THREE.Texture {
  if (atlas) return atlas;
  const c = document.createElement('canvas');
  c.width = c.height = ATLAS;
  const g = c.getContext('2d');
  if (g) {
    const half = ATLAS / 2;
    const base = Math.round(255 * TILE_BASE);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, half, half);
    g.fillStyle = `rgb(${base},${base},${base})`;
    g.fillRect(half, 0, half, ATLAS);
    g.fillRect(0, half, half, half);
    drawFabric(g, half, 0, half, 3, 3);
    drawFabric(g, 0, half, half, 5, 2);
    drawMolle(g, half, half, half, 9);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  atlas = t;
  return t;
}

/** 조각 정보(색·무늬 칸). 실제로 그리지는 않고 bake가 꼭짓점 색·UV로 옮긴다 */
interface PartInfo {
  color: number;
  tile: TileId;
}

function part(color: number, tile: TileId = TILE.plain): THREE.Material {
  const m = new THREE.MeshBasicMaterial();
  m.userData = { color, tile } satisfies PartInfo;
  return m;
}

type Palette = Record<'suit' | 'pants' | 'gear' | 'glove' | 'boot' | 'sole' | 'vest' | 'helmet' | 'team' | 'goggle' | 'gunDark' | 'gunMid' | 'accent', THREE.Material>;

/** 몸이 그린 픽셀에 스텐실 1을 남긴다: 테두리 빛은 그 밖(실루엣 바깥)에만 그려진다 */
const BODY_STENCIL = {
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
} as const;

function palette(): Palette {
  return {
    suit: part(0x56604f, TILE.fabric),
    pants: part(0x4a5244, TILE.fabric),
    gear: part(0x22272e, TILE.fabricFine),
    glove: part(0x262626, TILE.fabricFine),
    boot: part(0x2a2420, TILE.fabricFine),
    sole: part(0x151515),
    vest: part(VEST, TILE.molle),
    helmet: part(HELMET, TILE.fabricFine),
    team: part(PATCH),
    goggle: part(0xffb63d),
    gunDark: part(0x1f2226),
    gunMid: part(0x34393f),
    accent: part(0xb07020),
  };
}

// ── 부위 ─────────────────────────────────────────────────────

/** 상체(몸통·조끼·벨트·백팩·목). 좌표는 몸 기준 */
function buildUpper(t: THREE.Group, p: Palette): void {
  const midY = (B.min[1] + B.max[1]) / 2;
  const w = B.max[0] - B.min[0];
  const d = B.max[2] - B.min[2];
  // 허리가 잘록하고 가슴·등이 넓은 회전체(앞뒤로 눌러 납작하게)
  const prof: [number, number][] = [[0, 0], [0.17, 0], [0.165, 0.08], [0.175, 0.2], [0.205, 0.34], [0.215, 0.44], [0.19, 0.51], [0.12, 0.55], [0, 0.56]];
  const shirt = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 14), p.suit);
  shirt.scale.set(1.05, 1, 0.66);
  put(t, shirt, 0, B.min[1] - 0.01, 0);
  put(t, cyl(0.055, 0.065, 0.11, 10, p.gear), 0, B.max[1] + 0.03, 0);
  // 벨트 + 버클 + 옆 파우치
  put(t, rbox(w * 0.82, 0.07, d * 0.9, 0.03, p.gear), 0, B.min[1] + 0.035, 0);
  put(t, rbox(0.06, 0.05, 0.02, 0.008, p.accent), 0, B.min[1] + 0.035, -d * 0.47);
  for (const px of [-0.15, 0.15]) put(t, rbox(0.06, 0.08, 0.06, 0.015, p.gear), px, B.min[1] + 0.02, -0.07);
  // 플레이트 캐리어: 앞판·뒤판 + 옆 커머번드 + 어깨끈
  const vy = midY + 0.05;
  put(t, rbox(0.33, 0.33, 0.06, 0.03, p.vest), 0, vy, -0.115, -0.06);
  put(t, rbox(0.33, 0.35, 0.06, 0.03, p.vest), 0, vy, 0.115, 0.04);
  for (const side of [-1, 1]) {
    put(t, rbox(0.04, 0.2, 0.2, 0.015, p.vest), side * 0.19, vy - 0.05, 0);
    put(t, rbox(0.07, 0.025, 0.25, 0.01, p.vest), side * 0.11, B.max[1] - 0.03, 0, 0, 0, side * -0.25);
  }
  // 탄창 파우치 3개(덮개) + 무전기·안테나 + 지혈대
  for (const px of [-0.09, 0, 0.09]) {
    put(t, rbox(0.075, 0.12, 0.05, 0.016, p.gear), px, vy - 0.09, -0.16);
    put(t, rbox(0.08, 0.035, 0.054, 0.01, p.gear), px, vy - 0.03, -0.162);
  }
  put(t, rbox(0.05, 0.1, 0.035, 0.01, p.gunDark), -0.12, vy + 0.1, -0.15);
  put(t, cyl(0.004, 0.004, 0.14, 4, p.gunDark), -0.12, vy + 0.2, -0.15);
  put(t, rbox(0.1, 0.035, 0.04, 0.012, p.accent), 0.08, vy + 0.11, -0.15);
  // 팀 식별: 가슴 띠·등 패널
  put(t, rbox(0.2, 0.06, 0.012, 0.006, p.team), 0, vy + 0.11, -0.148, -0.06);
  put(t, rbox(0.22, 0.1, 0.012, 0.006, p.team), 0, vy + 0.04, 0.148, 0.04);
  // 수화 팩 + 안테나
  put(t, rbox(0.22, 0.3, 0.09, 0.035, p.gear), 0, vy, 0.19);
  put(t, cyl(0.004, 0.003, 0.3, 4, p.gunDark), 0.08, vy + 0.28, 0.2, 0.15);
}

/** 얼굴 앞(-z)을 감싸는 띠. len: 감싸는 각도(라디안) */
function faceBand(r: number, h: number, len: number, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10, 1, true, Math.PI - len / 2, len), mat);
}

/**
 * 머리·헬멧. 좌표는 머리 중심 기준.
 * 보는 방향이 한눈에 보이게 앞에만 밝은 노란 고글과 챙이 있고 뒤는 모두 어둡다(v1.0.11)
 */
function buildHead(t: THREE.Group, p: Palette): void {
  const r = H.radius;
  // 복면
  put(t, sphere(r * 0.95, p.gear, 14, 10)).scale.set(0.94, 1.08, 1);
  // 얼굴을 감싸는 큰 고글: 틀 + 렌즈
  put(t, faceBand(r, 0.096, 2.3, p.gunDark), 0, 0.002, -0.004);
  put(t, faceBand(r * 1.04, 0.078, 2, p.goggle), 0, 0.002, -0.006);
  // 헬멧 돔 + 테두리 + 앞챙 + 옆 레일 + 헤드셋 + 앞 마운트 + 뒤 배터리 + 팀 표식
  put(t, sphere(r * 1.16, p.helmet, 14, 6, Math.PI * 2, 0, Math.PI * 0.5), 0, 0.035, 0.005).scale.set(1, 0.92, 1.06);
  put(t, new THREE.Mesh(new THREE.TorusGeometry(r * 1.15, 0.008, 3, 16), p.gear), 0, 0.036, 0.005, Math.PI / 2).scale.set(1, 1.06, 1);
  put(t, new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 1.05, 0.014, 12, 1, false, Math.PI * 0.5, Math.PI), p.helmet), 0, 0.038, -0.07, 0.16).scale.set(0.95, 1, 1.05);
  for (const s of [-1, 1]) {
    put(t, rbox(0.016, 0.03, 0.12, 0.005, p.gunDark), s * r * 1.12, 0.05, 0.01);
    put(t, cyl(0.05, 0.05, 0.045, 10, p.gunDark), s * r * 1.08, -0.02, 0.02, 0, 0, Math.PI / 2);
    put(t, cyl(0.035, 0.035, 0.05, 8, p.gear), s * r * 1.12, -0.02, 0.02, 0, 0, Math.PI / 2);
  }
  put(t, rbox(0.06, 0.045, 0.035, 0.008, p.gunDark), 0, 0.115, -r * 1.05, -0.4);
  put(t, rbox(0.07, 0.04, 0.035, 0.01, p.gear), 0, 0.07, r * 1.1, 0.5);
  put(t, rbox(0.06, 0.012, 0.05, 0.005, p.team), 0, r * 1.06 + 0.03, 0.03);
}

/** 팔·장갑·견착 소총. 좌표는 팔 축(ARMS_AT) 기준 */
function buildArms(t: THREE.Group, p: Palette): void {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).sub(ARMS_AT);
  const shY = B.max[1] - 0.07;
  const sets: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
    [v(0.21, shY, 0), v(0.25, 1.13, -0.06), v(0.09, 1.2, -0.2)],
    [v(-0.21, shY, 0), v(-0.17, 1.14, -0.2), v(0, 1.24, -0.42)],
  ];
  for (const [sh, el, ha] of sets) {
    // 삼각근 + 위팔(이두) + 아래팔(손목 쪽으로 가늘게) + 팔꿈치 보호대
    put(t, sphere(0.075, p.suit, 10, 7), sh.x, sh.y - 0.01, sh.z).scale.set(1, 0.95, 1.05);
    limb(t, sh, el, 0.064, 0.05, p.suit);
    limb(t, el, ha, 0.05, 0.036, p.suit);
    put(t, sphere(0.056, p.gear, 8, 6), el.x, el.y, el.z).scale.set(1, 0.8, 1);
    // 장갑: 손바닥 + 감아쥔 손가락 + 엄지 + 너클 패드
    const hand = new THREE.Group();
    put(hand, rbox(0.06, 0.07, 0.085, 0.022, p.glove));
    put(hand, rbox(0.055, 0.03, 0.05, 0.012, p.glove), 0, -0.04, -0.03, 0.4);
    put(hand, rbox(0.024, 0.022, 0.05, 0.01, p.glove), -0.03, 0.005, -0.03, 0, 0.4);
    put(hand, rbox(0.03, 0.02, 0.05, 0.008, p.gear), 0.032, 0.012, 0);
    put(t, hand, ha.x, ha.y, ha.z);
  }
  // 소총: 리시버·핸드가드·총열·탄창·개머리판·손잡이·레일·도트 사이트·소염기·멜빵
  const g = new THREE.Group();
  put(g, rbox(0.05, 0.07, 0.27, 0.006, p.gunDark));
  put(g, rbox(0.048, 0.052, 0.22, 0.006, p.gunMid), 0, 0.004, -0.24);
  put(g, cyl(0.012, 0.012, 0.2, 8, p.gunDark), 0, 0.012, -0.44, Math.PI / 2);
  put(g, rbox(0.036, 0.13, 0.055, 0.006, p.gunDark), 0, -0.09, -0.06, 0.22);
  put(g, rbox(0.044, 0.08, 0.2, 0.006, p.gunMid), 0, -0.02, 0.21, -0.08);
  put(g, rbox(0.03, 0.09, 0.04, 0.006, p.gunDark), 0, -0.07, 0.07, 0.3);
  put(g, rbox(0.026, 0.012, 0.36, 0.003, p.gunDark), 0, 0.042, -0.1);
  put(g, rbox(0.04, 0.042, 0.06, 0.008, p.gunDark), 0, 0.07, -0.02);
  put(g, cyl(0.016, 0.014, 0.05, 8, p.gunMid), 0, 0.012, -0.56, Math.PI / 2);
  put(g, new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.006, 4, 14, Math.PI), p.gear), 0.03, -0.1, -0.02, 0, Math.PI / 2, 0);
  const at = v(0.06, 1.24, -0.3);
  put(t, g, at.x, at.y, at.z);
}

/** 허벅지(고관절 기준). side: -1 왼쪽, 1 오른쪽 */
function buildThigh(t: THREE.Group, p: Palette, side: number): void {
  limb(t, new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0, -THIGH, -0.02), 0.098, 0.068, p.pants);
  // 카고 주머니 + 오른쪽 홀스터
  put(t, rbox(0.04, 0.12, 0.1, 0.014, p.pants), side * 0.09, -THIGH * 0.56, -0.01);
  if (side > 0) put(t, rbox(0.05, 0.15, 0.09, 0.016, p.gear), 0.11, -THIGH * 0.4, 0);
}

/** 정강이·무릎 보호대·전투화(무릎 기준). 발바닥은 서 있을 때 y=0 */
function buildShin(t: THREE.Group, p: Palette): void {
  const footY = -THIGH; // 무릎에서 바닥까지
  limb(t, new THREE.Vector3(0, 0, -0.02), new THREE.Vector3(0, footY + 0.1, 0.01), 0.066, 0.05, p.pants);
  put(t, sphere(0.062, p.pants, 8, 6), 0, -0.1, 0.022).scale.set(1, 1.6, 1);
  put(t, rbox(0.1, 0.11, 0.05, 0.022, p.gear), 0, 0, -0.075, 0.1);
  put(t, rbox(0.142, 0.022, 0.13, 0.008, p.gear), 0, 0.03, -0.015);
  // 전투화: 발목 + 발등 + 앞코 + 밑창
  put(t, cyl(0.058, 0.06, 0.1, 8, p.boot), 0, footY + 0.11, 0.01);
  put(t, rbox(0.11, 0.08, 0.2, 0.035, p.boot), 0, footY + 0.055, -0.035);
  put(t, sphere(0.055, p.boot, 8, 4, Math.PI * 2, 0, Math.PI / 2), 0, footY + 0.035, -0.12).scale.set(1, 0.8, 1.1);
  put(t, rbox(0.12, 0.028, 0.23, 0.01, p.sole), 0, footY + 0.014, -0.04);
}

/** 요원 얼굴. 없으면 헬멧 쓴 대원 */
const HEADS: Partial<Record<AgentId, typeof headH>> = { h: headH, gangdu: headGangdu, lee: headLee, pig: headPig, woo: headWoo, museong: headMuseong };

/** 캐릭터 전체 도형(관절 기준 좌표 + 관절 번호). 겉모습마다 한 번만 만들어 모두 같이 쓴다. 머리만 다르다 */
const bodyGeos = new Map<AgentId, THREE.BufferGeometry>();
function bodyGeometry(agent: AgentId): THREE.BufferGeometry {
  const made = bodyGeos.get(agent);
  if (made) return made;
  const p = palette();
  const build = [
    (t: THREE.Group) => buildUpper(t, p),
    (t: THREE.Group) => {
      const head = HEADS[agent];
      if (head) head(part).forEach((m) => t.add(m));
      else buildHead(t, p);
    },
    (t: THREE.Group) => buildArms(t, p),
    (t: THREE.Group) => buildThigh(t, p, -1),
    (t: THREE.Group) => buildShin(t, p),
    (t: THREE.Group) => buildThigh(t, p, 1),
    (t: THREE.Group) => buildShin(t, p),
  ];
  const parts = build.map((f, i) => {
    const t = new THREE.Group();
    f(t);
    return bake(t, i);
  });
  // 똑같은 꼭짓점은 한 번만 계산하게 묶는다(모양은 그대로)
  const geo = mergeVertices(mergeGeometries(parts, false)!, 1e-5);
  geo.boundingSphere = BOUNDS;
  bodyGeos.set(agent, geo);
  return geo;
}

/** 봇 하나의 캐릭터: 도형·질감은 같이 쓰고 관절과 재질만 따로 만든다(자세·피격 번쩍임) */
export function buildOperator(team: Team, agent: AgentId = 'soldier'): OperatorRig {
  void team; // 양 팀 겉모습이 같다(적 구분은 setOutline)
  const root = new THREE.Group();
  const body = new THREE.Group();
  const upper = new THREE.Group();
  const headGroup = new THREE.Group();
  const arms = new THREE.Group();
  root.add(body);
  body.add(upper);
  headGroup.position.set(H.center[0], H.center[1], H.center[2]);
  arms.position.copy(ARMS_AT);
  upper.add(headGroup, arms);
  const leg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, L.max[1], 0);
    const knee = new THREE.Group();
    knee.position.set(0, -THIGH, 0);
    hip.add(knee);
    body.add(hip);
    return { hip, knee };
  };
  const legL = leg(-1);
  const legR = leg(1);
  const joints = [upper, headGroup, arms, legL.hip, legL.knee, legR.hip, legR.knee];
  const pose: JointUniform = { value: joints.map(() => new THREE.Matrix4()) };
  const mat = new THREE.MeshLambertMaterial({ map: atlasTexture(), vertexColors: true, ...BODY_STENCIL });
  mat.userData.baseEmissive = mat.emissive.getHex();
  poseByJoint(mat, pose);
  const rig: OperatorRig = { root, body, upper, headGroup, arms, legL, legR, joints, pose, mats: [mat], agent };
  const mesh = posedMesh(rig, bodyGeometry(agent), mat, pose);
  mesh.receiveShadow = true;
  // 벽보다 나중에 그려야 가려진 자리에 스텐실이 남지 않는다(실루엣·테두리가 그 표시를 쓴다)
  mesh.renderOrder = 0.5;
  root.add(mesh);
  return rig;
}

/** 봇이 빠질 때: 이 봇만 쓰던 재질을 지운다(도형·질감은 남는다) */
export function disposeOperator(rig: OperatorRig): void {
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) (m.material as THREE.Material).dispose();
  });
}

/** 피격 번쩍임: on이면 붉게, 끄면 원래 발광색으로 */
export function setHitFlash(mats: readonly RigMaterial[], on: boolean): void {
  for (const m of mats) m.emissive.setHex(on ? 0x553333 : (m.userData.baseEmissive as number));
}

// ── 적 테두리 빛 ─────────────────────────────────────────────

export type OutlineColor = EnemyOutline;
export const OUTLINE_COLORS: readonly OutlineColor[] = ['red', 'yellow', 'purple'];
export const OUTLINE_HEX: Readonly<Record<OutlineColor, number>> = { red: 0xff2d2d, yellow: 0xffd400, purple: 0xb04dff };
/** 테두리 두께(화면 높이 절반에 대한 비율: 거리·줌과 상관없이 같은 굵기). 높이 800px에서 0.003 ≈ 1.2px */
const CORE_W = 0.003;
const GLOW_W = 0.007;
/** 몸 부위의 대략적인 반지름(m). 껍데기 가장자리에서 진한 선이 끝나는 자리를 계산할 때 쓴다 */
const PART_R = 0.1;

/**
 * 뒷면만 그리는 껍데기를 빛 두께(GLOW_W)만큼 법선 방향으로 부풀린다(화면 비율 기준이라 멀어도, 스코프로 당겨도 같은 굵기).
 * 한 겹 안에서 몸 쪽 CORE_W까지는 진한 선, 그 바깥은 옅어지는 빛으로 칠한다(1.0.7: 두 겹을 한 겹으로 줄여 적을 덜 그린다).
 */
function outlineMaterial(color: number, pose: JointUniform): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, joints: pose },
    vertexShader: `
      ${JOINT_GLSL}
      varying float vFace;
      varying float vCore;
      void main() {
        mat4 jm = joints[int(joint + 0.5)];
        vec4 mv = modelViewMatrix * jm * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * mat3(jm) * normal);
        float unit = max(-mv.z, 0.6) / projectionMatrix[1][1];
        mv.xyz += n * unit * ${GLOW_W.toFixed(4)};
        vFace = abs(dot(n, normalize(-mv.xyz)));
        // 둥근 부위에서 몸 가장자리로부터 CORE_W 떨어진 곳의 법선 기울기
        float r = (${PART_R.toFixed(2)} + unit * ${CORE_W.toFixed(4)}) / (${PART_R.toFixed(2)} + unit * ${GLOW_W.toFixed(4)});
        vCore = sqrt(1.0 - r * r);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vFace;
      varying float vCore;
      void main() {
        float core = smoothstep(vCore - 0.06, vCore + 0.06, vFace);
        float a = mix(smoothstep(0.0, 0.55, vFace) * 0.55, 1.0, core);
        gl_FragColor = vec4(uColor * mix(1.6, 1.25, core), a);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    // 몸(스텐실 1) 위에는 그리지 않는다: 팔·벨트 둘레 같은 안쪽 선이 없고 바깥 테두리만 남는다
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
  });
}

/** 껍데기 도형: 꼭짓점을 합쳐 매끈한 법선을 만든다(모서리에서 테두리가 끊기지 않게). 겉모습마다 한 번만 만든다 */
const hullGeos = new Map<AgentId, THREE.BufferGeometry>();
function hullGeometry(agent: AgentId): THREE.BufferGeometry {
  const made = hullGeos.get(agent);
  if (made) return made;
  const src = bodyGeometry(agent);
  const p = new THREE.BufferGeometry();
  p.setIndex(src.index);
  p.setAttribute('position', src.getAttribute('position').clone());
  // 관절이 다르면 자리가 같아도 묶지 않는다
  p.setAttribute('joint', src.getAttribute('joint').clone());
  const hullGeo = mergeVertices(p, 1e-3);
  hullGeo.computeVertexNormals();
  hullGeo.boundingSphere = BOUNDS;
  hullGeos.set(agent, hullGeo);
  return hullGeo;
}

/** 적 테두리 빛을 켜거나(color) 끈다(null). 껍데기는 처음 켤 때 만들고 이후엔 보이기·색만 바꾼다 */
export function setOutline(rig: OperatorRig, color: OutlineColor | null): void {
  let hull = rig.root.userData.hull as THREE.Mesh | undefined;
  if (!hull) {
    if (!color) return;
    hull = posedMesh(rig, hullGeometry(rig.agent), outlineMaterial(OUTLINE_HEX[color], rig.pose), rig.pose);
    hull.userData.outline = true;
    hull.renderOrder = 2;
    rig.root.add(hull);
    rig.root.userData.hull = hull;
  }
  hull.visible = color !== null;
  if (color) ((hull.material as THREE.ShaderMaterial).uniforms.uColor!.value as THREE.Color).setHex(OUTLINE_HEX[color]);
}

// ── 아군 실루엣(1.0.0): 벽·연막에 가려진 부분만 파랗게 ──────────

const ALLY_BLUE = 0x3f9bff;

/**
 * 트랩에 걸린 상대의 열화상(§P P-11): 벽 너머로도 몸 전체가 뜨겁게 보인다. 발은 보랏빛, 몸통은 주황, 머리는 노랑.
 * 처음 부를 때(적을 만들 때) 만들어 둔다: 교전 중에 셰이더를 만들지 않게
 */
export function setThermal(rig: OperatorRig, on: boolean): void {
  let h = rig.root.userData.thermal as THREE.Mesh | undefined;
  if (!h) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, depthFunc: THREE.AlwaysDepth, fog: false, toneMapped: false,
      stencilWrite: true, stencilRef: 3, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    });
    poseByJoint(mat, rig.pose);
    const pose = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      pose.call(mat, sh, r);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vHeat;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvHeat = clamp(transformed.y / 1.7, 0.0, 1.0);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHeat;')
        .replace('#include <opaque_fragment>', `
          vec3 heat = mix(vec3(0.42, 0.06, 0.62), vec3(1.0, 0.25, 0.08), smoothstep(0.05, 0.5, vHeat));
          heat = mix(heat, vec3(1.0, 0.86, 0.25), smoothstep(0.55, 0.95, vHeat));
          outgoingLight = heat;
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'op-thermal';
    h = posedMesh(rig, bodyGeometry(rig.agent), mat, rig.pose);
    h.userData.outline = 'silhouette';
    h.renderOrder = 7;
    rig.root.add(h);
    rig.root.userData.thermal = h;
  }
  h.visible = on;
}

type SilhouetteMode = 'off' | 'wall' | 'smoke';

/** 가려진 방식에 맞춘다(깊이·스텐실 상태만 바뀌어 셰이더를 다시 만들지 않는다) */
function silhouetteState(m: THREE.Material, smoke: boolean): void {
  // 벽: 앞에 무언가 있는 픽셀만. 연막: 몸 전체를 그린다
  m.depthFunc = smoke ? THREE.AlwaysDepth : THREE.GreaterDepth;
  // 한 픽셀에 한 번만 칠한다(팔다리가 겹친 곳이 진해지지 않게)
  m.stencilRef = smoke ? 2 : 0;
  m.stencilFunc = smoke ? THREE.NotEqualStencilFunc : THREE.EqualStencilFunc;
  m.stencilZPass = smoke ? THREE.ReplaceStencilOp : THREE.IncrementStencilOp;
}

/** 아군 실루엣: off = 숨김, wall = 벽 뒤 부분만, smoke = 연막에 가려져 몸 전체. 처음 부를 때 만들어 둔다(교전 중에 셰이더를 만들지 않게) */
export function setSilhouette(rig: OperatorRig, mode: SilhouetteMode): void {
  let h = rig.root.userData.silhouette as THREE.Mesh | undefined;
  if (!h) {
    const mat = new THREE.MeshBasicMaterial({
      color: ALLY_BLUE, transparent: true, opacity: 0.5, depthWrite: false, fog: false, toneMapped: false, stencilWrite: true,
    });
    poseByJoint(mat, rig.pose);
    h = posedMesh(rig, bodyGeometry(rig.agent), mat, rig.pose);
    h.userData.outline = 'silhouette';
    // 연막(5)보다 나중에
    h.renderOrder = 6;
    rig.root.add(h);
    rig.root.userData.silhouette = h;
  }
  if (rig.root.userData.silhouetteMode === mode) return;
  rig.root.userData.silhouetteMode = mode;
  h.visible = mode !== 'off';
  if (mode !== 'off') silhouetteState(h.material as THREE.Material, mode === 'smoke');
}
