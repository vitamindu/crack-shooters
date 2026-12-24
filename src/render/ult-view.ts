/**
 * 궁극기의 월드 모습(§P-1): 생명의 표식, 소멸·재조립, 보랏빛 파동과 결투장, 둔화 장판, 물감 얼룩, 시체 표식, 업로드.
 * 경기 중에 셰이더가 새로 생기지 않게 모든 모양을 처음에 만들어 두고 켜고 끈다. 빛은 쓰지 않는다.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ULT } from '../data/ults';
import type { Aabb, Vec3, World } from '../game/map';
import type { Team } from '../game/score';
import { ARENA_BARRIERS, ARENA_BOXES, arenaOrigin } from '../game/ults';
import { PAINT } from './effects';
import { InstancePool, type Piece } from './instance-pool';

const VIOLET = 0x9b5cff;
const LILAC = 0xcdb2ff;
/** 생명의 힘: 우리 팀 초록금, 상대 주황(보는 사람 기준) */
const LIFE: Record<Team, readonly [number, number]> = { us: [0x6dffa0, 0xffe58a], them: [0xff8a3c, 0xffd06a] };
const FIELD: Record<Team, number> = { us: 0xffc84a, them: 0xff5a4a };

function canvasTexture(n: number, draw: (g: CanvasRenderingContext2D, n: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  if (g) draw(g, n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function flat(map: THREE.Texture | null, color: number, opacity = 1, more: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...more });
}

/** 생명의 표식: 두 겹 고리 안에 날개처럼 펼친 불꽃과 씨앗 */
const markArt = (g: CanvasRenderingContext2D, n: number): void => {
  const m = n / 2;
  const halo = g.createRadialGradient(m, m, 0, m, m, m);
  halo.addColorStop(0, 'rgba(255,255,255,0.42)');
  halo.addColorStop(0.75, 'rgba(255,255,255,0.12)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, n, n);
  g.translate(m, m);
  g.strokeStyle = g.fillStyle = '#ffffff';
  g.lineWidth = n * 0.022;
  g.beginPath();
  g.arc(0, 0, m * 0.86, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = n * 0.008;
  g.beginPath();
  g.arc(0, 0, m * 0.74, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 12; i++) {
    g.save();
    g.rotate((i / 12) * Math.PI * 2);
    g.beginPath();
    g.moveTo(0, -m * 0.84);
    g.lineTo(m * 0.045, -m * 0.75);
    g.lineTo(-m * 0.045, -m * 0.75);
    g.fill();
    g.restore();
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const [w, h] = [m * (0.62 - i * 0.14), m * (0.5 - i * 0.2)];
      g.beginPath();
      g.moveTo(s * m * 0.1, m * (0.3 - i * 0.04));
      g.quadraticCurveTo(s * w * 0.9, m * 0.22, s * w, -h);
      g.quadraticCurveTo(s * w * 0.62, -h * 0.1, s * m * 0.1, m * (0.14 - i * 0.05));
      g.fill();
    }
  }
  g.beginPath();
  g.moveTo(0, -m * 0.42);
  g.quadraticCurveTo(m * 0.17, -m * 0.02, 0, m * 0.36);
  g.quadraticCurveTo(-m * 0.17, -m * 0.02, 0, -m * 0.42);
  g.fill();
};

/** 결투 표식: 겹친 마름모와 끊어진 고리 */
const postArt = (g: CanvasRenderingContext2D, n: number): void => {
  const m = n / 2;
  g.translate(m, m);
  g.strokeStyle = g.fillStyle = '#ffffff';
  g.lineWidth = n * 0.022;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(0, 0, m * 0.86, i * (Math.PI / 2) + 0.18, (i + 1) * (Math.PI / 2) - 0.18);
    g.stroke();
  }
  for (const [r, w] of [[0.66, 0.014], [0.44, 0.024]] as const) {
    g.lineWidth = n * w;
    g.beginPath();
    g.moveTo(0, -m * r);
    g.lineTo(m * r * 0.72, 0);
    g.lineTo(0, m * r);
    g.lineTo(-m * r * 0.72, 0);
    g.closePath();
    g.stroke();
  }
  g.globalAlpha = 0.6;
  g.beginPath();
  g.moveTo(0, -m * 0.25);
  g.lineTo(m * 0.17, 0);
  g.lineTo(0, m * 0.25);
  g.lineTo(-m * 0.17, 0);
  g.fill();
};

/** 장판: 진한 테와 안으로 도는 물결 */
const fieldArt = (g: CanvasRenderingContext2D, n: number): void => {
  const m = n / 2;
  const base = g.createRadialGradient(m, m, 0, m, m, m);
  base.addColorStop(0, 'rgba(18,16,22,0.42)');
  base.addColorStop(0.93, 'rgba(18,16,22,0.72)');
  base.addColorStop(0.95, 'rgba(255,255,255,0.95)');
  base.addColorStop(0.985, 'rgba(255,255,255,0.95)');
  base.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = base;
  g.beginPath();
  g.arc(m, m, m, 0, Math.PI * 2);
  g.fill();
  g.translate(m, m);
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = n * 0.014;
  for (let i = 0; i < 9; i++) {
    g.save();
    g.rotate((i / 9) * Math.PI * 2);
    g.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) {
      const r = m * (0.9 - t * 0.72);
      const a = t * 1.9;
      if (t === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.stroke();
    g.restore();
  }
};

/** 물감 얼룩 하나(흰색, 색은 조각마다) */
const splatArt = (g: CanvasRenderingContext2D, n: number): void => {
  const m = n / 2;
  g.translate(m, m);
  g.fillStyle = '#ffffff';
  g.beginPath();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const r = m * (0.55 + 0.09 * Math.sin(a * 5 + 1) + 0.07 * Math.sin(a * 9) + 0.05 * Math.sin(a * 14 + 2));
    if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.fill();
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + 0.3;
    const d = m * (0.66 + ((i * 7) % 5) * 0.055);
    g.beginPath();
    g.arc(Math.cos(a) * d, Math.sin(a) * d, m * (0.035 + ((i * 3) % 4) * 0.018), 0, Math.PI * 2);
    g.fill();
  }
};

/** 시체 표식(MUSEONG만 본다): 마름모 안의 눈 */
const eyeArt = (g: CanvasRenderingContext2D, n: number): void => {
  const m = n / 2;
  g.translate(m, m);
  g.beginPath();
  g.moveTo(0, -m * 0.92);
  g.lineTo(m * 0.92, 0);
  g.lineTo(0, m * 0.92);
  g.lineTo(-m * 0.92, 0);
  g.closePath();
  g.fillStyle = 'rgba(6,20,34,0.72)';
  g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = n * 0.05;
  g.stroke();
  g.lineWidth = n * 0.045;
  g.beginPath();
  g.moveTo(-m * 0.48, 0);
  g.quadraticCurveTo(0, -m * 0.46, m * 0.48, 0);
  g.quadraticCurveTo(0, m * 0.46, -m * 0.48, 0);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(0, 0, m * 0.14, 0, Math.PI * 2);
  g.fill();
};

/** 아래가 진하고 위로 옅어지는 빛기둥 */
const beamArt = (g: CanvasRenderingContext2D, n: number): void => {
  const gr = g.createLinearGradient(0, n, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0.8)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.25)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, n, n);
};

/** 파동: 세로 결이 흐르는 막. 테두리는 밝고 위로 갈수록 옅다 */
const waveArt = (g: CanvasRenderingContext2D, n: number): void => {
  for (let x = 0; x < n; x += 4) {
    const k = 0.25 + 0.35 * Math.abs(Math.sin(x * 0.11) * Math.sin(x * 0.037 + 1));
    const gr = g.createLinearGradient(0, n, 0, 0);
    gr.addColorStop(0, `rgba(255,255,255,${k + 0.25})`);
    gr.addColorStop(0.6, `rgba(255,255,255,${k})`);
    gr.addColorStop(1, 'rgba(255,255,255,0.04)');
    g.fillStyle = gr;
    g.fillRect(x, 0, 4, n);
  }
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.fillRect(0, 0, n * 0.03, n);
  g.fillRect(n * 0.97, 0, n * 0.03, n);
};

/** 결투장 벽과 바닥: 어두운 보라에 빛나는 격자 */
const gridArt = (g: CanvasRenderingContext2D, n: number): void => {
  g.fillStyle = '#1a0f33';
  g.fillRect(0, 0, n, n);
  g.fillStyle = '#23143f';
  g.beginPath();
  g.moveTo(n / 2, n * 0.08);
  g.lineTo(n * 0.92, n / 2);
  g.lineTo(n / 2, n * 0.92);
  g.lineTo(n * 0.08, n / 2);
  g.fill();
  g.strokeStyle = '#7a4be0';
  g.lineWidth = n * 0.018;
  g.strokeRect(0, 0, n, n);
  g.strokeStyle = '#4a2c8f';
  g.lineWidth = n * 0.01;
  g.stroke();
};

/** 상자들을 한 덩어리로. 무늬 한 칸이 tile m가 되게 입히고, 면 방향마다 밝기를 다르게 한다 */
function solid(boxes: readonly Aabb[], tile: number): THREE.BufferGeometry {
  return mergeGeometries(boxes.map(({ min, max }) => {
    const [w, h, d] = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    const g = new THREE.BoxGeometry(w, h, d).translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    const uv = g.getAttribute('uv');
    const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]] as const;
    const shade = [0.8, 0.8, 1.25, 0.6, 1, 1] as const;
    const c = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) {
      const f = Math.floor(i / 4);
      uv.setXY(i, (uv.getX(i) * size[f]![0]) / tile, (uv.getY(i) * size[f]![1]) / tile);
      c.fill(shade[f]!, i * 3, i * 3 + 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  }))!;
}

/** 손에 든 보라 구슬(MR. PIG가 파동을 쏠 준비) */
export function buildHeldOrb(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), new THREE.MeshBasicMaterial({ color: 0xe9dcff })),
    new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), new THREE.MeshBasicMaterial({ color: VIOLET, transparent: true, opacity: 0.45, depthWrite: false })),
  );
  return g;
}

/** 사람 모양 안의 점들(소멸·재조립 조각이 나오고 모이는 자리). 발밑이 원점 */
const BODY_POINTS: readonly Vec3[] = Array.from({ length: 110 }, (_, i) => {
  const f = (k: number): number => ((i * k) % 1009) / 1009;
  const [a, b, c] = [f(383) - 0.5, f(719) - 0.5, f(127)];
  const h = (i / 110) * 1.78;
  // 다리 → 몸통 → 머리 폭
  const [w, d] = h < 0.85 ? [0.36, 0.2] : h < 1.45 ? [0.52, 0.3] : [0.24, 0.24];
  const x = h < 0.85 ? (c > 0.5 ? 0.12 : -0.12) + a * w * 0.45 : a * w;
  return [x, h, b * d];
});

/** 드러난 적: 머리와 몸통만 있는 납작하지 않은 실루엣 */
const GHOST_GEO = mergeGeometries([
  new THREE.CapsuleGeometry(0.25, 0.62, 3, 8).translate(0, 1.0, 0),
  new THREE.SphereGeometry(0.15, 10, 8).translate(0, 1.66, 0),
  new THREE.CapsuleGeometry(0.1, 0.55, 2, 6).translate(0.12, 0.38, 0),
  new THREE.CapsuleGeometry(0.1, 0.55, 2, 6).translate(-0.12, 0.38, 0),
])!;

export interface UltMark {
  id: number;
  pos: Vec3;
  team: Team;
}
export interface UltSceneState {
  /** 표식을 남긴 AGENT H들 */
  marks: readonly UltMark[];
  /** 불사 상태인 사람(내 몸은 빼고) */
  undying: readonly { x: number; y: number; z: number; team: Team }[];
  /** 결투 중인 둘의 원래 자리 */
  posts: readonly Vec3[];
  waves: readonly { id: number; pos: Vec3; yaw: number; d: number }[];
  fields: readonly { id: number; pos: Vec3; left: number; team: Team }[];
  /** MUSEONG이 볼 시체 표식 */
  corpses: readonly { id: number; pos: Vec3; left: number; aimed: boolean }[];
  scans: readonly { id: number; pos: Vec3; t: number; from: Vec3; team: Team }[];
  /** 보고 있는 사람이 있는 결투장(없으면 null) */
  arena: { slot: number; barrier: boolean } | null;
}

type Flat = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

export class UltView {
  readonly group = new THREE.Group();
  private readonly marks: { ring: Flat; beam: Flat }[] = [];
  private readonly posts: { ring: Flat; beam: Flat }[] = [];
  private readonly fields: Flat[] = [];
  private readonly waves: THREE.Group[] = [];
  private readonly corpses: THREE.Sprite[] = [];
  private readonly scans: { root: THREE.Group; goggle: THREE.Group; beam: Flat; ring: Flat }[] = [];
  private readonly shells: Record<Team, THREE.InstancedMesh>;
  private readonly ghosts: THREE.InstancedMesh;
  private readonly arena = new THREE.Group();
  private readonly barriers: Flat;
  private readonly shards: InstancePool;
  private readonly splats: InstancePool;
  private splatDirty = false;
  private readonly moving: { p: Piece; t: number; wait: number; life: number; from: THREE.Vector3; to: THREE.Vector3; swirl: number; join: boolean; size: number }[] = [];
  private spots: readonly { pos: Vec3; yaw: number }[] = [];
  private spotsLeft = 0;
  private readonly tmp = new THREE.Object3D();
  private t = 0;

  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const column = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0);
    const beamMap = canvasTexture(64, beamArt);
    const hidden = <T extends THREE.Object3D>(o: T, order = 1): T => {
      o.visible = false;
      o.renderOrder = order;
      this.group.add(o);
      return o;
    };
    const ringOf = (map: THREE.Texture, color: number, n: number, into: { ring: Flat; beam: Flat }[]): void => {
      for (let i = 0; i < n; i++) {
        into.push({
          ring: hidden(new THREE.Mesh(quad, flat(map, color, 1, { polygonOffset: true, polygonOffsetFactor: -4 }))),
          beam: hidden(new THREE.Mesh(column, flat(beamMap, color, 0.55)), 2),
        });
      }
    };
    ringOf(canvasTexture(256, markArt), LIFE.us[0], 4, this.marks);
    ringOf(canvasTexture(256, postArt), LILAC, 8, this.posts);
    const fieldMap = canvasTexture(256, fieldArt);
    for (let i = 0; i < 6; i++) this.fields.push(hidden(new THREE.Mesh(quad, flat(fieldMap, FIELD.us, 0.85, { polygonOffset: true, polygonOffsetFactor: -3 }))));

    // 파동: 앞뒤로 세 겹
    const panel = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const waveMap = canvasTexture(128, waveArt);
    for (let i = 0; i < 3; i++) {
      const w = new THREE.Group();
      [[0, 0.95, 0xd9bcff], [0.5, 0.6, VIOLET], [1.1, 0.35, 0x6a35d9]].forEach(([z, o, c]) => {
        const m = new THREE.Mesh(panel, flat(waveMap, c!, o!));
        m.position.z = z!;
        m.scale.set(ULT.rift.half * 2, 11, 1);
        m.renderOrder = 4;
        w.add(m);
      });
      this.waves.push(hidden(w));
    }

    const eye = canvasTexture(96, eyeArt);
    for (let i = 0; i < 10; i++) {
      this.corpses.push(hidden(new THREE.Sprite(new THREE.SpriteMaterial({ map: eye, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false })), 6));
    }

    // 업로드: 날아간 고글과 시체를 훑는 빛
    const goggleMat = new THREE.MeshBasicMaterial({ color: 0x14202c });
    const lensMat = new THREE.MeshBasicMaterial({ color: 0x7df3ff });
    for (let i = 0; i < 3; i++) {
      const root = new THREE.Group();
      const goggle = new THREE.Group();
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.1), goggleMat);
      goggle.add(band);
      for (const s of [-1, 1]) {
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.05, 12).rotateX(Math.PI / 2), lensMat);
        lens.position.set(s * 0.075, 0, -0.06);
        goggle.add(lens);
      }
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.75, 1, 20, 1, true).translate(0, 0.5, 0), flat(null, 0x5fe8ff, 0.24, { blending: THREE.AdditiveBlending }));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.75, 28).rotateX(-Math.PI / 2), flat(null, 0x7df3ff, 0.9));
      root.add(goggle, beam, ring);
      this.scans.push({ root: hidden(root, 3), goggle, beam, ring });
    }

    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, order: number): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.count = 0;
      m.frustumCulled = false;
      m.renderOrder = order;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);
      return m;
    };
    const aura = new THREE.CylinderGeometry(0.42, 0.55, 1.9, 7, 1, true).translate(0, 0.98, 0);
    const auraMat = (team: Team): THREE.Material => flat(beamMap, LIFE[team][0], 0.55);
    this.shells = { us: inst(aura, auraMat('us'), 5, 2), them: inst(aura, auraMat('them'), 5, 2) };
    this.ghosts = inst(GHOST_GEO, flat(null, 0xff3b30, 0.62, { depthTest: false, side: THREE.FrontSide }), 10, 6);

    // 결투장
    const tile = canvasTexture(128, gridArt);
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
    tile.anisotropy = 4;
    const room = new THREE.Mesh(solid(ARENA_BOXES, 2), new THREE.MeshBasicMaterial({ map: tile, vertexColors: true, fog: false }));
    this.barriers = new THREE.Mesh(solid(ARENA_BARRIERS, 1.2), flat(waveMap, LILAC, 0.8));
    this.barriers.renderOrder = 3;
    this.arena.add(room, this.barriers);
    hidden(this.arena);

    this.shards = new InstancePool(this.group, 460, new THREE.TetrahedronGeometry(0.05, 0), 0xffffff, { order: 3 });
    this.splats = new InstancePool(this.group, 96, new THREE.PlaneGeometry(1, 1), 0xffffff, { map: canvasTexture(128, splatArt), blending: THREE.NormalBlending });
    const sm = this.splats.mesh.material;
    sm.polygonOffset = true;
    sm.polygonOffsetFactor = -4;
  }

  /** 몸이 조각나 위로 흩어진다 */
  dissolve(pos: Vec3, yaw: number, team: Team): void {
    this.scatter(pos, yaw, team, false);
  }

  /** 표식에서 조각이 솟아 몸 모양으로 모인다 */
  assemble(pos: Vec3, yaw: number, team: Team): void {
    this.scatter(pos, yaw, team, true);
  }

  private scatter(pos: Vec3, yaw: number, team: Team, join: boolean): void {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    BODY_POINTS.forEach(([x, y, z], i) => {
      const body = new THREE.Vector3(pos[0] + x * c + z * s, pos[1] + y, pos[2] - x * s + z * c);
      const a = i * 2.4;
      const far = 0.7 + ((i * 37) % 10) * 0.13;
      const out = join
        ? new THREE.Vector3(pos[0] + Math.cos(a) * far, pos[1] + 0.05, pos[2] + Math.sin(a) * far)
        : new THREE.Vector3(body.x + Math.cos(a) * far * 0.7, body.y + 0.7 + ((i * 53) % 10) * 0.12, body.z + Math.sin(a) * far * 0.7);
      const p = this.shards.take();
      p.opacity = 0;
      p.color.setHex(LIFE[team][i % 3 === 0 ? 1 : 0]);
      // 소멸은 발끝부터 위로, 재조립은 발끝부터 쌓인다
      this.moving.push({
        p, t: 0, wait: (y / 1.78) * (join ? 0.42 : 0.3), life: join ? ULT.undying.rebirth * 0.62 : 0.75, swirl: join ? 2.6 : 0.8, join, size: 0.8 + ((i * 13) % 7) * 0.13,
        from: join ? out : body, to: join ? body : out,
      });
    });
  }

  /** 업로드가 끝났다: 적 위치를 show초 동안 벽 너머로 보여 준다 */
  reveal(spots: readonly { pos: Vec3; yaw: number }[]): void {
    this.spots = spots.slice(0, 10);
    this.spotsLeft = ULT.scan.show;
  }

  /** 물감 얼룩: 닿은 면과 그 둘레에 여러 개. 받쳐 주는 면이 없는 자리에는 남기지 않는다 */
  splat(world: World, at: Vec3, normal: Vec3): void {
    const inside = (x: number, y: number, z: number): boolean => world.boxes.some(({ min, max }) => x > min[0] && x < max[0] && y > min[1] && y < max[1] && z > min[2] && z < max[2]);
    // 몸에 맞아 터졌으면 바닥에 남긴다
    const n = [0, 1, 2].map((i) => (Math.abs(normal[i]!) > 0.99 ? Math.sign(normal[i]!) : 0)) as [number, number, number];
    let [px, py, pz] = at;
    if (!n[0] && !n[1] && !n[2]) {
      n[1] = 1;
      for (let i = 0; i < 40 && !inside(px, py, pz); i++) py -= 0.05;
    }
    // 면 바로 위로 맞춘다
    for (let i = 0; i < 40 && inside(px, py, pz); i++) [px, py, pz] = [px + n[0] * 0.01, py + n[1] * 0.01, pz + n[2] * 0.01];
    for (let i = 0; i < 12 && !inside(px - n[0] * 0.02, py - n[1] * 0.02, pz - n[2] * 0.02); i++) [px, py, pz] = [px - n[0] * 0.015, py - n[1] * 0.015, pz - n[2] * 0.015];
    const face = new THREE.Vector3(...n);
    const u = Math.abs(n[1]) > 0.5 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3().crossVectors(face, u);
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4 + Math.random();
      const d = i === 0 ? 0 : 0.35 + (i / 24) * 2.1;
      const size = (i === 0 ? 2.4 : 1.75 - (i / 24) * 0.85) * (0.8 + Math.random() * 0.4);
      const c = new THREE.Vector3(px, py, pz).addScaledVector(u, Math.cos(a) * d).addScaledVector(v, Math.sin(a) * d);
      const held = [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([p, q]) => {
        const e = c.clone().addScaledVector(u, p! * size).addScaledVector(v, q! * size);
        return inside(e.x - n[0] * 0.05, e.y - n[1] * 0.05, e.z - n[2] * 0.05) && !inside(e.x + n[0] * 0.05, e.y + n[1] * 0.05, e.z + n[2] * 0.05);
      });
      if (!held) continue;
      const m = this.splats.take();
      m.position.copy(c).addScaledVector(face, 0.012 + i * 0.0006);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), face).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * 6.3));
      m.scale.setScalar(size);
      m.color.setHex(PAINT[Math.floor(Math.random() * PAINT.length)]!);
      m.opacity = 0.95;
    }
    this.splatDirty = true;
  }

  /** 라운드·경기가 바뀔 때 */
  clear(): void {
    for (const p of [...this.splats.items, ...this.shards.items]) p.visible = false;
    this.moving.length = 0;
    this.spotsLeft = 0;
    this.splatDirty = true;
  }

  update(s: UltSceneState, dt: number): void {
    this.t += dt;
    const spin = this.t;
    this.marks.forEach(({ ring, beam }, i) => {
      const m = s.marks[i];
      ring.visible = beam.visible = m !== undefined;
      if (!m) return;
      const pulse = 1 + 0.05 * Math.sin(spin * 3);
      ring.position.set(m.pos[0], m.pos[1] + 0.03, m.pos[2]);
      ring.scale.setScalar(1.9 * pulse);
      ring.material.color.setHex(LIFE[m.team][0]);
      beam.position.copy(ring.position);
      beam.scale.set(0.55, 1.3 + 0.25 * Math.sin(spin * 2.3), 0.75);
      beam.material.color.setHex(LIFE[m.team][1]);
    });
    this.posts.forEach(({ ring, beam }, i) => {
      const p = s.posts[i];
      ring.visible = beam.visible = p !== undefined;
      if (!p) return;
      ring.position.set(p[0], p[1] + 0.03, p[2]);
      ring.rotation.y = spin * 0.8;
      ring.scale.setScalar(1.7);
      beam.position.copy(ring.position);
      beam.scale.set(0.6, 2.2 + 0.3 * Math.sin(spin * 4 + i), 0.6);
    });
    this.fields.forEach((m, i) => {
      const f = s.fields[i];
      m.visible = f !== undefined;
      if (!f) return;
      const k = Math.min(1, (ULT.opus.time - f.left) / 0.25 + 0.2, f.left / 0.5);
      m.position.set(f.pos[0], f.pos[1] + 0.035, f.pos[2]);
      m.rotation.y = -spin * 0.7;
      m.scale.setScalar(ULT.opus.radius * 2 * (0.4 + 0.6 * k));
      m.material.color.setHex(FIELD[f.team]);
      m.material.opacity = 0.88 * k;
    });
    this.waves.forEach((g, i) => {
      const w = s.waves[i];
      g.visible = w !== undefined;
      if (!w) return;
      g.position.set(w.pos[0] - Math.sin(w.yaw) * w.d, w.pos[1] - 0.6, w.pos[2] - Math.cos(w.yaw) * w.d);
      g.rotation.y = w.yaw;
      const grow = Math.min(1, 0.25 + w.d / 4);
      g.scale.set(1, grow * (1 + 0.03 * Math.sin(spin * 30)), 1);
    });
    this.corpses.forEach((m, i) => {
      const c = s.corpses[i];
      m.visible = c !== undefined;
      if (!c) return;
      m.position.set(c.pos[0], c.pos[1] + 0.55 + Math.sin(spin * 2.5) * 0.05, c.pos[2]);
      m.scale.setScalar(c.aimed ? 0.085 : 0.05);
      m.material.color.setHex(c.aimed ? 0x7df3ff : 0xffffff);
      m.material.opacity = Math.min(1, c.left / 1.5) * (c.aimed ? 1 : 0.75);
    });
    this.scans.forEach((v, i) => {
      const c = s.scans[i];
      v.root.visible = c !== undefined;
      if (!c) return;
      v.root.position.set(...c.pos);
      // 고글이 0.45초에 포물선으로 날아가 시체 위에 멈춘다
      const u = Math.min(1, c.t / 0.45);
      const e = 1 - (1 - u) ** 2;
      const [dx, dy, dz] = [c.from[0] - c.pos[0], c.from[1] - c.pos[1], c.from[2] - c.pos[2]];
      const hover = 1.35 + Math.sin(spin * 2.2) * 0.05;
      v.goggle.position.set(dx * (1 - e), dy * (1 - e) + hover * e + Math.sin(u * Math.PI) * 0.5, dz * (1 - e));
      v.goggle.rotation.set(u < 1 ? u * 12 : -Math.PI / 2, u < 1 ? 0 : spin * 1.6, 0, 'YXZ');
      v.beam.visible = v.ring.visible = u >= 1;
      v.beam.scale.y = hover;
      v.beam.material.opacity = 0.2 + 0.1 * Math.sin(spin * 14);
      v.ring.position.y = 0.05 + (0.5 + 0.5 * Math.sin(spin * 3.4)) * 0.9;
      v.ring.scale.setScalar(1 - (v.ring.position.y / hover) * 0.85);
    });

    const count = { us: 0, them: 0 };
    this.tmp.rotation.set(0, spin * 1.4, 0);
    this.tmp.scale.setScalar(1);
    for (const f of s.undying) {
      if (count[f.team] >= 5) continue;
      this.tmp.position.set(f.x, f.y, f.z);
      this.tmp.updateMatrix();
      this.shells[f.team].setMatrixAt(count[f.team]++, this.tmp.matrix);
    }
    this.shells.us.count = count.us;
    this.shells.them.count = count.them;
    this.spotsLeft = Math.max(0, this.spotsLeft - dt);
    this.ghosts.count = this.spotsLeft > 0 ? this.spots.length : 0;
    this.spots.forEach((q, i) => {
      this.tmp.position.set(...q.pos);
      this.tmp.rotation.set(0, q.yaw, 0);
      this.tmp.updateMatrix();
      this.ghosts.setMatrixAt(i, this.tmp.matrix);
    });
    (this.ghosts.material as THREE.MeshBasicMaterial).opacity = 0.62 * Math.min(1, this.spotsLeft / 0.6) * (0.85 + 0.15 * Math.sin(spin * 12));
    for (const m of [this.shells.us, this.shells.them, this.ghosts]) if (m.count > 0) m.instanceMatrix.needsUpdate = true;

    this.arena.visible = s.arena !== null;
    if (s.arena) {
      this.arena.position.set(...arenaOrigin(s.arena.slot));
      this.barriers.visible = s.arena.barrier;
      this.barriers.material.opacity = 0.7 + 0.15 * Math.sin(spin * 9);
    }

    let n = 0;
    for (const m of this.moving) {
      m.t += dt;
      const u = Math.max(0, Math.min(1, (m.t - m.wait) / m.life));
      if (u >= 1) {
        // 모인 조각은 잠깐 몸에 붙어 빛나다 사라진다
        m.p.opacity = m.join ? Math.max(0, 1 - (m.t - m.wait - m.life) / 0.35) : 0;
        if (m.p.opacity <= 0) {
          m.p.visible = false;
          continue;
        }
      } else {
        const e = m.join ? u * u * (3 - 2 * u) : u * (2 - u);
        m.p.position.lerpVectors(m.from, m.to, e);
        const w = Math.sin(u * Math.PI) * 0.22;
        m.p.position.x += Math.cos(m.t * m.swirl * 3 + m.wait * 20) * w;
        m.p.position.z += Math.sin(m.t * m.swirl * 3 + m.wait * 20) * w;
        m.p.rotation.set(m.t * 5, m.t * 7, 0);
        m.p.opacity = m.join ? Math.min(1, u * 5) : m.t < m.wait ? 0.9 : 1 - u * u;
        m.p.scale.setScalar(m.size * (m.join ? 1 : 1.1 - 0.7 * u));
      }
      this.moving[n++] = m;
    }
    this.moving.length = n;
    this.shards.flush();
    if (this.splatDirty) {
      this.splats.flush();
      this.splatDirty = false;
    }
  }
}
