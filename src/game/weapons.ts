/** 무기 상태와 발사·재장전·교체·스코프. 판정(광선)은 practice/경기 쪽에서 한다. */
import { AGENTS } from '../data/agents';
import { GAIT_SPREAD, MOVE_SPEED, SHOOTING, WEAPONS, recoilOffset, type SpreadGait, type WeaponDef, type WeaponId, type WeaponSlot } from '../data/weapons';
import { THROW, THROWABLE_COUNT, type ThrowableId } from '../data/throwables';
import type { PlayerState } from './player';

const DEG = Math.PI / 180;

export interface WeaponState {
  id: WeaponId;
  mag: number;
  reserve: number;
  cooldown: number;
  reloading: boolean;
  reloadLeft: number;
  /** 연사 누적(반동 패턴 위치, 회복하며 줄어든다) */
  shotIndex: number;
  /** 연사로 늘어난 퍼짐(도) */
  spreadGrowth: number;
  /** 화면 반동(라디안): 위, 좌우 */
  kickPitch: number;
  kickYaw: number;
  sinceShot: number;
  /** 반자동: 손을 뗐다가 다시 눌러야 쏜다 */
  triggerReleased: boolean;
}

export interface Loadout {
  primary: WeaponState | null;
  secondary: WeaponState | null;
  melee: WeaponState;
  current: WeaponSlot;
  equipLeft: number;
  scopeLevel: number;
  throwables: Record<ThrowableId, number>;
  throwType: ThrowableId;
  throwCooldown: number;
  throwArmed: boolean;
  /** 투척물을 손에 든 상태: 발사 버튼이 누르는 동안 조준, 떼면 던지기가 된다 */
  throwReady: boolean;
  /** 연습 모드: 투척물이 줄지 않는다 */
  infiniteThrowables: boolean;
}

export interface CombatInput {
  fire: boolean;
  reload: boolean;
  switchWeapon: boolean;
  /** 아래 칸에서 무기를 바로 고른다 */
  selectSlot: WeaponSlot | null;
  scope: boolean;
  throwHeld: boolean;
  /** 아래 칸에서 투척물을 손에 든다(같은 것을 다시 고르면 내려놓는다) */
  selectThrow: ThrowableId | null;
}

export function emptyCombatInput(): CombatInput {
  return { fire: false, reload: false, switchWeapon: false, selectSlot: null, scope: false, throwHeld: false, selectThrow: null };
}

export function createWeapon(id: WeaponId): WeaponState {
  const def = WEAPONS[id];
  return {
    id, mag: def.magSize, reserve: def.reserve, cooldown: 0, reloading: false, reloadLeft: 0,
    shotIndex: 0, spreadGrowth: 0, kickPitch: 0, kickYaw: 0, sinceShot: 99, triggerReleased: true,
  };
}

export function createLoadout(primary: WeaponId | null, secondary: WeaponId, infiniteThrowables: boolean): Loadout {
  return {
    primary: primary ? createWeapon(primary) : null,
    secondary: createWeapon(secondary),
    melee: createWeapon('knife'),
    current: primary ? 'primary' : 'secondary',
    equipLeft: 0,
    scopeLevel: 0,
    throwables: { ...THROWABLE_COUNT },
    throwType: 'grenade',
    throwCooldown: 0,
    throwArmed: false,
    throwReady: false,
    infiniteThrowables,
  };
}

/** 지금 든 무기의 이동 속도 배율(§F-1 F1-15) */
export function moveSpeedOf(l: Loadout): number {
  return MOVE_SPEED[currentWeapon(l).id] ?? 1;
}

export function currentWeapon(l: Loadout): WeaponState {
  return (l.current === 'primary' ? l.primary : l.current === 'secondary' ? l.secondary : l.melee) ?? l.melee;
}

export function currentDef(l: Loadout): WeaponDef {
  return WEAPONS[currentWeapon(l).id];
}

/** 무기를 지급하고 꺼낸다(연습용 선택, 6단계 상점도 이걸 쓴다) */
export function giveWeapon(l: Loadout, id: WeaponId): void {
  const def = WEAPONS[id];
  const w = createWeapon(id);
  if (def.slot === 'primary') l.primary = w;
  else if (def.slot === 'secondary') l.secondary = w;
  else l.melee = w;
  equip(l, def.slot);
}

/** 그 칸의 무기 */
export function slotWeapon(l: Loadout, slot: WeaponSlot): WeaponState | null {
  return slot === 'primary' ? l.primary : slot === 'secondary' ? l.secondary : l.melee;
}

/**
 * 무기를 칸에 넣고 꺼낸다(줍기·구매). 그 칸에 있던 무기를 돌려준다.
 * 칼 칸에는 넣지 않는다.
 */
export function putWeapon(l: Loadout, w: WeaponState): WeaponState | null {
  const slot = WEAPONS[w.id].slot;
  if (slot === 'melee') return null;
  const old = slotWeapon(l, slot);
  if (slot === 'primary') l.primary = w;
  else l.secondary = w;
  w.reloading = false;
  w.reloadLeft = 0;
  l.throwReady = false;
  l.throwArmed = false;
  equip(l, slot);
  return old;
}

/**
 * 칸의 무기를 빼낸다(버리기·죽을 때·되팔기). 손에 들고 있었으면 주무기 → 보조 → 칼 순으로 바꾼다.
 */
export function takeWeapon(l: Loadout, slot: Exclude<WeaponSlot, 'melee'>): WeaponState | null {
  const w = slotWeapon(l, slot);
  if (!w) return null;
  w.reloading = false;
  w.reloadLeft = 0;
  if (slot === 'primary') l.primary = null;
  else l.secondary = null;
  if (l.current === slot) {
    l.current = 'melee';
    equip(l, l.primary ? 'primary' : l.secondary ? 'secondary' : 'melee');
  }
  return w;
}

function equip(l: Loadout, slot: WeaponSlot): void {
  const old = currentWeapon(l);
  old.reloading = false;
  l.current = slot;
  l.scopeLevel = 0;
  const w = currentWeapon(l);
  w.triggerReleased = false;
  l.equipLeft = WEAPONS[w.id].equipTime;
}

function nextSlot(l: Loadout): WeaponSlot {
  const order: WeaponSlot[] = ['primary', 'secondary', 'melee'];
  let i = order.indexOf(l.current);
  for (let k = 0; k < 3; k++) {
    i = (i + 1) % 3;
    const s = order[i]!;
    if (s === 'melee' || (s === 'primary' ? l.primary : l.secondary)) return s;
  }
  return l.current;
}

export function spreadGait(p: PlayerState): SpreadGait {
  if (!p.grounded && !p.onLadder) return 'air';
  if (p.gait === 'idle') return p.crouched ? 'crouch' : 'idle';
  return p.gait;
}

/** 지금 쏘면 퍼지는 각도(도) */
export function currentSpread(l: Loadout, p: PlayerState): number {
  const def = currentDef(l);
  if (def.cls === 'knife') return 0;
  const w = currentWeapon(l);
  const base = l.scopeLevel > 0 ? def.scopedSpread : def.spread;
  const g = GAIT_SPREAD[spreadGait(p)];
  return (base + w.spreadGrowth) * g.mul + g.add;
}

/** 지금 줌 배율, 줌이 아니면 null */
export function scopeZoom(l: Loadout): number | null {
  if (l.scopeLevel <= 0) return null;
  return currentDef(l).scopeZoom[l.scopeLevel - 1] ?? null;
}

export type WeaponAction =
  | { type: 'fire'; weapon: WeaponId; yaw: number; pitch: number; spread: number; shotNumber: number }
  | { type: 'melee'; weapon: WeaponId; yaw: number; pitch: number }
  | { type: 'empty'; weapon: WeaponId }
  | { type: 'reloadStart'; weapon: WeaponId }
  | { type: 'reloadEnd'; weapon: WeaponId }
  | { type: 'shellIn'; weapon: WeaponId }
  | { type: 'switch'; weapon: WeaponId }
  | { type: 'scope'; level: number }
  | { type: 'throwRelease'; kind: ThrowableId }
  | { type: 'throwSelect'; kind: ThrowableId | null };

function startReload(l: Loadout, w: WeaponState, def: WeaponDef, out: WeaponAction[]): void {
  if (w.reloading || w.mag >= def.magSize || w.reserve <= 0 || def.cls === 'knife') return;
  w.reloading = true;
  w.reloadLeft = def.reloadTime;
  l.scopeLevel = 0;
  out.push({ type: 'reloadStart', weapon: w.id });
}

/**
 * 무기 한 틱. 발사하면 'fire' 동작(조준 각도와 퍼짐)을 돌려주고, 판정은 호출한 쪽이 한다.
 * 반동: 이번 탄은 지금까지의 반동 위치로 나가고, 쏜 뒤 다음 반동 위치로 화면이 올라간다.
 */
export function stepWeapons(l: Loadout, p: PlayerState, input: CombatInput, dt: number): WeaponAction[] {
  const out: WeaponAction[] = [];
  l.equipLeft = Math.max(0, l.equipLeft - dt);
  l.throwCooldown = Math.max(0, l.throwCooldown - dt);

  if (input.switchWeapon || input.selectSlot) {
    const s = input.selectSlot ?? nextSlot(l);
    const has = s === 'melee' || (s === 'primary' ? l.primary : l.secondary) !== null;
    if (has && l.throwReady) {
      l.throwReady = false;
      l.throwArmed = false;
      if (s === l.current) out.push({ type: 'throwSelect', kind: null });
    }
    if (has && s !== l.current) {
      equip(l, s);
      out.push({ type: 'switch', weapon: currentWeapon(l).id });
    }
  }
  if (input.selectThrow) {
    const t = input.selectThrow;
    if (l.throwReady && l.throwType === t) {
      l.throwReady = false;
      l.throwArmed = false;
      out.push({ type: 'throwSelect', kind: null });
    } else if (l.infiniteThrowables || l.throwables[t] > 0) {
      l.throwType = t;
      l.throwReady = true;
      l.scopeLevel = 0;
      out.push({ type: 'throwSelect', kind: t });
    }
  }
  // 투척물을 들고 있으면 발사 버튼이 던지기가 된다
  const throwHeld = input.throwHeld || (l.throwReady && input.fire);
  const fireInput = input.fire && !l.throwReady;

  const w = currentWeapon(l);
  const def = WEAPONS[w.id];
  // 쿨다운은 음수로 남겨 다음 발로 넘긴다(60Hz에서도 분당 발수가 정확하도록)
  // 뇌진탕(§P P-11)이면 다음 발이 그만큼 늦다
  w.cooldown -= dt * (p.concuss > 0 ? AGENTS.museong.trap!.fire : 1);
  w.sinceShot += dt;

  // 반동 회복: 연사 간격보다 오래 안 쏘면 줄어든다
  if (w.sinceShot > (def.recoverDelay ?? 60 / def.rpm + 0.02)) {
    const k = Math.exp(-dt / SHOOTING.recoilRecoverTau);
    w.kickPitch *= k;
    w.kickYaw *= k;
    w.shotIndex *= k;
    w.spreadGrowth *= k;
  }

  // 재장전 진행
  if (w.reloading) {
    w.reloadLeft -= dt;
    if (w.reloadLeft <= 0) {
      if (def.reloadPerShell) {
        w.mag += 1;
        w.reserve -= 1;
        out.push({ type: 'shellIn', weapon: w.id });
        if (w.mag < def.magSize && w.reserve > 0) w.reloadLeft += def.reloadTime;
        else {
          w.reloading = false;
          out.push({ type: 'reloadEnd', weapon: w.id });
        }
      } else {
        const take = Math.min(def.magSize - w.mag, w.reserve);
        w.mag += take;
        w.reserve -= take;
        w.reloading = false;
        out.push({ type: 'reloadEnd', weapon: w.id });
      }
    }
  }

  if (input.reload) startReload(l, w, def, out);

  if (input.scope && def.scopeZoom.length > 0 && !w.reloading && !l.throwReady) {
    l.scopeLevel = (l.scopeLevel + 1) % (def.scopeZoom.length + 1);
    out.push({ type: 'scope', level: l.scopeLevel });
  }

  // 발사
  const wants = def.mode === 'auto' || def.mode === 'melee' ? fireInput : fireInput && w.triggerReleased;
  if (!input.fire) w.triggerReleased = true;
  if (!wants && w.cooldown < 0) w.cooldown = 0;
  if (wants && l.equipLeft === 0 && w.cooldown <= 1e-9) {
    if (def.mode === 'melee') {
      w.cooldown = Math.max(w.cooldown, -dt) + 60 / def.rpm;
      out.push({ type: 'melee', weapon: w.id, yaw: p.yaw, pitch: p.pitch });
    } else {
      if (w.reloading && def.reloadPerShell && w.mag > 0) {
        w.reloading = false;
        out.push({ type: 'reloadEnd', weapon: w.id });
      }
      if (!w.reloading) {
        if (w.mag > 0) {
          const spread = currentSpread(l, p);
          // 퍼짐 안에서 산탄마다 방향을 뽑는 것은 호출한 쪽(시드 난수)이 한다
          out.push({
            type: 'fire', weapon: w.id,
            yaw: p.yaw + w.kickYaw, pitch: p.pitch + w.kickPitch,
            spread, shotNumber: Math.round(w.shotIndex),
          });
          // 저격총은 한 발 쏘면 줌이 풀린다(이번 탄은 줌한 정확도로 나갔다)
          if (def.scopeStyle === 'sniper') l.scopeLevel = 0;
          w.mag -= 1;
          w.cooldown = Math.max(w.cooldown, -dt) + 60 / def.rpm;
          w.triggerReleased = false;
          w.sinceShot = 0;
          w.shotIndex += 1;
          const [kp, ky] = recoilOffset(def.recoil, Math.round(w.shotIndex));
          w.kickPitch = kp * DEG;
          w.kickYaw = ky * DEG;
          w.spreadGrowth = Math.min(Math.max(0, def.spreadMax - def.spread), w.spreadGrowth + def.spreadPerShot);
          if (w.mag === 0) startReload(l, w, def, out);
        } else {
          w.triggerReleased = false;
          out.push({ type: 'empty', weapon: w.id });
          startReload(l, w, def, out);
        }
      }
    }
  }

  // 투척물: 누르는 동안 조준, 떼면 던진다
  if (throwHeld) {
    l.throwArmed = true;
  } else if (l.throwArmed) {
    l.throwArmed = false;
    const t = l.throwType;
    if (l.throwCooldown === 0 && (l.infiniteThrowables || l.throwables[t] > 0)) {
      if (!l.infiniteThrowables) l.throwables[t] -= 1;
      l.throwCooldown = l.infiniteThrowables ? THROW.practiceCooldown : THROW.cooldown;
      out.push({ type: 'throwRelease', kind: t });
      if (l.throwReady) {
        // 던지면 총으로 돌아간다(누르고 있던 발사가 바로 총을 쏘지 않게)
        l.throwReady = false;
        w.triggerReleased = false;
        out.push({ type: 'throwSelect', kind: null });
      }
    }
  }
  if (l.throwReady && !l.infiniteThrowables && l.throwables[l.throwType] <= 0) {
    l.throwReady = false;
    out.push({ type: 'throwSelect', kind: null });
  }

  return out;
}
