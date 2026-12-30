/**
 * 구매 창(§E-2 E2-10): 폭파 모드 구매 단계에 "구매" 버튼 → 큰 창.
 * 종류별 세로 줄(권총 · 기관단총 · 산탄총 · 소총 · 저격총 · 장비), 줄 안은 값싼 것부터. 칸마다 그림·이름·가격, 돈이 모자라면 어둡게,
 * 안 쓴 산 것은 "되팔기". 누른 것은 다음 틱에 한 번만 입력으로 나간다(take).
 */
import { ARMOR, isArmor, isThrowable, priceOf, THROW_MAX, type ShopItem } from '../data/economy';
import { THROWABLE_NAME } from '../data/throwables';
import { WEAPONS, WEAPON_GROUPS } from '../data/weapons';
import type { BuyCheck } from '../game/economy';
import { ICON, throwIcon, weaponIcon } from './icons';
import { setText } from './dom';

/** 구매 창 세로 줄: 무기 종류(WEAPON_GROUPS) + 장비(방어구·투척물) */
const COLUMNS: readonly { id: string; name: string; items: readonly ShopItem[] }[] = [
  ...WEAPON_GROUPS.map((g) => ({ id: g.id, name: g.name, items: g.items as readonly ShopItem[] })),
  { id: 'gear', name: '장비', items: ['light', 'heavy', 'smoke', 'flash', 'grenade'] },
];

const CLASS_NAME: Record<string, string> = { pistol: '권총', rifle: '소총', smg: 'SMG', sniper: '저격', shotgun: '샷건' };

function div(parent: HTMLElement, className: string, text = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  if (text) el.textContent = text;
  parent.appendChild(el);
  return el;
}

function itemName(item: ShopItem): string {
  if (isArmor(item)) return ARMOR[item].name;
  if (isThrowable(item)) return THROWABLE_NAME[item];
  return WEAPONS[item].name;
}

function itemSub(item: ShopItem): string {
  if (isArmor(item)) return `방어 ${ARMOR[item].value}`;
  if (isThrowable(item)) return `최대 ${THROW_MAX[item]}개`;
  return CLASS_NAME[WEAPONS[item].cls] ?? '';
}

function itemIcon(item: ShopItem): string {
  if (item === 'light') return ICON.vestLight;
  if (item === 'heavy') return ICON.vestHeavy;
  if (isThrowable(item)) return throwIcon(item);
  return weaponIcon(item);
}

export interface ShopView {
  /** 구매 창을 쓸 수 있나(폭파 구매 단계, 살아 있음) */
  allowed: boolean;
  money: number;
  timeLeft: number;
  check: (item: ShopItem) => BuyCheck;
  sellable: readonly ShopItem[];
  /** 투척물 개수(표시용) */
  count: (item: ShopItem) => number | null;
}

interface Card {
  el: HTMLDivElement;
  sub: HTMLDivElement;
  sell: HTMLDivElement;
}

export class Shop {
  private readonly btn: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private readonly title: HTMLDivElement;
  private readonly cards = new Map<ShopItem, Card>();
  private readonly moneyEl: HTMLDivElement;
  private pending: { buy: ShopItem | null; sell: ShopItem | null } = { buy: null, sell: null };

  constructor(hud: HTMLElement, private readonly onTap: () => void) {
    this.moneyEl = div(hud, 'hud-money hidden');
    this.btn = div(hud, 'shop-btn hidden', '구매');
    this.btn.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.panel.classList.toggle('hidden');
      this.onTap();
    });
    this.panel = div(hud, 'shop-panel hidden');
    const head = div(this.panel, 'shop-head');
    this.title = div(head, 'shop-title');
    div(head, 'shop-hint', '종류별 · 값싼 것부터');
    const cols = div(this.panel, 'shop-cols');
    for (const col of COLUMNS) {
      const grid = div(cols, 'shop-col');
      grid.dataset.col = col.id;
      div(grid, 'shop-col-head', col.name);
      for (const item of col.items) {
        const el2 = div(grid, 'shop-item');
        el2.dataset.item = item;
        const icon = div(el2, 'shop-icon');
        icon.innerHTML = itemIcon(item);
        const row = div(el2, 'shop-row');
        div(row, 'shop-name', itemName(item));
        const price = priceOf(item);
        div(row, 'shop-price', price === 0 ? '무료' : `${price}`);
        const sub = div(el2, 'shop-sub', itemSub(item));
        const sell = div(el2, 'shop-sell hidden', `되팔기 +${price}`);
        el2.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          if (el2.classList.contains('off')) return;
          this.pending.buy = item;
          this.onTap();
        });
        sell.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          this.pending.sell = item;
          this.onTap();
        });
        this.cards.set(item, { el: el2, sub, sell });
      }
    }
    const close = div(head, 'shop-close', '닫기');
    close.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.panel.classList.add('hidden');
    });
  }

  get open(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  /** 키보드로 여닫기(구매할 수 있을 때만) */
  toggle(open = !this.open): void {
    this.panel.classList.toggle('hidden', !open || this.btn.classList.contains('hidden'));
  }

  take(): { buy: ShopItem | null; sell: ShopItem | null } {
    const t = this.pending;
    this.pending = { buy: null, sell: null };
    return t;
  }

  /** money: 폭파 모드면 돈 표시(null이면 숨김) */
  update(v: ShopView | null, money: number | null): void {
    this.moneyEl.classList.toggle('hidden', money === null);
    if (money !== null) setText(this.moneyEl, `돈 ${money}`);
    const allowed = v?.allowed ?? false;
    this.btn.classList.toggle('hidden', !allowed);
    if (!allowed || !v) {
      this.panel.classList.add('hidden');
      this.pending = { buy: null, sell: null };
      return;
    }
    if (!this.open) return;
    this.title.textContent = `구매 · 돈 ${v.money} · ${Math.max(0, Math.ceil(v.timeLeft))}초`;
    for (const [item, c] of this.cards) {
      const chk = v.check(item);
      const sellable = v.sellable.includes(item);
      c.el.classList.toggle('owned', chk === 'owned' || chk === 'full');
      c.el.classList.toggle('off', chk !== 'ok');
      c.sell.classList.toggle('hidden', !sellable);
      const n = v.count(item);
      if (n !== null && isThrowable(item)) setText(c.sub, `${n} / ${THROW_MAX[item]}개`);
      else if (chk === 'owned') setText(c.sub, '가짐');
      else setText(c.sub, itemSub(item));
    }
  }
}
