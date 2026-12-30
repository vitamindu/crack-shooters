/**
 * 아래 가운데 무기 칸(E1-17): 주무기 칸, 보조무기 전환 키, 투척물 3종을 그림으로 보여 주고, 누르면 고른다.
 * 전환 키와 칼 버튼(BUTTONS.knife)은 누르면 그 무기, 한 번 더 누르면 원래 총으로 돌아간다.
 * 누른 것은 다음 틱에 한 번만 입력으로 나간다(take*).
 */
import { SLOT_BAR } from '../data/controls';
import { THROWABLE_NAME, THROWABLE_ORDER, type ThrowableId } from '../data/throwables';
import { WEAPONS, type WeaponSlot } from '../data/weapons';
import type { Loadout } from '../game/weapons';
import { ICON, throwIcon, weaponIcon } from './icons';

type GunSlot = Exclude<WeaponSlot, 'melee' | 'ult'>;
const SLOTS: readonly GunSlot[] = ['primary', 'secondary'];

/**
 * 전환 버튼을 눌렀을 때 바꿀 칸(바꿀 것이 없으면 null).
 * 이미 그 무기면 보조무기는 주무기로, 칼은 칼을 꺼내기 전에 들던 총으로 돌아간다. 투척물을 들고 있으면 먼저 내려놓는다.
 */
export function toggleTarget(l: Loadout, key: 'secondary' | 'melee', lastGun: GunSlot): WeaponSlot | null {
  if (key === 'secondary' && !l.secondary) return null;
  if (l.current !== key || l.throwReady) return key;
  if (key === 'secondary') return l.primary ? 'primary' : null;
  if (l[lastGun]) return lastGun;
  const other = lastGun === 'primary' ? 'secondary' : 'primary';
  return l[other] ? other : null;
}

interface Cell {
  el: HTMLDivElement;
  icon: HTMLDivElement;
  sub: HTMLDivElement;
  key: string;
}

export class SlotBar {
  private readonly root: HTMLDivElement;
  private readonly weapons: Record<GunSlot, Cell>;
  private readonly throws: Record<ThrowableId, Cell>;
  private pendingSlot: GunSlot | null = null;
  /** 칼을 꺼내기 전에 들던 총 */
  private lastGun: GunSlot = 'primary';
  private pendingThrow: ThrowableId | null = null;
  /** 숫자 키로 고른 칸(누를 때마다 바뀌지 않고 그 무기로만 간다) */
  private pendingDirect: WeaponSlot | null = null;
  private throwsShown = true;

  constructor(hud: HTMLElement) {
    const b = SLOT_BAR;
    const width = 2 * b.weaponW + 3 * b.throwW + 4 * b.gap + b.groupGap;
    this.root = document.createElement('div');
    this.root.className = 'slot-bar';
    this.root.style.left = `${b.centerX - width / 2}px`;
    this.root.style.top = `${b.top}px`;
    this.root.style.height = `${b.height}px`;
    hud.appendChild(this.root);
    let x = 0;
    const make = (w: number, cls: string, onTap: () => void): Cell => {
      const el = document.createElement('div');
      el.className = `slot ${cls}`;
      el.style.left = `${x}px`;
      el.style.width = `${w}px`;
      el.style.height = `${b.height}px`;
      const icon = document.createElement('div');
      icon.className = 'slot-icon';
      const sub = document.createElement('div');
      sub.className = 'slot-sub';
      el.append(icon, sub);
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!el.classList.contains('empty')) onTap();
      });
      this.root.appendChild(el);
      x += w + b.gap;
      return { el, icon, sub, key: '' };
    };
    this.weapons = {} as Record<GunSlot, Cell>;
    for (const s of SLOTS) this.weapons[s] = make(b.weaponW, `slot-weapon slot-${s}`, () => { this.pendingSlot = s; });
    const mark = document.createElement('div');
    mark.className = 'slot-swap-mark';
    mark.innerHTML = ICON.swap;
    this.weapons.secondary.el.appendChild(mark);
    x += b.groupGap;
    this.throws = {} as Record<ThrowableId, Cell>;
    for (const t of THROWABLE_ORDER) this.throws[t] = make(b.throwW, `slot-throw slot-${t}`, () => { this.pendingThrow = t; });
  }

  /** 이번 틱에 바꿀 무기. knife = 칼 버튼을 눌렀나 */
  takeSlot(l: Loadout, knife: boolean): WeaponSlot | null {
    const s = this.pendingSlot;
    this.pendingSlot = null;
    const direct = this.pendingDirect;
    this.pendingDirect = null;
    if (direct) return direct;
    if (knife) return toggleTarget(l, 'melee', this.lastGun);
    return s === 'secondary' ? toggleTarget(l, 'secondary', this.lastGun) : s;
  }

  /** 숫자 키: 그 무기를 바로 든다 */
  select(slot: WeaponSlot): void {
    this.pendingDirect = slot;
  }

  /** 숫자 키: n번째 투척물(칸이 보이고 남아 있을 때) */
  selectThrow(n: number): void {
    const t = THROWABLE_ORDER[n];
    if (t && this.throwsShown && !this.throws[t].el.classList.contains('empty')) this.pendingThrow = t;
  }

  takeThrow(): ThrowableId | null {
    const t = this.pendingThrow;
    this.pendingThrow = null;
    return t;
  }

  /** 투척물 칸 보이기(데스매치는 투척물이 없어 숨기고, 무기 칸만 가운데에 둔다) */
  setThrowsShown(show: boolean): void {
    if (show === this.throwsShown) return;
    this.throwsShown = show;
    const b = SLOT_BAR;
    for (const t of THROWABLE_ORDER) this.throws[t].el.classList.toggle('hidden', !show);
    const width = show ? 2 * b.weaponW + 3 * b.throwW + 4 * b.gap + b.groupGap : 2 * b.weaponW + b.gap;
    this.root.style.left = `${b.centerX - width / 2}px`;
    if (!show) this.pendingThrow = null;
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
    if (!visible) {
      this.pendingSlot = null;
      this.pendingDirect = null;
      this.pendingThrow = null;
    }
  }

  update(l: Loadout): void {
    if (l.current === 'primary' || l.current === 'secondary') this.lastGun = l.current;
    for (const s of SLOTS) {
      const w = l[s];
      const c = this.weapons[s];
      const key = w ? w.id : '';
      if (c.key !== key) {
        c.key = key;
        c.icon.innerHTML = w ? weaponIcon(w.id) : '';
        c.el.setAttribute('aria-label', w ? WEAPONS[w.id].name : '비어 있음');
      }
      c.el.classList.toggle('empty', !w);
      c.el.classList.toggle('on', !!w && l.current === s && !l.throwReady);
      const ammo = w ? String(w.mag) : '';
      if (c.sub.textContent !== ammo) c.sub.textContent = ammo;
    }
    for (const t of THROWABLE_ORDER) {
      const c = this.throws[t];
      if (c.key === '') {
        c.key = t;
        c.icon.innerHTML = throwIcon(t);
        c.el.setAttribute('aria-label', THROWABLE_NAME[t]);
      }
      const n = l.infiniteThrowables ? '∞' : String(l.throwables[t]);
      if (c.sub.textContent !== n) c.sub.textContent = n;
      c.el.classList.toggle('empty', !l.infiniteThrowables && l.throwables[t] <= 0);
      c.el.classList.toggle('on', l.throwReady && l.throwType === t);
    }
  }
}
