/**
 * 3인칭 캐릭터 "실사 특수부대" 모델(시제품 B 채택). 비율·히트박스(src/data/hitbox.ts)는 이전 모델과 같다.
 * 근육 실루엣의 전투복, 몰리 띠 플레이트 캐리어(팀 색), 레일·귀 보호대 헬멧, 발라클라바·고글, 무릎 보호대, 전투화.
 *
 * 관절(상체·머리·팔·허벅지·정강이) 단위로 나누고, 관절 안의 조각은 재질별로 하나로 합친다(그리기 호출 감소).
 * 팀별 원본을 한 번 만들고 봇마다 복제한다(도형·질감 공유, 재질만 봇마다 복제해 피격 번쩍임을 따로 준다).
 * 앞쪽은 -z, 발바닥은 y=0. 팀 색은 보는 사람 기준 우리 팀 파랑, 상대 빨강.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HITBOX } from '../../data/hitbox';

export type Team = 'us' | 'them';
export type RigMaterial = THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;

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
  /** 이 봇만의 재질(피격 번쩍임). userData.baseEmissive에 원래 발광색 */
  mats: RigMaterial[];
}

const TEAM = { us: 0x3b82f6, them: 0xef4444 } as const;
const TEAM_DARK = { us: 0x1f4f9e, them: 0x9e2424 } as const;
const VISOR = { us: 0x7dd3fc, them: 0xfdba74 } as const;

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

function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material): THREE.Mesh {
  const segs = Math.max(w, h, d) > 0.15 ? 2 : 1;
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, segs, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat);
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
 * 임시 그룹의 조각을 재질별로 하나씩 합쳐 target에 넣는다(target 기준 좌표).
 * 합친 메시는 그림자를 드리운다.
 */
function bake(temp: THREE.Group, target: THREE.Group): void {
  temp.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  temp.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    const mat = m.material as THREE.Material;
    const list = byMat.get(mat) ?? [];
    list.push(g);
    byMat.set(mat, list);
  });
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    target.add(mesh);
  }
}

// ── 코드로 만든 질감(팀과 상관없는 것은 한 번만) ───────────────

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (g) draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

/** 천: 바탕색 + 얼룩 + 가는 직조 줄 */
function fabric(base: number, seed: number, repeat = 3): THREE.Texture {
  return canvasTex(128, (g, s) => {
    const r = rng(seed);
    g.fillStyle = hex(base);
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.05})`;
      g.fillRect(r() * s, r() * s, 2 + r() * 10, 2 + r() * 10);
    }
    g.globalAlpha = 0.08;
    for (let y = 0; y < s; y += 2) {
      g.fillStyle = y % 4 === 0 ? '#000' : '#fff';
      g.fillRect(0, y, s, 1);
    }
    g.globalAlpha = 1;
  }, repeat);
}

/** 몰리 웨빙(조끼 띠 고리) */
function molle(base: number, seed: number): THREE.Texture {
  return canvasTex(128, (g, s) => {
    const r = rng(seed);
    g.fillStyle = hex(base);
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.06})`;
      g.fillRect(r() * s, r() * s, 3 + r() * 8, 3 + r() * 8);
    }
    for (let row = 0; row < 4; row++) {
      const y = 14 + row * 30;
      g.fillStyle = 'rgba(0,0,0,0.38)';
      g.fillRect(0, y, s, 9);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(0, y, s, 2);
      for (let x = 10; x < s; x += 24) {
        g.fillStyle = 'rgba(0,0,0,0.45)';
        g.fillRect(x, y - 1, 2, 11);
      }
    }
  });
}

/** 전투화 가죽 + 끈 */
function bootTex(): THREE.Texture {
  return canvasTex(64, (g, s) => {
    g.fillStyle = '#2a2420';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 2;
    for (let y = 8; y < s; y += 10) {
      g.beginPath();
      g.moveTo(s * 0.3, y);
      g.lineTo(s * 0.7, y + 5);
      g.moveTo(s * 0.7, y);
      g.lineTo(s * 0.3, y + 5);
      g.stroke();
    }
  });
}

interface Palette {
  skin: RigMaterial;
  suit: RigMaterial;
  pants: RigMaterial;
  gear: RigMaterial;
  glove: RigMaterial;
  boot: RigMaterial;
  sole: RigMaterial;
  vest: RigMaterial;
  helmet: RigMaterial;
  team: RigMaterial;
  visor: RigMaterial;
  gunDark: RigMaterial;
  gunMid: RigMaterial;
  accent: RigMaterial;
}

let shared: { suit: THREE.Texture; pants: THREE.Texture; gear: THREE.Texture; glove: THREE.Texture; boot: THREE.Texture } | null = null;

function lambert(color: number, map?: THREE.Texture): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: map ? 0xffffff : color, map: map ?? null });
}

function palette(team: Team): Palette {
  shared ??= {
    suit: fabric(0x56604f, 3),
    pants: fabric(0x4a5244, 4),
    gear: fabric(0x22272e, 5, 2),
    glove: fabric(0x262626, 6, 2),
    boot: bootTex(),
  };
  const teamMat = lambert(TEAM[team]);
  teamMat.emissive.setHex(TEAM[team]);
  teamMat.emissiveIntensity = 0.18;
  return {
    skin: lambert(0xc99878),
    suit: lambert(0, shared.suit),
    pants: lambert(0, shared.pants),
    gear: lambert(0, shared.gear),
    glove: lambert(0, shared.glove),
    boot: lambert(0, shared.boot),
    sole: lambert(0x151515),
    vest: lambert(0, molle(TEAM_DARK[team], team === 'us' ? 9 : 10)),
    helmet: lambert(0, fabric(TEAM_DARK[team], team === 'us' ? 12 : 13, 2)),
    team: teamMat,
    visor: new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.1, metalness: 0.6, emissive: VISOR[team], emissiveIntensity: 0.1 }),
    gunDark: new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.45, metalness: 0.4 }),
    gunMid: new THREE.MeshStandardMaterial({ color: 0x34393f, roughness: 0.6, metalness: 0.2 }),
    accent: lambert(0xb07020),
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

/** 머리·헬멧. 좌표는 머리 중심 기준 */
function buildHead(t: THREE.Group, p: Palette): void {
  const r = H.radius;
  put(t, sphere(r * 0.95, p.skin, 14, 10)).scale.set(0.92, 1.06, 1);
  // 발라클라바(아래 절반) + 코
  put(t, sphere(r * 0.97, p.gear, 14, 7, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52), 0, 0.005, 0).scale.set(0.95, 1.08, 1.03);
  put(t, new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.04, 6), p.gear), 0, -0.02, -r * 0.98, -Math.PI / 2);
  // 고글 렌즈 2개 + 틀
  for (const s of [-1, 1]) put(t, sphere(0.03, p.visor, 10, 5, Math.PI * 2, 0, Math.PI / 2), s * 0.042, 0.03, -r * 0.9, -Math.PI / 2).scale.set(1.25, 1, 0.55);
  put(t, rbox(0.13, 0.04, 0.03, 0.012, p.gunDark), 0, 0.03, -r * 0.86);
  // 헬멧 돔 + 테두리 + 옆 레일 + 헤드셋 + 앞 마운트 + 뒤 배터리 + 팀 표식
  put(t, sphere(r * 1.16, p.helmet, 16, 8, Math.PI * 2, 0, Math.PI * 0.5), 0, 0.035, 0.005).scale.set(1, 0.92, 1.06);
  put(t, new THREE.Mesh(new THREE.TorusGeometry(r * 1.15, 0.008, 4, 20), p.gear), 0, 0.036, 0.005, Math.PI / 2).scale.set(1, 1.06, 1);
  for (const s of [-1, 1]) {
    put(t, rbox(0.016, 0.03, 0.12, 0.005, p.gunDark), s * r * 1.12, 0.05, 0.01);
    put(t, cyl(0.05, 0.05, 0.045, 12, p.gunDark), s * r * 1.08, -0.02, 0, 0, 0, Math.PI / 2);
    put(t, cyl(0.035, 0.035, 0.05, 10, p.gear), s * r * 1.12, -0.02, 0, 0, 0, Math.PI / 2);
  }
  put(t, rbox(0.06, 0.04, 0.03, 0.008, p.gunDark), 0, 0.12, -r * 1.02, -0.4);
  put(t, rbox(0.07, 0.04, 0.035, 0.01, p.gear), 0, 0.07, r * 1.1, 0.5);
  put(t, rbox(0.06, 0.012, 0.05, 0.005, p.team), 0, r * 1.06 + 0.03, 0.03);
  put(t, rbox(0.04, 0.02, 0.008, 0.003, p.team), 0, 0.09, r * 1.13, 0.3);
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

function rigFrom(team: Team): OperatorRig {
  const p = palette(team);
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
  const tmp = () => new THREE.Group();
  let t = tmp();
  buildUpper(t, p);
  bake(t, upper);
  t = tmp();
  buildHead(t, p);
  bake(t, headGroup);
  t = tmp();
  buildArms(t, p);
  bake(t, arms);
  const leg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, L.max[1], 0);
    const knee = new THREE.Group();
    knee.position.set(0, -THIGH, 0);
    hip.add(knee);
    body.add(hip);
    let lt = tmp();
    buildThigh(lt, p, side);
    bake(lt, hip);
    lt = tmp();
    buildShin(lt, p);
    bake(lt, knee);
    return { hip, knee };
  };
  const legL = leg(-1);
  const legR = leg(1);
  return { root, body, upper, headGroup, arms, legL, legR, mats: [] };
}

const templates = new Map<Team, OperatorRig>();

/** 이름이 붙은 관절을 복제본에서 찾기 위한 표식 */
function tagJoints(r: OperatorRig): void {
  r.body.name = 'op-body';
  r.upper.name = 'op-upper';
  r.headGroup.name = 'op-head';
  r.arms.name = 'op-arms';
  r.legL.hip.name = 'op-hipL';
  r.legL.knee.name = 'op-kneeL';
  r.legR.hip.name = 'op-hipR';
  r.legR.knee.name = 'op-kneeR';
}

/** 봇 하나의 캐릭터: 팀 원본을 복제하고 재질만 봇마다 따로 만든다 */
export function buildOperator(team: Team): OperatorRig {
  let tpl = templates.get(team);
  if (!tpl) {
    tpl = rigFrom(team);
    tagJoints(tpl);
    templates.set(team, tpl);
  }
  const root = tpl.root.clone(true);
  const own = new Map<THREE.Material, RigMaterial>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const src = m.material as RigMaterial;
    let c = own.get(src);
    if (!c) {
      c = src.clone();
      c.userData.baseEmissive = c.emissive.getHex();
      own.set(src, c);
    }
    m.material = c;
  });
  const get = (name: string) => root.getObjectByName(name) as THREE.Group;
  return {
    root,
    body: get('op-body'),
    upper: get('op-upper'),
    headGroup: get('op-head'),
    arms: get('op-arms'),
    legL: { hip: get('op-hipL'), knee: get('op-kneeL') },
    legR: { hip: get('op-hipR'), knee: get('op-kneeR') },
    mats: [...own.values()],
  };
}

/** 피격 번쩍임: on이면 붉게, 끄면 원래 발광색으로 */
export function setHitFlash(mats: readonly RigMaterial[], on: boolean): void {
  for (const m of mats) m.emissive.setHex(on ? 0x553333 : (m.userData.baseEmissive as number));
}
