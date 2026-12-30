/**
 * 작은 버튼(§E-2-1): 총 버리기, 폭탄 버리기, 줍기(칸이 찬 채로 바꿔 들기).
 * 누른 것은 다음 틱에 한 번만 입력으로 나간다(take).
 */
import { ITEM_BUTTONS } from '../data/controls';
import type { WeaponId } from '../data/weapons';
import { WEAPONS } from '../data/weapons';
import { ICON, weaponIcon } from './icons';

type Kind = keyof typeof ITEM_BUTTONS;

export class ItemButtons {
  private readonly els: Record<Kind, HTMLDivElement>;
  private readonly pickupIcon: HTMLDivElement;
  private readonly pickupName: HTMLDivElement;
  private pending: Record<Kind, boolean> = { drop: false, dropBomb: false, pickup: false };
  private shownPickup: WeaponId | null = null;

  constructor(hud: HTMLElement) {
    this.els = {} as Record<Kind, HTMLDivElement>;
    for (const k of Object.keys(ITEM_BUTTONS) as Kind[]) {
      const b = ITEM_BUTTONS[k];
      const el = document.createElement('div');
      el.className = `item-btn item-${k} hidden`;
      el.style.left = `${b.left}px`;
      el.style.top = `${b.top}px`;
      el.style.width = `${b.w}px`;
      el.style.height = `${b.h}px`;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.pending[k] = true;
      });
      hud.appendChild(el);
      this.els[k] = el;
    }
    this.els.drop.textContent = ITEM_BUTTONS.drop.label;
    this.els.dropBomb.innerHTML = `${ICON.bomb}<span>${ITEM_BUTTONS.dropBomb.label}</span>`;
    this.pickupIcon = document.createElement('div');
    this.pickupIcon.className = 'item-pickup-icon';
    this.pickupName = document.createElement('div');
    this.pickupName.className = 'item-pickup-name';
    this.els.pickup.append(this.pickupIcon, this.pickupName);
  }

  /** 키보드로 누르기. 지금 쓸 수 없으면 false */
  press(k: Kind): boolean {
    if (this.els[k].classList.contains('hidden')) return false;
    this.pending[k] = true;
    return true;
  }

  /** 이번 틱 입력(누른 것만 true) */
  take(): { drop: boolean; dropBomb: boolean; pickup: boolean } {
    const t = this.pending;
    this.pending = { drop: false, dropBomb: false, pickup: false };
    return t;
  }

  /**
   * canDrop: 손에 총(주무기·보조)을 들었나 / carrying: 폭탄을 들었나 / pickup: 바꿔 들 수 있는 무기
   */
  update(canDrop: boolean, carrying: boolean, pickup: WeaponId | null): void {
    this.toggle('drop', canDrop);
    this.toggle('dropBomb', carrying);
    this.toggle('pickup', pickup !== null);
    if (pickup !== this.shownPickup) {
      this.shownPickup = pickup;
      if (pickup) {
        this.pickupIcon.innerHTML = weaponIcon(pickup);
        this.pickupName.textContent = `줍기 · ${WEAPONS[pickup].name}`;
      }
    }
  }

  private toggle(k: Kind, on: boolean): void {
    this.els[k].classList.toggle('hidden', !on);
    if (!on) this.pending[k] = false;
  }
}
