/**
 * 아래 가운데 무기 칸(E1-17): 주무기 칸, 보조무기 전환 키를 그림으로 보여 주고, 누르면 고른다.
 * 전환 키와 칼 버튼(BUTTONS.knife)은 누르면 그 무기, 한 번 더 누르면 원래 총으로 돌아간다.
 * 누른 것은 다음 틱에 한 번만 입력으로 나간다(take*).
 */
import { SLOT_BAR } from '../data/controls';
import { WEAPONS, type WeaponSlot } from '../data/weapons';
import type { Loadout } from '../game/weapons';
import { ICON, weaponIcon } from './icons';

type GunSlot = Exclude<WeaponSlot, 'melee' | 'ult'>;
const SLOTS: readonly GunSlot[] = ['primary', 'secondary'];

/**
 * 전환 버튼을 눌렀을 때 바꿀 칸(바꿀 것이 없으면 null).
 * 이미 그 무기면 보조무기는 주무기로, 칼은 칼을 꺼내기 전에 들던 총으로 돌아간다.
 */
export function toggleTarget(l: Loadout, key: 'secondary' | 'melee', lastGun: GunSlot): WeaponSlot | null {
  if (key === 'secondary' && !l.secondary) return null;
  if (l.current !== key) return key;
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
  /** 컴퓨터 조작에서만 보이는 폭탄 칸(§F-3) */
  private readonly bomb: Cell;
  private pendingSlot: GunSlot | null = null;
  /** 칼을 꺼내기 전에 들던 총 */
  private lastGun: GunSlot = 'primary';
  /** 숫자 키로 고른 칸(누를 때마다 바뀌지 않고 그 무기로만 간다) */
  private pendingDirect: WeaponSlot | null = null;
  private bombShown = false;

  constructor(hud: HTMLElement) {
    const b = SLOT_BAR;
    this.root = document.createElement('div');
    this.root.className = 'slot-bar';
    this.place();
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
    this.bomb = make(b.bombW, 'slot-bomb hidden', () => undefined);
    this.bomb.icon.innerHTML = ICON.bomb;
    this.bomb.el.setAttribute('aria-label', '폭탄');
  }

  /** 보이는 칸들을 가운데에 */
  private place(): void {
    const b = SLOT_BAR;
    const width = 2 * b.weaponW + b.gap + (this.bombShown ? b.gap + b.groupGap + b.bombW : 0);
    this.root.style.left = `${b.centerX - width / 2}px`;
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

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
    if (!visible) {
      this.pendingSlot = null;
      this.pendingDirect = null;
    }
  }

  /** bomb: 폭탄 칸을 보이나, bombOut: 폭탄을 손에 들었나 */
  update(l: Loadout, bomb = false, bombOut = false): void {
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
      c.el.classList.toggle('on', !!w && l.current === s && !bombOut);
      const ammo = w ? String(w.mag) : '';
      if (c.sub.textContent !== ammo) c.sub.textContent = ammo;
    }
    if (bomb !== this.bombShown) {
      this.bombShown = bomb;
      this.bomb.el.classList.toggle('hidden', !bomb);
      this.place();
    }
    this.bomb.el.classList.toggle('on', bombOut);
  }
}
