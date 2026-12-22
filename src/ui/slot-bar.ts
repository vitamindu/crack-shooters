/**
 * 아래 가운데 무기 칸(E1-17): 주무기·보조·칼 + 투척물 3종을 그림으로 보여 주고, 누르면 고른다.
 * 누른 것은 다음 틱에 한 번만 입력으로 나간다(take*).
 */
import { SLOT_BAR } from '../data/controls';
import { THROWABLE_NAME, THROWABLE_ORDER, type ThrowableId } from '../data/throwables';
import { WEAPONS, type WeaponSlot } from '../data/weapons';
import type { Loadout } from '../game/weapons';
import { throwIcon, weaponIcon } from './icons';

const SLOTS: readonly WeaponSlot[] = ['primary', 'secondary', 'melee'];

interface Cell {
  el: HTMLDivElement;
  icon: HTMLDivElement;
  sub: HTMLDivElement;
  key: string;
}

export class SlotBar {
  private readonly root: HTMLDivElement;
  private readonly weapons: Record<WeaponSlot, Cell>;
  private readonly throws: Record<ThrowableId, Cell>;
  private pendingSlot: WeaponSlot | null = null;
  private pendingThrow: ThrowableId | null = null;
  private throwsShown = true;

  constructor(hud: HTMLElement) {
    const b = SLOT_BAR;
    const width = 3 * b.weaponW + 3 * b.throwW + 4 * b.gap + b.groupGap;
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
    this.weapons = {} as Record<WeaponSlot, Cell>;
    for (const s of SLOTS) this.weapons[s] = make(b.weaponW, `slot-weapon slot-${s}`, () => { this.pendingSlot = s; });
    x += b.groupGap;
    this.throws = {} as Record<ThrowableId, Cell>;
    for (const t of THROWABLE_ORDER) this.throws[t] = make(b.throwW, `slot-throw slot-${t}`, () => { this.pendingThrow = t; });
  }

  takeSlot(): WeaponSlot | null {
    const s = this.pendingSlot;
    this.pendingSlot = null;
    return s;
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
    const width = show ? 3 * b.weaponW + 3 * b.throwW + 4 * b.gap + b.groupGap : 3 * b.weaponW + 2 * b.gap;
    this.root.style.left = `${b.centerX - width / 2}px`;
    if (!show) this.pendingThrow = null;
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
    if (!visible) {
      this.pendingSlot = null;
      this.pendingThrow = null;
    }
  }

  update(l: Loadout): void {
    for (const s of SLOTS) {
      const w = s === 'primary' ? l.primary : s === 'secondary' ? l.secondary : l.melee;
      const c = this.weapons[s];
      const key = w ? w.id : '';
      if (c.key !== key) {
        c.key = key;
        c.icon.innerHTML = w ? weaponIcon(w.id) : '';
        c.el.setAttribute('aria-label', w ? WEAPONS[w.id].name : '비어 있음');
      }
      c.el.classList.toggle('empty', !w);
      c.el.classList.toggle('on', !!w && l.current === s && !l.throwReady);
      const ammo = w && WEAPONS[w.id].cls !== 'knife' ? String(w.mag) : '';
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
