/**
 * 캐릭터(봇·원격 플레이어) 로우폴리 택티컬 요원 모델:
 * 히트박스 데이터(src/data/hitbox.ts) 치수를 유지하면서 전술 헬멧·플레이트 캐리어·어깨 패드·백팩·
 * 2단 관절 다리(허벅지·무릎·부츠)·양손 견착 소총과 호흡/걷기 모션을 적용한다.
 * 팀 색(H3, AGENTS.md 8): 보는 사람 기준 우리 팀 파랑, 상대 빨강.
 */
import * as THREE from 'three';
import { HITBOX } from '../data/hitbox';
import type { Bot } from '../game/bots';

const TEAM_COLOR = { us: 0x3b82f6, them: 0xef4444 } as const;
const TEAM_VISOR = { us: 0x7dd3fc, them: 0xfdba74 } as const;
const TEAM_TEXT = { us: '#8fbaff', them: '#ff8f84' } as const;
const SUIT = 0x2f3640;
const PANTS = 0x272d36;
const GEAR = 0x1c2129;
const SKIN = 0xd9a884;
const GUN_BODY = 0x262b33;
const GUN_WOOD = 0x8a522d;
const FALL_TIME = 0.55;
/** 머리에 맞아 죽으면 더 빨리 넘어간다(§H1-2) */
const HEAD_FALL_TIME = 0.3;
/** 맞으면 상체가 탄이 날아간 쪽으로 움찔(§H1-1) */
const FLINCH_TIME = 0.18;
const FLINCH_ANGLE = 0.22;
/** 쓰러진 몸을 보여 주는 시간(초) */
const BODY_TIME = 4;

interface LegRig {
  hip: THREE.Group;
  knee: THREE.Group;
}

interface Entry {
  root: THREE.Group;
  body: THREE.Group;
  upper: THREE.Group;
  headGroup: THREE.Group;
  arms: THREE.Group;
  legL: LegRig;
  legR: LegRig;
  mats: THREE.MeshLambertMaterial[];
  tag: THREE.Sprite;
  flash: number;
  walk: number;
  idle: number;
  crouch: number;
  dead: number;
  team: 'us' | 'them';
  /** 마지막으로 맞은 탄의 진행 방향(월드 수평 단위 벡터) */
  hitX: number;
  hitZ: number;
  flinch: number;
  fallTime: number;
}

export interface CrouchLegPose {
  /** 골반·상체가 수직으로 내려가는 거리(m) */
  drop: number;
  /** 허벅지 전방 굽힘 각도(rad, 양수 = 앞으로 들림) */
  hipRx: number;
  /** 무릎 후방 접힘 각도(rad, 음수 = 정강이가 뒤로 접혀 발이 바닥에 닿음) */
  kneeRx: number;
}

/**
 * 앉기(crouch: 0→1) 시 상체를 숙이거나 찌그러뜨리지 않고 하체 무릎만 굽혀
 * 발바닥이 지면(y = 0)에 정확히 닿도록 골반 하강량과 고관절·무릎 각도를 계산한다.
 */
export function crouchLegPose(legH: number, crouch: number): CrouchLegPose {
  const c = Math.max(0, Math.min(1, crouch));
  const drop = legH * 0.48 * c;
  const cosA = Math.max(0.25, Math.min(1, (legH - drop) / Math.max(1e-4, legH)));
  const alpha = Math.acos(cosA);
  return { drop, hipRx: alpha, kneeRx: alpha === 0 ? 0 : -2 * alpha };
}

export interface BotPose {
  x: number;
  y: number;
  z: number;
  speed: number;
}

function addBox(
  parent: THREE.Object3D, w: number, h: number, d: number,
  mat: THREE.Material, x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCyl(
  parent: THREE.Object3D, rTop: number, rBot: number, h: number, segs: number,
  mat: THREE.Material, x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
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
    const teamMat = new THREE.MeshLambertMaterial({ color: TEAM_COLOR[team] });
    const suitMat = new THREE.MeshLambertMaterial({ color: SUIT });
    const pantsMat = new THREE.MeshLambertMaterial({ color: PANTS });
    const gearMat = new THREE.MeshLambertMaterial({ color: GEAR });
    const skinMat = new THREE.MeshLambertMaterial({ color: SKIN, flatShading: true });
    const visorMat = new THREE.MeshLambertMaterial({ color: TEAM_VISOR[team], emissive: TEAM_VISOR[team], emissiveIntensity: 0.25 });
    const gunMat = new THREE.MeshLambertMaterial({ color: GUN_BODY });
    const woodMat = new THREE.MeshLambertMaterial({ color: GUN_WOOD });
    const mats = [teamMat, suitMat, pantsMat, gearMat, skinMat];

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const h = HITBOX.head;
    const b = HITBOX.body;
    const l = HITBOX.leg;
    const torsoW = b.max[0] - b.min[0];
    const torsoH = b.max[1] - b.min[1];
    const torsoD = b.max[2] - b.min[2];
    const torsoMidY = (b.min[1] + b.max[1]) / 2;

    // ── 상체 그룹(호흡·걷기 바운스·비틀림 적용)
    const upper = new THREE.Group();
    body.add(upper);

    // 목
    addCyl(upper, 0.055, 0.065, 0.1, 7, skinMat, 0, b.max[1] + 0.03, 0);

    // ── 머리 + 전술 헬멧 + 고글 바이저 + 이어컵 헤드셋
    const headGroup = new THREE.Group();
    headGroup.position.set(h.center[0], h.center[1], h.center[2]);
    upper.add(headGroup);

    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(h.radius * 0.96, 1), skinMat);
    skull.castShadow = true;
    skull.receiveShadow = true;
    headGroup.add(skull);
    // 하관 전술 마스크
    addBox(headGroup, h.radius * 1.4, h.radius * 0.72, h.radius * 1.2, gearMat, 0, -h.radius * 0.32, -h.radius * 0.25);
    // 전술 헬멧 돔 + 챙 + 좌우 이어컵
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(h.radius * 1.12, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56),
      teamMat,
    );
    helm.position.y = 0.015;
    helm.castShadow = true;
    headGroup.add(helm);
    addBox(headGroup, h.radius * 1.75, 0.03, 0.09, gearMat, 0, 0.04, -h.radius * 0.86, 0.14);
    addBox(headGroup, 0.04, 0.08, 0.08, gearMat, -h.radius * 1.06, -0.01, 0);
    addBox(headGroup, 0.04, 0.08, 0.08, gearMat, h.radius * 1.06, -0.01, 0);
    // 고글 바이저(팀 포인트 발광)
    addBox(headGroup, h.radius * 1.55, 0.062, 0.04, visorMat, 0, 0.01, -h.radius * 0.96);

    // ── 몸통: 전투복 베이스 + 팀 색 플레이트 캐리어(조끼) + 어깨 패드 + 탄창 파우치 + 벨트 + 백팩
    // 전투복 코어(허리가 살짝 좁아지는 테이퍼드 실루엣)
    addCyl(upper, torsoW * 0.44, torsoW * 0.36, torsoH * 0.96, 6, suitMat, 0, torsoMidY, 0, 0, Math.PI / 6);
    // 팀 색 전술 조끼(앞·뒤 방탄판)
    addBox(upper, torsoW * 0.88, torsoH * 0.72, torsoD * 0.96, teamMat, 0, torsoMidY + 0.04, 0);
    // 전면 탄창 파우치 3개
    for (const px of [-0.1, 0, 0.1]) {
      addBox(upper, 0.07, 0.12, 0.055, gearMat, px, torsoMidY - 0.06, -torsoD * 0.52);
    }
    // 좌·우 어깨 패드(파울드론)
    addBox(upper, 0.12, 0.11, 0.18, teamMat, -torsoW * 0.52, b.max[1] - 0.07, 0, 0, 0, 0.22);
    addBox(upper, 0.12, 0.11, 0.18, teamMat, torsoW * 0.52, b.max[1] - 0.07, 0, 0, 0, -0.22);
    // 허리 전술 벨트 + 버클
    addBox(upper, torsoW * 0.84, 0.075, torsoD * 0.92, gearMat, 0, b.min[1] + 0.04, 0);
    addBox(upper, 0.07, 0.06, 0.04, teamMat, 0, b.min[1] + 0.04, -torsoD * 0.47);
    // 등쪽 전술 백팩
    addBox(upper, 0.24, 0.32, 0.12, gearMat, 0, torsoMidY + 0.04, torsoD * 0.62);
    addBox(upper, 0.18, 0.08, 0.03, teamMat, 0, torsoMidY + 0.13, torsoD * 0.69);

    // ── 2단 관절 다리(허벅지 → 무릎 관절·보호대 → 정강이 → 전술 부츠)
    const legH = l.max[1] - l.min[1];
    const thighH = legH * 0.5;
    const shinH = legH * 0.5;
    const mkLeg = (x: number, side: number): LegRig => {
      const hip = new THREE.Group();
      hip.position.set(x, l.max[1], 0);
      // 허벅지
      addCyl(hip, 0.085, 0.07, thighH, 7, pantsMat, 0, -thighH / 2, 0);
      // 오른쪽 허벅지 전술 홀스터
      if (side > 0) addBox(hip, 0.045, 0.14, 0.09, gearMat, 0.08, -thighH * 0.48, 0);

      const knee = new THREE.Group();
      knee.position.set(0, -thighH, 0);
      // 무릎 보호대
      addBox(knee, 0.095, 0.09, 0.07, gearMat, 0, 0, -0.055);
      // 정강이
      addCyl(knee, 0.068, 0.056, shinH * 0.82, 7, pantsMat, 0, -shinH * 0.41, 0);
      // 전술 부츠(발목 + 발등)
      addBox(knee, 0.115, 0.1, 0.18, gearMat, 0, -shinH + 0.05, -0.03);
      hip.add(knee);
      body.add(hip);
      return { hip, knee };
    };
    const legL = mkLeg(-0.11, -1);
    const legR = mkLeg(0.11, 1);

    // ── 양팔 + 3인칭 로우폴리 소총(어깨에서 시선 pitch에 맞춰 회전)
    const arms = new THREE.Group();
    arms.position.set(0, b.max[1] - 0.1, -0.02);
    // 왼팔(상완 + 전완 + 장갑 손 → 핸드가드 받침)
    addCyl(arms, 0.052, 0.046, 0.24, 6, suitMat, -0.23, -0.06, -0.1, 1.15, 0, -0.25);
    addCyl(arms, 0.046, 0.04, 0.24, 6, suitMat, -0.12, -0.11, -0.29, 1.45, 0.45, 0);
    addBox(arms, 0.065, 0.058, 0.075, gearMat, 0.01, -0.11, -0.39);
    // 오른팔(상완 + 전완 + 장갑 손 → 권총 손잡이)
    addCyl(arms, 0.052, 0.046, 0.22, 6, suitMat, 0.22, -0.07, -0.08, 1.25, 0, 0.2);
    addCyl(arms, 0.046, 0.04, 0.2, 6, suitMat, 0.13, -0.11, -0.21, 1.4, -0.35, 0);
    addBox(arms, 0.065, 0.058, 0.075, gearMat, 0.06, -0.11, -0.24);

    // 3인칭 로우폴리 소총(리시버 + 우드 핸드가드/스톡 + 원통 총열 + 탄창)
    const rifle = new THREE.Group();
    rifle.position.set(0.05, -0.08, -0.3);
    addBox(rifle, 0.055, 0.075, 0.26, gunMat, 0, 0, 0);
    addBox(rifle, 0.05, 0.055, 0.16, woodMat, 0, -0.005, -0.19);
    addCyl(rifle, 0.014, 0.014, 0.24, 7, gunMat, 0, 0.012, -0.36, Math.PI / 2);
    addBox(rifle, 0.036, 0.13, 0.055, gearMat, 0, -0.09, -0.06, 0.22);
    addBox(rifle, 0.046, 0.075, 0.18, woodMat, 0, -0.018, 0.2, -0.1);
    addBox(rifle, 0.032, 0.032, 0.06, gearMat, 0, 0.052, -0.02);
    arms.add(rifle);
    upper.add(arms);

    const tag = nameTag(bot.name, team);
    tag.position.set(0, 2.08, 0);
    root.add(tag);

    this.group.add(root);
    return { root, body, upper, headGroup, arms, legL, legR, mats, tag, flash: 0, walk: 0, idle: bot.id * 1.3, crouch: 0, dead: 0, team, hitX: 0, hitZ: 0, flinch: 0, fallTime: FALL_TIME };
  }

  flashHit(id: number): void {
    const e = this.entries.get(id);
    if (e) e.flash = 0.1;
  }

  /** 탄이 (dirX, dirZ) 쪽으로 날아가며 맞혔다: 움찔하고, 죽으면 그쪽으로 넘어간다 */
  flinch(id: number, dirX: number, dirZ: number): void {
    const e = this.entries.get(id);
    const len = Math.hypot(dirX, dirZ);
    if (!e || len < 1e-6) return;
    e.hitX = dirX / len;
    e.hitZ = dirZ / len;
    e.flinch = FLINCH_TIME;
  }

  /** 죽었다(킬 이벤트): 머리면 더 빨리 넘어간다 */
  die(id: number, head: boolean): void {
    const e = this.entries.get(id);
    if (e) e.fallTime = head ? HEAD_FALL_TIME : FALL_TIME;
  }

  /** 라운드가 바뀌어 다시 살아나면 쓰러짐 표시를 지운다 */
  revive(id: number): void {
    const e = this.entries.get(id);
    if (e) {
      e.dead = 0;
      e.hitX = e.hitZ = 0;
      e.fallTime = FALL_TIME;
    }
  }

  /**
   * poses는 보간한 위치. showTag(id)가 거짓이면 이름표를 숨긴다(상대는 보일 때만).
   * hiddenId는 관전 중인 봇(1인칭이라 몸을 숨긴다).
   */
  update(bots: readonly Bot[], poses: ReadonlyMap<number, BotPose>, dt: number, showTag: (b: Bot) => boolean, hiddenId: number | null): void {
    const seen = new Set<number>();
    const legTop = HITBOX.leg.max[1];
    const legH = HITBOX.leg.max[1] - HITBOX.leg.min[1];
    const crouchK = 1 - Math.exp(-dt / 0.08);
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
      if (p.alive) {
        if (e.dead > 0) {
          e.hitX = e.hitZ = 0;
          e.fallTime = FALL_TIME;
        }
        e.dead = 0;
      } else e.dead += dt;
      const visible = bot.id !== hiddenId && (p.alive || e.dead < BODY_TIME);
      e.root.visible = visible;
      if (!visible) continue;
      e.root.position.set(pose.x, pose.y, pose.z);
      e.root.rotation.y = p.yaw;
      e.body.scale.y = 1;

      // 맞은 탄의 진행 방향을 몸 기준으로(맞은 적 없으면 뒤쪽)
      const c = Math.cos(p.yaw);
      const sn = Math.sin(p.yaw);
      let lx = e.hitX * c - e.hitZ * sn;
      let lz = e.hitX * sn + e.hitZ * c;
      if (e.hitX === 0 && e.hitZ === 0) {
        lx = 0;
        lz = 1;
      }
      // 쓰러짐(§H1-2): 탄이 날아간 쪽으로 넘어간다. 가속하듯 넘어가고 바닥에서 살짝 튄다
      const u = p.alive ? 0 : Math.min(1, e.dead / e.fallTime);
      const settle = u > 0.85 && u < 1 ? Math.sin(((u - 0.85) / 0.15) * Math.PI) * 0.04 : 0;
      const fall = u * u * (1.6 - 0.6 * u) - settle;
      const ang = fall * (Math.PI / 2) * 0.95;
      e.body.rotation.x = ang * lz;
      e.body.rotation.z = -ang * lx;
      e.body.position.y = fall * 0.12;
      // 움찔: 상체가 맞은 쪽으로 잠깐 젖혀진다
      e.flinch = Math.max(0, e.flinch - dt);
      const fl = p.alive ? Math.sin((e.flinch / FLINCH_TIME) * Math.PI) * FLINCH_ANGLE : 0;

      // 앉기: 상체는 꼿꼿하게 세운 채 하체(고관절·무릎)만 굽혀 낮아진다
      e.crouch += ((p.crouched && p.alive ? 1 : 0) - e.crouch) * crouchK;
      const cp = crouchLegPose(legH, e.crouch);

      // 2단 관절 걷기 + 하체 앉기 + 상체 바운스·아이들 호흡 모션
      e.idle += dt * 2.4;
      const k = Math.min(1, pose.speed / 5.5);
      e.walk += dt * (4 + 8.5 * k);
      const s = p.alive ? Math.sin(e.walk) * k : 0;
      const swingScale = 1 - e.crouch * 0.45;
      const swingL = s * 0.68 * swingScale;
      const swingR = -s * 0.68 * swingScale;
      e.legL.hip.position.y = legTop - cp.drop;
      e.legR.hip.position.y = legTop - cp.drop;
      e.legL.hip.rotation.x = cp.hipRx + swingL;
      e.legR.hip.rotation.x = cp.hipRx + swingR;
      // 뒤로 빠지는 다리 무릎이 뒤쪽(+Z, 음수 각도)으로 자연스럽게 접힌다
      e.legL.knee.rotation.x = p.alive ? cp.kneeRx - Math.max(0, -swingL) * 0.95 : -0.25;
      e.legR.knee.rotation.x = p.alive ? cp.kneeRx - Math.max(0, -swingR) * 0.95 : -0.15;

      const breath = p.alive ? Math.sin(e.idle) * 0.012 : 0;
      const bounce = p.alive ? Math.abs(Math.cos(e.walk)) * 0.032 * k * swingScale : 0;
      e.upper.position.y = -cp.drop + breath + bounce;
      e.upper.rotation.y = p.alive ? s * 0.08 : 0;
      e.upper.rotation.x = fl * lz;
      e.upper.rotation.z = -fl * lx;
      e.headGroup.rotation.x = p.alive ? p.pitch * 0.55 : 0;
      e.arms.rotation.x = p.alive ? p.pitch : 0;

      e.tag.visible = p.alive && showTag(bot);
      e.tag.position.y = 2.08 - cp.drop;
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
