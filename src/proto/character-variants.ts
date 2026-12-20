/**
 * 캐릭터 모델 시제품(게임에는 아직 쓰지 않는다). 비율·히트박스(src/data/hitbox.ts)는 지금 모델과 같고,
 * 모양만 바꾼 3가지를 비교용으로 만든다.
 * A: 둥근 택티컬(지금 색 그대로, 모서리·팔다리를 둥글게)
 * B: 실사 특수부대(근육 실루엣·플레이트 캐리어·헬멧 레일·발라클라바·천 질감)
 * C: 실사 위장복(B + 위장 무늬 전투복, 팀 색은 헬멧·조끼 패널·완장)
 * 앞쪽은 -z, 발바닥은 y=0. 팀 색은 보는 사람 기준 우리 팀 파랑, 상대 빨강.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HITBOX } from '../data/hitbox';

export type Team = 'us' | 'them';
export type VariantId = 'rounded' | 'operator' | 'camo';

const TEAM = { us: 0x3b82f6, them: 0xef4444 } as const;
const TEAM_DARK = { us: 0x1f4f9e, them: 0x9e2424 } as const;
const VISOR = { us: 0x7dd3fc, them: 0xfdba74 } as const;

const H = HITBOX.head;
const B = HITBOX.body;
const L = HITBOX.leg;

// ── 도형 도우미 ─────────────────────────────────────────────

function put<T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): T {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  parent.add(o);
  return o;
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(geo, mat);
}

/** 둥근 상자. 작은 조각은 모서리 분할을 줄여 삼각형을 아낀다 */
function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material): THREE.Mesh {
  const segs = Math.max(w, h, d) > 0.15 ? 2 : 1;
  return mesh(new RoundedBoxGeometry(w, h, d, segs, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat);
}

const UP = new THREE.Vector3(0, 1, 0);

/** a에서 b까지 잇는 캡슐(팔다리). rA≠rB면 끝이 둥근 원뿔대 */
function limb(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, rA: number, rB: number, mat: THREE.Material, segs = 9): THREE.Group {
  const g = new THREE.Group();
  const dir = b.clone().sub(a);
  const len = dir.length();
  const body = mesh(new THREE.CylinderGeometry(rB, rA, len, segs, 1, true), mat);
  body.position.y = len / 2;
  g.add(body);
  const capA = mesh(new THREE.SphereGeometry(rA, segs, 6), mat);
  const capB = mesh(new THREE.SphereGeometry(rB, segs, 6), mat);
  capB.position.y = len;
  g.add(capA, capB);
  g.position.copy(a);
  g.quaternion.setFromUnitVectors(UP, dir.normalize());
  g.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  parent.add(g);
  return g;
}

/** y축 회전체(몸통 실루엣): [반지름, 높이] 목록 */
function lathe(profile: [number, number][], mat: THREE.Material, sx = 1, sz = 1): THREE.Mesh {
  const m = mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 16), mat);
  m.scale.set(sx, 1, sz);
  return m;
}

// ── 코드로 만든 질감 ─────────────────────────────────────────

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 결정론 난수(시제품 이미지가 매번 같게) */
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

/** 천: 바탕색 + 가는 직조 줄 + 얼룩 */
function fabric(base: number, seed = 1, repeat = 3): THREE.CanvasTexture {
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
function molle(base: number, seed = 2): THREE.CanvasTexture {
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
  }, 1);
}

/** 위장 무늬(갈색·올리브·모래 얼룩) */
function camo(seed = 7): THREE.CanvasTexture {
  return canvasTex(256, (g, s) => {
    const r = rng(seed);
    g.fillStyle = '#7d7356';
    g.fillRect(0, 0, s, s);
    const blobs: [string, number][] = [['#5d5a3c', 34], ['#9c8e66', 28], ['#4a3f2c', 22], ['#6f7451', 26], ['#b3a47c', 12]];
    for (const [col, n] of blobs) {
      g.fillStyle = col;
      for (let i = 0; i < n; i++) {
        const cx = r() * s;
        const cy = r() * s;
        const rad = 6 + r() * 22;
        g.beginPath();
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2;
          const rr = rad * (0.55 + r() * 0.6);
          const px = cx + Math.cos(a) * rr * 1.4;
          const py = cy + Math.sin(a) * rr;
          if (k === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        g.fill();
      }
    }
    g.globalAlpha = 0.07;
    for (let y = 0; y < s; y += 2) {
      g.fillStyle = y % 4 === 0 ? '#000' : '#fff';
      g.fillRect(0, y, s, 1);
    }
    g.globalAlpha = 1;
  }, 2);
}

/** 부츠 밑창·끈 */
function bootTex(): THREE.CanvasTexture {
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

function std(color: number, rough = 0.8, metal = 0, map?: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: map ? 0xffffff : color, roughness: rough, metalness: metal, map: map ?? null });
}

// ── 공통 포즈 좌표(지금 모델과 같은 견착 자세) ─────────────────

const SHOULDER_Y = B.max[1] - 0.07;
const P = {
  shR: new THREE.Vector3(0.21, SHOULDER_Y, 0.0),
  shL: new THREE.Vector3(-0.21, SHOULDER_Y, 0.0),
  elR: new THREE.Vector3(0.25, 1.13, -0.06),
  elL: new THREE.Vector3(-0.17, 1.14, -0.2),
  haR: new THREE.Vector3(0.09, 1.2, -0.2),
  haL: new THREE.Vector3(0.0, 1.24, -0.42),
};

interface Palette {
  skin: THREE.Material;
  suit: THREE.Material;
  pants: THREE.Material;
  gear: THREE.Material;
  glove: THREE.Material;
  boot: THREE.Material;
  sole: THREE.Material;
  vest: THREE.Material;
  helmet: THREE.Material;
  visor: THREE.Material;
  gunDark: THREE.Material;
  gunMid: THREE.Material;
  accent: THREE.Material;
}

/** 다리 2개(허벅지·무릎·정강이·부츠) */
function legs(root: THREE.Object3D, pal: Palette, realistic: boolean): void {
  const legH = L.max[1] - L.min[1];
  for (const side of [-1, 1]) {
    const x = side * 0.105;
    const hip = new THREE.Vector3(x, legH - 0.02, 0);
    const knee = new THREE.Vector3(x * 1.02, legH * 0.5, -0.02);
    const ankle = new THREE.Vector3(x, 0.1, 0.01);
    if (realistic) {
      // 허벅지 근육 실루엣: 위가 두껍고 무릎 쪽으로 가늘다(바지 주름은 질감으로)
      limb(root, hip, knee, 0.098, 0.068, pal.pants);
      limb(root, knee, ankle, 0.066, 0.05, pal.pants);
      // 종아리 부풂
      put(root, mesh(new THREE.SphereGeometry(0.062, 12, 8), pal.pants), x, legH * 0.36, 0.022).scale.set(1, 1.6, 1);
      // 무릎 보호대(둥근 판 + 끈)
      put(root, rbox(0.1, 0.11, 0.05, 0.022, pal.gear), x, legH * 0.5, -0.075, 0.1);
      put(root, rbox(0.142, 0.022, 0.13, 0.008, pal.gear), x, legH * 0.53, -0.015);
      // 허벅지 주머니(카고)
      put(root, rbox(0.04, 0.12, 0.1, 0.014, pal.pants), x + side * 0.09, legH * 0.72, -0.01);
      if (side > 0) put(root, rbox(0.05, 0.15, 0.09, 0.016, pal.gear), x + 0.11, legH * 0.8, 0.0);
      // 전투화: 발목 + 발등 + 앞코 + 밑창
      put(root, limb(new THREE.Group(), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.1, 0), 0.06, 0.056, pal.boot), x, 0.06, 0.01);
      put(root, rbox(0.11, 0.08, 0.2, 0.035, pal.boot), x, 0.055, -0.035);
      put(root, mesh(new THREE.SphereGeometry(0.055, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), pal.boot), x, 0.035, -0.12).scale.set(1, 0.8, 1.1);
      put(root, rbox(0.12, 0.028, 0.23, 0.01, pal.sole), x, 0.014, -0.04);
    } else {
      limb(root, hip, knee, 0.088, 0.07, pal.pants);
      limb(root, knee, ankle, 0.068, 0.056, pal.pants);
      put(root, rbox(0.1, 0.1, 0.07, 0.03, pal.gear), x, legH * 0.5, -0.06);
      put(root, rbox(0.12, 0.1, 0.2, 0.045, pal.gear), x, 0.05, -0.035);
    }
  }
}

/** 팔(어깨→팔꿈치→손)과 장갑 손 */
function arms(root: THREE.Object3D, pal: Palette, realistic: boolean): void {
  const pairs: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [[P.shR, P.elR, P.haR], [P.shL, P.elL, P.haL]];
  for (const [sh, el, ha] of pairs) {
    if (realistic) {
      // 삼각근(어깨 근육) + 이두 부풂 + 아래팔이 손목 쪽으로 가늘어짐
      put(root, mesh(new THREE.SphereGeometry(0.075, 14, 10), pal.suit), sh.x, sh.y - 0.01, sh.z).scale.set(1, 0.95, 1.05);
      limb(root, sh, el, 0.064, 0.05, pal.suit);
      limb(root, el, ha, 0.05, 0.036, pal.suit);
      // 소매 걷은 띠 + 팔꿈치 보호대
      put(root, mesh(new THREE.SphereGeometry(0.056, 12, 8), pal.gear), el.x, el.y, el.z).scale.set(1, 0.8, 1);
      // 장갑: 손바닥 + 손가락 묶음 + 엄지 + 너클 패드
      const hand = new THREE.Group();
      put(hand, rbox(0.06, 0.07, 0.085, 0.022, pal.glove));
      put(hand, rbox(0.055, 0.03, 0.05, 0.012, pal.glove), 0, -0.04, -0.03, 0.4);
      put(hand, rbox(0.024, 0.022, 0.05, 0.01, pal.glove), -0.03, 0.005, -0.03, 0, 0.4);
      put(hand, rbox(0.03, 0.02, 0.05, 0.008, pal.gear), 0.032, 0.012, 0);
      put(root, hand, ha.x, ha.y, ha.z);
    } else {
      put(root, mesh(new THREE.SphereGeometry(0.07, 12, 8), pal.vest), sh.x, sh.y, sh.z);
      limb(root, sh, el, 0.056, 0.048, pal.suit);
      limb(root, el, ha, 0.048, 0.04, pal.suit);
      put(root, rbox(0.068, 0.062, 0.08, 0.026, pal.glove), ha.x, ha.y, ha.z);
    }
  }
}

/** 견착한 소총 */
function rifle(root: THREE.Object3D, pal: Palette, realistic: boolean): void {
  const g = new THREE.Group();
  const r = realistic ? 0.006 : 0.012;
  put(g, rbox(0.05, 0.07, 0.27, r, pal.gunDark), 0, 0, 0);
  put(g, rbox(0.048, 0.052, 0.22, r, realistic ? pal.gunMid : pal.gunDark), 0, 0.004, -0.24);
  put(g, mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 10), pal.gunDark), 0, 0.012, -0.44, Math.PI / 2);
  put(g, rbox(0.036, 0.13, 0.055, r, pal.gunDark), 0, -0.09, -0.06, 0.22);
  put(g, rbox(0.044, 0.08, 0.2, r, realistic ? pal.gunMid : pal.gunDark), 0, -0.02, 0.21, -0.08);
  put(g, rbox(0.03, 0.09, 0.04, r, pal.gunDark), 0, -0.07, 0.07, 0.3);
  if (realistic) {
    // 레일 + 도트 사이트 + 소염기 + 멜빵
    put(g, rbox(0.026, 0.012, 0.36, 0.003, pal.gunDark), 0, 0.042, -0.1);
    put(g, rbox(0.04, 0.042, 0.06, 0.008, pal.gunDark), 0, 0.07, -0.02);
    put(g, mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.05, 10), pal.gunMid), 0, 0.012, -0.56, Math.PI / 2);
    put(g, mesh(new THREE.TorusGeometry(0.2, 0.006, 6, 20, Math.PI), pal.gear), 0.03, -0.1, -0.02, 0, Math.PI / 2, 0);
  }
  put(root, g, 0.06, 1.24, -0.3);
}

/** 몸통: A는 둥근 상자, B/C는 근육 실루엣 + 플레이트 캐리어 */
function torso(root: THREE.Object3D, pal: Palette, realistic: boolean, team: Team, camoMode: boolean): void {
  const midY = (B.min[1] + B.max[1]) / 2;
  const h = B.max[1] - B.min[1];
  const w = B.max[0] - B.min[0];
  const d = B.max[2] - B.min[2];
  if (!realistic) {
    put(root, rbox(w * 0.84, h * 0.98, d * 0.92, 0.09, pal.suit), 0, midY, 0);
    put(root, rbox(w * 0.9, h * 0.72, d * 1.02, 0.07, pal.vest), 0, midY + 0.04, 0);
    for (const px of [-0.1, 0, 0.1]) put(root, rbox(0.075, 0.12, 0.06, 0.025, pal.gear), px, midY - 0.06, -d * 0.53);
    put(root, rbox(w * 0.86, 0.075, d * 0.96, 0.03, pal.gear), 0, B.min[1] + 0.04, 0);
    put(root, rbox(0.25, 0.32, 0.13, 0.05, pal.gear), 0, midY + 0.04, d * 0.6);
    return;
  }
  // 상체: 허리가 잘록하고 가슴·등이 넓은 회전체(앞뒤로 눌러 납작하게)
  const shirt = lathe([
    [0.0, 0],
    [0.17, 0.0],
    [0.165, 0.08],
    [0.175, 0.2],
    [0.205, 0.34],
    [0.215, 0.44],
    [0.19, 0.51],
    [0.12, 0.55],
    [0.0, 0.56],
  ], pal.suit, 1.05, 0.66);
  put(root, shirt, 0, B.min[1] - 0.01, 0);
  // 골반·벨트(둥근 띠 + 버클 + 파우치)
  put(root, rbox(w * 0.82, 0.07, d * 0.9, 0.03, pal.gear), 0, B.min[1] + 0.035, 0);
  put(root, rbox(0.06, 0.05, 0.02, 0.008, pal.accent), 0, B.min[1] + 0.035, -d * 0.47);
  for (const px of [-0.15, 0.15]) put(root, rbox(0.06, 0.08, 0.06, 0.015, pal.gear), px, B.min[1] + 0.02, -0.07);
  // 플레이트 캐리어: 앞판·뒤판(둥근 모서리, 몰리 띠 질감) + 옆 커머번드 + 어깨끈
  const vestY = midY + 0.05;
  put(root, rbox(0.33, 0.33, 0.06, 0.03, pal.vest), 0, vestY, -0.115, -0.06);
  put(root, rbox(0.33, 0.35, 0.06, 0.03, pal.vest), 0, vestY, 0.115, 0.04);
  for (const side of [-1, 1]) {
    put(root, rbox(0.04, 0.2, 0.2, 0.015, pal.vest), side * 0.19, vestY - 0.05, 0);
    put(root, rbox(0.07, 0.025, 0.25, 0.01, pal.vest), side * 0.11, B.max[1] - 0.03, 0, 0, 0, side * -0.25);
  }
  // 탄창 파우치 3개(덮개 포함) + 무전기 + 지혈대
  for (const px of [-0.09, 0, 0.09]) {
    put(root, rbox(0.075, 0.12, 0.05, 0.016, pal.gear), px, vestY - 0.09, -0.16);
    put(root, rbox(0.08, 0.035, 0.054, 0.01, pal.gear), px, vestY - 0.03, -0.162);
  }
  put(root, rbox(0.05, 0.1, 0.035, 0.01, pal.gunDark), -0.12, vestY + 0.1, -0.15);
  put(root, mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 6), pal.gunDark), -0.12, vestY + 0.2, -0.15);
  put(root, rbox(0.1, 0.035, 0.04, 0.012, pal.accent), 0.08, vestY + 0.11, -0.15);
  // 팀 식별: 가슴 패널·등 패널(팀 색), 위장복이면 완장
  const teamMat = new THREE.MeshStandardMaterial({ color: TEAM[team], roughness: 0.6, emissive: TEAM[team], emissiveIntensity: 0.12, side: THREE.DoubleSide });
  put(root, rbox(0.2, 0.06, 0.012, 0.006, teamMat), 0, vestY + 0.11, -0.148, -0.06);
  put(root, rbox(0.22, 0.1, 0.012, 0.006, teamMat), 0, vestY + 0.04, 0.148, 0.04);
  if (camoMode) {
    for (const side of [-1, 1]) {
      const band = mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 14, 1, true), teamMat);
      const dir = (side > 0 ? P.elR : P.elL).clone().sub(side > 0 ? P.shR : P.shL);
      const at = (side > 0 ? P.shR : P.shL).clone().addScaledVector(dir, 0.35);
      band.position.copy(at);
      band.quaternion.setFromUnitVectors(UP, dir.normalize());
      root.add(band);
    }
  }
  // 백팩(수화 팩) + 안테나
  put(root, rbox(0.22, 0.3, 0.09, 0.035, pal.gear), 0, vestY, 0.19);
  put(root, mesh(new THREE.CylinderGeometry(0.004, 0.003, 0.3, 5), pal.gunDark), 0.08, vestY + 0.28, 0.2, 0.15);
}

/** 머리·헬멧 */
function head(root: THREE.Object3D, pal: Palette, realistic: boolean, team: Team): void {
  const hg = new THREE.Group();
  put(root, hg, H.center[0], H.center[1], H.center[2]);
  const r = H.radius;
  // 목
  put(root, mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.11, 12), realistic ? pal.gear : pal.skin), 0, B.max[1] + 0.03, 0);
  if (!realistic) {
    put(hg, mesh(new THREE.SphereGeometry(r * 0.96, 20, 14), pal.skin));
    put(hg, mesh(new THREE.SphereGeometry(r * 1.12, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), pal.helmet), 0, 0.015, 0);
    put(hg, rbox(r * 1.6, 0.065, 0.05, 0.025, pal.visor), 0, 0.01, -r * 0.92);
    for (const s of [-1, 1]) put(hg, mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 14), pal.gear), s * r * 1.04, -0.01, 0, 0, 0, Math.PI / 2);
    return;
  }
  // 얼굴: 살짝 갸름한 머리 + 코·광대·턱 윤곽, 아래는 발라클라바(천)
  const skull = put(hg, mesh(new THREE.SphereGeometry(r * 0.95, 16, 12), pal.skin));
  skull.scale.set(0.92, 1.06, 1);
  put(hg, mesh(new THREE.SphereGeometry(r * 0.97, 16, 10, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52), pal.gear), 0, 0.005, 0).scale.set(0.95, 1.08, 1.03);
  put(hg, mesh(new THREE.ConeGeometry(0.018, 0.04, 8), pal.gear), 0, -0.02, -r * 0.98, -Math.PI / 2);
  // 보호 안경(고글 렌즈 2개 + 띠)
  for (const s of [-1, 1]) {
    put(hg, mesh(new THREE.SphereGeometry(0.03, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), pal.visor), s * 0.042, 0.03, -r * 0.9, -Math.PI / 2).scale.set(1.25, 1, 0.55);
  }
  put(hg, rbox(0.13, 0.04, 0.03, 0.012, pal.gunDark), 0, 0.03, -r * 0.86);
  // 고컷 전술 헬멧: 돔 + 귀 쪽 잘린 가장자리 + 옆 레일 + 앞 야간투시경 마운트 + 뒤 배터리
  const helmet = put(hg, mesh(new THREE.SphereGeometry(r * 1.16, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), pal.helmet), 0, 0.035, 0.005);
  helmet.scale.set(1, 0.92, 1.06);
  put(hg, mesh(new THREE.TorusGeometry(r * 1.15, 0.008, 4, 24), pal.gear), 0, 0.036, 0.005, Math.PI / 2).scale.set(1, 1.06, 1);
  for (const s of [-1, 1]) {
    put(hg, rbox(0.016, 0.03, 0.12, 0.005, pal.gunDark), s * r * 1.12, 0.05, 0.01);
    // 귀 보호 헤드셋
    put(hg, mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.045, 16), pal.gunDark), s * r * 1.08, -0.02, 0.0, 0, 0, Math.PI / 2);
    put(hg, mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 14), pal.gear), s * r * 1.12, -0.02, 0.0, 0, 0, Math.PI / 2);
  }
  put(hg, rbox(0.06, 0.04, 0.03, 0.008, pal.gunDark), 0, 0.12, -r * 1.02, -0.4);
  put(hg, rbox(0.07, 0.04, 0.035, 0.01, pal.gear), 0, 0.07, r * 1.1, 0.5);
  // 팀 색: 헬멧 위 식별 패치(밝은 사각) + 바이저 대신 작은 발광 표식
  const teamMat = new THREE.MeshStandardMaterial({ color: TEAM[team], roughness: 0.55, emissive: TEAM[team], emissiveIntensity: 0.2 });
  put(hg, rbox(0.06, 0.012, 0.05, 0.005, teamMat), 0, r * 1.06 + 0.03, 0.03);
  put(hg, rbox(0.04, 0.02, 0.008, 0.003, teamMat), 0, 0.09, r * 1.13, 0.3);
}

function palette(variant: VariantId, team: Team): Palette {
  if (variant === 'rounded') {
    const teamMat = std(TEAM[team], 0.55);
    return {
      skin: std(0xd9a884, 0.7),
      suit: std(0x2f3640, 0.8),
      pants: std(0x272d36, 0.8),
      gear: std(0x1c2129, 0.75),
      glove: std(0x1c2129, 0.8),
      boot: std(0x1c2129, 0.75),
      sole: std(0x111111, 0.9),
      vest: teamMat,
      helmet: teamMat,
      visor: new THREE.MeshStandardMaterial({ color: VISOR[team], emissive: VISOR[team], emissiveIntensity: 0.3, roughness: 0.25 }),
      gunDark: std(0x262b33, 0.5, 0.3),
      gunMid: std(0x3a414b, 0.5, 0.3),
      accent: std(0x8b8b8b, 0.4, 0.6),
    };
  }
  const camoMode = variant === 'camo';
  const camoTex = camoMode ? camo(team === 'us' ? 7 : 11) : null;
  return {
    skin: std(0xc99878, 0.62),
    suit: camoTex ? std(0, 0.92, 0, camoTex) : std(0, 0.9, 0, fabric(0x56604f, 3)),
    pants: camoTex ? std(0, 0.92, 0, camoTex) : std(0, 0.9, 0, fabric(0x4a5244, 4)),
    gear: std(0, 0.9, 0, fabric(camoMode ? 0x5b5440 : 0x22272e, 5, 2)),
    glove: std(0, 0.85, 0, fabric(0x262626, 6, 2)),
    boot: std(0, 0.7, 0, bootTex()),
    sole: std(0x151515, 0.95),
    vest: camoMode ? std(0, 0.88, 0, molle(0x8c7a55, 8)) : std(0, 0.82, 0, molle(TEAM_DARK[team], 9)),
    helmet: camoMode ? std(0, 0.85, 0, fabric(0x7c7152, 10, 2)) : std(0, 0.6, 0.05, fabric(TEAM_DARK[team], 12, 2)),
    visor: new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.08, metalness: 0.6, emissive: VISOR[team], emissiveIntensity: 0.08 }),
    gunDark: std(0x1f2226, 0.45, 0.4),
    gunMid: std(camoMode ? 0x8a7a58 : 0x34393f, 0.6, 0.2),
    accent: std(0xb07020, 0.6),
  };
}

/** 시제품 캐릭터 하나(서 있는 견착 자세) */
export function buildVariant(variant: VariantId, team: Team): THREE.Group {
  const root = new THREE.Group();
  const realistic = variant !== 'rounded';
  const pal = palette(variant, team);
  legs(root, pal, realistic);
  torso(root, pal, realistic, team, variant === 'camo');
  arms(root, pal, realistic);
  rifle(root, pal, realistic);
  head(root, pal, realistic, team);
  return root;
}

/** 삼각형 수(성능 비교용) */
export function triangles(o: THREE.Object3D): number {
  let n = 0;
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    n += (g.index ? g.index.count : g.attributes.position!.count) / 3;
  });
  return Math.round(n);
}

export function meshCount(o: THREE.Object3D): number {
  let n = 0;
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) n++;
  });
  return n;
}
