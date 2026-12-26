/**
 * 캐릭터(봇·원격 플레이어) 모델: "실사 특수부대"(src/render/models/operator.ts).
 * 히트박스 데이터(src/data/hitbox.ts) 치수를 유지하고, 관절(상체·머리·팔·고관절·무릎) 리그에
 * 호흡/걷기/앉기/움찔/쓰러짐 모션을 적용한다.
 * 양 팀 겉모습은 같고, 보는 사람 기준 상대 팀에만 테두리 빛(빨강·노랑·보라 중 설정)을 두른다. 아군은 파란 이름표와, 가려졌을 때의 파란 실루엣으로 구분.
 */
import * as THREE from 'three';
import { HITBOX } from '../data/hitbox';
import { ULT } from '../data/ults';
import type { Bot } from '../game/bots';
import type { Cover } from './ally-cover';
import { buildGhost, buildOperator, disposeOperator, setHitFlash, setOutline, setSilhouette, setThermal, type Ghost, type OperatorRig, type OutlineColor, type RigMaterial } from './models/operator';

/** 맵을 어둡게 한 만큼(scene.ts LOOK) 캐릭터는 밝혀서 그늘에서도 군복과 얼굴이 뭉개지지 않게 한다 */
const BODY_LIFT = 2.5;

const ALLY_TEXT = '#8fbaff';
const FALL_TIME = 0.3;
/** 머리에 맞아 죽으면 더 빨리 넘어간다(§H1-2) */
const HEAD_FALL_TIME = 0.2;
/** 맞으면 상체가 탄이 날아간 쪽으로 움찔(§H1-1) */
const FLINCH_TIME = 0.18;
const FLINCH_ANGLE = 0.22;
/** 쓰러진 몸을 보여 주는 시간(초). 1.0.0: 바로 사라진다 */
const BODY_TIME = 0.3;

/** 되살아나기 이만큼 전부터 몸이 보인다(초) */
const REBIRTH_SHOW = 0.3;

interface LegRig {
  hip: THREE.Group;
  knee: THREE.Group;
}

interface Entry {
  rig: OperatorRig;
  root: THREE.Group;
  body: THREE.Group;
  upper: THREE.Group;
  headGroup: THREE.Group;
  arms: THREE.Group;
  legL: LegRig;
  legR: LegRig;
  mats: RigMaterial[];
  /** 아군만 있다(상대 이름표는 1.0.0에서 없앰) */
  tag: THREE.Sprite | null;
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
  /** 위치 추출로 드러난 모습(상대만) */
  ghost: Ghost | null;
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

function nameTag(name: string): THREE.Sprite {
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
    g.fillStyle = ALLY_TEXT;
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
  private outline: OutlineColor = 'red';
  private revealLeft = 0;

  /** 적 테두리 빛 색을 바꾼다(설정) */
  setEnemyOutline(color: OutlineColor): void {
    this.outline = color;
    for (const e of this.entries.values()) if (e.team === 'them') setOutline(e.rig, color);
  }

  private build(bot: Bot): Entry {
    const team = bot.team;
    const rig = buildOperator(team, bot.agent);
    for (const m of rig.mats) m.color.setScalar(BODY_LIFT);
    const { root, body, upper, headGroup, arms, legL, legR, mats } = rig;
    if (team === 'them') {
      setOutline(rig, this.outline);
      setThermal(rig, false);
    } else setSilhouette(rig, 'off');
    const tag = team === 'us' ? nameTag(bot.name) : null;
    if (tag) {
      tag.position.set(0, 2.08, 0);
      root.add(tag);
    }

    const ghost = team === 'them' ? buildGhost(rig) : null;
    if (ghost) this.group.add(ghost.mesh);
    this.group.add(root);
    return { rig, root, body, upper, headGroup, arms, legL, legR, mats, tag, flash: 0, walk: 0, idle: bot.id * 1.3, crouch: 0, dead: 0, team, hitX: 0, hitZ: 0, flinch: 0, fallTime: FALL_TIME, ghost };
  }

  /** 위치 추출: 그 순간의 자리와 자세 그대로 실루엣을 벽 너머로 남긴다 */
  reveal(spots: readonly { id: number; pos: readonly [number, number, number]; yaw: number }[]): void {
    this.revealLeft = ULT.scan.show;
    for (const e of this.entries.values()) if (e.ghost) e.ghost.mesh.visible = false;
    for (const s of spots) {
      const g = this.entries.get(s.id)?.ghost;
      if (!g) continue;
      g.freeze();
      g.mesh.position.set(...s.pos);
      g.mesh.rotation.y = s.yaw;
      g.mesh.visible = true;
    }
  }

  private fadeGhosts(dt: number): void {
    if (this.revealLeft <= 0) return;
    this.revealLeft -= dt;
    const o = 0.72 * Math.max(0, Math.min(1, this.revealLeft / 0.6));
    for (const { ghost } of this.entries.values()) {
      if (!ghost) continue;
      ghost.mesh.material.opacity = o;
      if (o <= 0) ghost.mesh.visible = false;
    }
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
   * poses는 보간한 위치. coverOf(b)는 아군이 벽·연막에 가려졌나(가려졌을 때만 실루엣을 그린다).
   * hidden(b)면 몸을 숨긴다(1인칭으로 관전 중인 봇, 다른 차원에 있는 사람). 모델은 지우지 않는다.
   */
  update(bots: readonly Bot[], poses: ReadonlyMap<number, BotPose>, dt: number, coverOf: (b: Bot) => Cover, hidden: (b: Bot) => boolean): void {
    this.fadeGhosts(dt);
    const seen = new Set<number>();
    const legTop = HITBOX.leg.max[1];
    const legH = HITBOX.leg.max[1] - HITBOX.leg.min[1];
    const crouchK = 1 - Math.exp(-dt / 0.08);
    for (const bot of bots) {
      seen.add(bot.id);
      let e = this.entries.get(bot.id);
      if (!e || e.team !== bot.team || e.rig.agent !== bot.agent) {
        if (e) this.drop(e);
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
      // 표식에서 되살아나는 동안은 조각이 모이는 모습만 보인다
      const visible = !hidden(bot) && p.rebirth < REBIRTH_SHOW && (p.alive || e.dead < BODY_TIME);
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

      if (e.tag) {
        e.tag.visible = p.alive;
        e.tag.position.y = 2.08 - cp.drop;
        setSilhouette(e.rig, p.alive ? coverOf(bot) : 'off');
      }
      // 우리 팀 트랩에 걸린 상대
      if (e.team === 'them') setThermal(e.rig, p.alive && p.snare !== null);
      e.flash = Math.max(0, e.flash - dt);
      setHitFlash(e.mats, e.flash > 0);
    }
    for (const [id, e] of this.entries) {
      if (!seen.has(id)) {
        this.drop(e);
        this.entries.delete(id);
      }
    }
  }

  /** 봇을 빼고 이 봇만 쓰던 재질·이름표를 지운다 */
  private drop(e: Entry): void {
    this.group.remove(e.root);
    if (e.ghost) {
      this.group.remove(e.ghost.mesh);
      e.ghost.mesh.material.dispose();
    }
    disposeOperator(e.rig);
    e.tag?.material.map?.dispose();
    e.tag?.material.dispose();
  }

  clear(): void {
    for (const e of this.entries.values()) this.drop(e);
    this.entries.clear();
  }
}
