/**
 * 봇 모델(4단계): 히트박스 데이터(src/data/hitbox.ts)로 몸을 그려 그래픽과 판정이 같다.
 * 팀 색(H3, AGENTS.md 8): 보는 사람 기준 우리 팀 파랑, 상대 빨강. 이름표·걷기·쓰러짐은 화면 전용.
 */
import * as THREE from 'three';
import { HITBOX } from '../data/hitbox';
import type { Bot } from '../game/bots';
import { hitboxScaleY } from '../game/dummies';

const TEAM_COLOR = { us: 0x3d7bea, them: 0xd8443a } as const;
const TEAM_TEXT = { us: '#8fbaff', them: '#ff8f84' } as const;
const SKIN = 0xd9b48c;
const PANTS = 0x3a3f46;
const GUN = 0x1c1e22;
const FALL_TIME = 0.35;
/** 쓰러진 몸을 보여 주는 시간(초) */
const BODY_TIME = 4;

interface Entry {
  root: THREE.Group;
  body: THREE.Group;
  arms: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  mats: THREE.MeshLambertMaterial[];
  tag: THREE.Sprite;
  flash: number;
  walk: number;
  dead: number;
  team: 'us' | 'them';
}

export interface BotPose {
  x: number;
  y: number;
  z: number;
  speed: number;
}

function box(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}

function nameTag(name: string, team: 'us' | 'them'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    g.font = '900 38px "Noto Sans KR", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(0,0,0,0.75)';
    g.strokeText(name, 128, 34);
    g.fillStyle = TEAM_TEXT[team];
    g.fillText(name, 128, 34);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // 거리와 상관없이 화면에서 같은 크기
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(0.16, 0.04, 1);
  s.renderOrder = 10;
  return s;
}

export class BotsView {
  readonly group = new THREE.Group();
  private entries = new Map<number, Entry>();

  private build(bot: Bot): Entry {
    const team = bot.team;
    const vest = new THREE.MeshLambertMaterial({ color: TEAM_COLOR[team] });
    const skin = new THREE.MeshLambertMaterial({ color: SKIN });
    const pants = new THREE.MeshLambertMaterial({ color: PANTS });
    const gunMat = new THREE.MeshLambertMaterial({ color: GUN });
    const helmet = new THREE.MeshLambertMaterial({ color: TEAM_COLOR[team] });
    const mats = [vest, skin, pants, helmet];

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    // 머리(히트박스 구) + 헬멧
    const h = HITBOX.head;
    const head = new THREE.Mesh(new THREE.SphereGeometry(h.radius, 14, 10), skin);
    head.position.set(h.center[0], h.center[1], h.center[2]);
    body.add(head);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(h.radius * 1.06, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), helmet);
    cap.position.copy(head.position);
    body.add(cap);
    const visor = box(0.2, 0.05, 0.02, gunMat);
    visor.position.set(0, h.center[1] + 0.02, h.center[2] - h.radius + 0.01);
    body.add(visor);

    // 몸통(히트박스 상자)
    const b = HITBOX.body;
    const torso = box(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2], vest);
    torso.position.set(0, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
    body.add(torso);

    // 다리: 히트박스 다리 상자 안에 두 개, 엉덩이에서 흔든다
    const l = HITBOX.leg;
    const legH = l.max[1] - l.min[1];
    const legW = (l.max[0] - l.min[0]) / 2 - 0.02;
    const mkLeg = (x: number): THREE.Group => {
      const g = new THREE.Group();
      g.position.set(x, l.max[1], 0);
      const m = box(legW, legH, l.max[2] - l.min[2], pants);
      m.position.set(0, -legH / 2, 0);
      g.add(m);
      body.add(g);
      return g;
    };
    const legL = mkLeg(-legW / 2 - 0.01);
    const legR = mkLeg(legW / 2 + 0.01);

    // 팔과 총: 어깨에서 시선 위아래로 돈다(앞 = -Z)
    const arms = new THREE.Group();
    arms.position.set(0, b.max[1] - 0.08, 0);
    const armL = box(0.09, 0.09, 0.42, vest);
    armL.position.set(-0.2, -0.06, -0.2);
    const armR = box(0.09, 0.09, 0.42, vest);
    armR.position.set(0.16, -0.08, -0.16);
    const gun = box(0.07, 0.1, 0.62, gunMat);
    gun.position.set(0.05, -0.08, -0.4);
    arms.add(armL, armR, gun);
    body.add(arms);

    const tag = nameTag(bot.name, team);
    tag.position.set(0, 2.05, 0);
    root.add(tag);

    this.group.add(root);
    return { root, body, arms, legL, legR, mats, tag, flash: 0, walk: 0, dead: 0, team };
  }

  flashHit(id: number): void {
    const e = this.entries.get(id);
    if (e) e.flash = 0.1;
  }

  /** 라운드가 바뀌어 다시 살아나면 쓰러짐 표시를 지운다 */
  revive(id: number): void {
    const e = this.entries.get(id);
    if (e) e.dead = 0;
  }

  /**
   * poses는 보간한 위치. showTag(id)가 거짓이면 이름표를 숨긴다(상대는 보일 때만).
   * hiddenId는 관전 중인 봇(1인칭이라 몸을 숨긴다).
   */
  update(bots: readonly Bot[], poses: ReadonlyMap<number, BotPose>, dt: number, showTag: (b: Bot) => boolean, hiddenId: number | null): void {
    const seen = new Set<number>();
    for (const bot of bots) {
      seen.add(bot.id);
      let e = this.entries.get(bot.id);
      if (!e || e.team !== bot.team) {
        if (e) this.group.remove(e.root);
        e = this.build(bot);
        this.entries.set(bot.id, e);
      }
      const p = bot.p;
      const pose = poses.get(bot.id) ?? { x: p.x, y: p.y, z: p.z, speed: 0 };
      if (p.alive) e.dead = 0;
      else e.dead += dt;
      const visible = bot.id !== hiddenId && (p.alive || e.dead < BODY_TIME);
      e.root.visible = visible;
      if (!visible) continue;
      e.root.position.set(pose.x, pose.y, pose.z);
      e.root.rotation.y = p.yaw;
      const sy = hitboxScaleY(p.crouched);
      e.body.scale.y = sy;
      // 쓰러짐: 뒤로 넘어간다
      const fall = p.alive ? 0 : Math.min(1, e.dead / FALL_TIME);
      e.body.rotation.x = fall * (Math.PI / 2) * 0.95;
      e.body.position.y = fall * 0.12;
      // 걷기: 속도에 비례해 다리를 흔든다
      const k = Math.min(1, pose.speed / 5.5);
      e.walk += dt * (4 + 8 * k);
      const swing = p.alive ? Math.sin(e.walk) * 0.7 * k : 0;
      e.legL.rotation.x = swing;
      e.legR.rotation.x = -swing;
      e.arms.rotation.x = p.alive ? p.pitch : 0;
      e.tag.visible = p.alive && showTag(bot);
      e.tag.position.y = 2.05 * sy;
      e.flash = Math.max(0, e.flash - dt);
      const white = e.flash > 0;
      e.mats.forEach((m) => m.emissive.setHex(white ? 0x553333 : 0x000000));
    }
    for (const [id, e] of this.entries) {
      if (!seen.has(id)) {
        this.group.remove(e.root);
        this.entries.delete(id);
      }
    }
  }

  clear(): void {
    for (const e of this.entries.values()) this.group.remove(e.root);
    this.entries.clear();
  }
}
