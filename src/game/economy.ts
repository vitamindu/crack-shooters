/**
 * 6단계 경제(docs/00-spec.md §E-2): 돈, 구매·되팔기, 봇 구매. 폭파 모드 구매 단계에서만 쓴다.
 * 결정적(봇 구매는 경기 시드 난수).
 */
import { BOT_PISTOLS, BOT_WEAPONS } from '../data/bots';
import {
  ARMOR, ECONOMY, THROW_MAX, WEAPON_PRICE, isArmor, isThrowable, priceOf, type BuyableWeapon, type ShopItem,
} from '../data/economy';
import { WEAPONS } from '../data/weapons';
import type { Fighter } from './bots';
import type { Rng } from './rng';
import { createWeapon, putWeapon, slotWeapon, takeWeapon, type WeaponState } from './weapons';

/** 이번 구매 단계에 산 것(안 썼으면 되팔 수 있다) */
export interface Purchase {
  item: ShopItem;
  price: number;
  /** 산 무기(이 무기가 그대로 칸에 있고 한 발도 안 쐈으면 안 쓴 것) */
  weapon?: WeaponState;
  /** 방어구: 산 뒤의 수치와 그 전 수치 */
  armorAfter?: number;
  armorBefore?: number;
}

export interface Wallet {
  money: number;
  buys: Purchase[];
  /** 궁극기 충전(0~100%). 죽어도 라운드가 바뀌어도 남는다(§P-1) */
  ult: number;
}

export function createWallet(money: number = ECONOMY.startMoney): Wallet {
  return { money, buys: [], ult: 0 };
}

export function earn(w: Wallet, amount: number): void {
  w.money = Math.min(ECONOMY.maxMoney, w.money + amount);
}

/** 진 팀 보상(연패 수 0부터) */
export function lossReward(streak: number): number {
  return Math.min(ECONOMY.lossMax, ECONOMY.lossBase + ECONOMY.lossStep * Math.max(0, streak));
}

function unusedWeapon(f: Fighter, b: Purchase): boolean {
  const w = b.weapon;
  if (!w) return false;
  const def = WEAPONS[w.id];
  return slotWeapon(f.loadout, def.slot) === w && w.mag === def.magSize && w.reserve === def.reserve;
}

/** 되팔 수 있는 산 것(가장 나중 것) */
function sellableBuy(f: Fighter, item: ShopItem): Purchase | null {
  for (let i = f.wallet.buys.length - 1; i >= 0; i--) {
    const b = f.wallet.buys[i]!;
    if (b.item !== item) continue;
    if (isArmor(item)) {
      if (f.p.armor === b.armorAfter) return b;
    } else if (isThrowable(item)) {
      if (f.loadout.throwables[item] > 0) return b;
    } else if (unusedWeapon(f, b)) return b;
  }
  return null;
}

/** 되팔 수 있는 물건 목록(구매 창 표시용) */
export function sellableItems(f: Fighter): ShopItem[] {
  const out: ShopItem[] = [];
  for (const b of f.wallet.buys) if (!out.includes(b.item) && sellableBuy(f, b.item)) out.push(b.item);
  return out;
}

export type BuyCheck = 'ok' | 'money' | 'owned' | 'full';

/** 지금 살 수 있는가(돈·이미 가짐·최대 개수) */
export function canBuy(f: Fighter, item: ShopItem): BuyCheck {
  if (isArmor(item)) {
    if (f.p.armor >= ARMOR[item].value) return 'owned';
  } else if (isThrowable(item)) {
    if (f.loadout.throwables[item] >= THROW_MAX[item]) return 'full';
  } else {
    const def = WEAPONS[item];
    if (slotWeapon(f.loadout, def.slot)?.id === item) return 'owned';
  }
  // 같은 칸의 안 쓴 산 무기는 바꿔 사면 돌려받는다
  let refund = 0;
  if (!isArmor(item) && !isThrowable(item)) {
    const old = slotWeapon(f.loadout, WEAPONS[item].slot);
    const b = old ? f.wallet.buys.find((x) => x.weapon === old && unusedWeapon(f, x)) : undefined;
    if (b) refund = b.price;
  }
  return f.wallet.money + refund >= priceOf(item) ? 'ok' : 'money';
}

/** 사고 나서 남은 무기(바꿔 산 원래 무기)는 바닥에 떨어뜨린다: 호출한 쪽에 돌려준다 */
export function buy(f: Fighter, item: ShopItem): { ok: boolean; replaced: WeaponState | null } {
  if (!f.p.alive || canBuy(f, item) !== 'ok') return { ok: false, replaced: null };
  const price = priceOf(item);
  if (isArmor(item)) {
    const before = f.p.armor;
    f.p.armor = ARMOR[item].value;
    f.wallet.money -= price;
    f.wallet.buys.push({ item, price, armorBefore: before, armorAfter: f.p.armor });
    return { ok: true, replaced: null };
  }
  if (isThrowable(item)) {
    f.loadout.throwables[item] += 1;
    f.wallet.money -= price;
    f.wallet.buys.push({ item, price });
    return { ok: true, replaced: null };
  }
  const slot = WEAPONS[item].slot;
  const old = slotWeapon(f.loadout, slot);
  const oldBuy = old ? f.wallet.buys.find((x) => x.weapon === old && unusedWeapon(f, x)) : undefined;
  if (oldBuy) {
    // 안 쓴 산 무기는 돌려받고 없앤다
    f.wallet.money += oldBuy.price;
    f.wallet.buys.splice(f.wallet.buys.indexOf(oldBuy), 1);
  }
  const w = createWeapon(item);
  const replaced = putWeapon(f.loadout, w);
  f.wallet.money -= price;
  f.wallet.buys.push({ item, price, weapon: w });
  return { ok: true, replaced: oldBuy ? null : replaced };
}

/** 같은 구매 단계에 산 것을 안 썼으면 되판다(전액) */
export function sell(f: Fighter, item: ShopItem): boolean {
  if (!f.p.alive) return false;
  const b = sellableBuy(f, item);
  if (!b) return false;
  if (isArmor(item)) f.p.armor = b.armorBefore ?? 0;
  else if (isThrowable(item)) f.loadout.throwables[item] -= 1;
  else {
    const slot = WEAPONS[item].slot;
    if (slot === 'melee' || slot === 'ult') return false;
    takeWeapon(f.loadout, slot);
    // 보조 칸이 비면 기본 권총을 돌려준다
    if (slot === 'secondary' && !f.loadout.secondary) {
      f.loadout.secondary = createWeapon('spark');
      if (f.loadout.current === 'melee' && !f.loadout.primary) f.loadout.current = 'secondary';
    }
  }
  f.wallet.money += b.price;
  f.wallet.buys.splice(f.wallet.buys.indexOf(b), 1);
  return true;
}

/** 봇 구매 방식(E2-13) */
export type BuyPlan = 'full' | 'force' | 'eco' | 'pistol';

export function teamPlan(avgMoney: number, round: number, firstOfHalf: boolean): BuyPlan {
  if (firstOfHalf && round <= 13 && avgMoney <= ECONOMY.startMoney) return 'pistol';
  if (avgMoney >= WEAPON_PRICE.lancer + ARMOR.heavy.price) return 'full';
  if (avgMoney >= 2000) return 'force';
  return 'eco';
}

function pickAffordable(
  rng: Rng, money: number, pool: readonly BuyableWeapon[], weights: readonly { id: string; weight: number }[] = BOT_WEAPONS,
): BuyableWeapon | null {
  const list = weights.filter((w) => pool.includes(w.id as BuyableWeapon) && WEAPON_PRICE[w.id as BuyableWeapon] <= money);
  const total = list.reduce((a, w) => a + w.weight, 0);
  if (total <= 0) return null;
  let r = rng.next() * total;
  for (const w of list) {
    r -= w.weight;
    if (r < 0) return w.id as BuyableWeapon;
  }
  return list[0]!.id as BuyableWeapon;
}

// 봇은 스코프를 쓰지 않으므로 저격총은 사지 않는다
const FULL_GUNS: readonly BuyableWeapon[] = ['lancer', 'viper'];
const FORCE_GUNS: readonly BuyableWeapon[] = ['buzz', 'breacher', 'blitz'];
const PISTOLS: readonly BuyableWeapon[] = ['hornet', 'scatter', 'hammer'];

/** 봇 한 명이 계획대로 산다. 바꿔 산 무기는 돌려준다(바닥에 떨어뜨리도록) */
export function botBuy(f: Fighter, plan: BuyPlan, rng: Rng): WeaponState[] {
  const dropped: WeaponState[] = [];
  const get = (item: ShopItem): void => {
    const r = buy(f, item);
    if (r.replaced) dropped.push(r.replaced);
  };
  const cur = f.loadout.primary ? WEAPON_PRICE[f.loadout.primary.id as BuyableWeapon] ?? 0 : 0;
  /** 기본 권총(스파크)을 들고 있으면 돈 안에서 권총을 바꿔 산다 */
  const pistol = (money: number): void => {
    if (f.loadout.secondary && f.loadout.secondary.id !== 'spark') return;
    const g = pickAffordable(rng, money, PISTOLS, BOT_PISTOLS);
    if (g) get(g);
  };
  if (plan === 'pistol') {
    // 셋 중 하나: 조끼만 / 조끼 + 싼 권총 / 권총만
    const r = rng.next();
    if (r < 1 / 3) get('light');
    else if (r < 2 / 3) {
      get('light');
      pistol(f.wallet.money);
    } else pistol(f.wallet.money);
    return dropped;
  }
  if (plan === 'eco') {
    // 절반은 아끼고, 절반은 권총을 산다
    if (rng.next() < 0.5) pistol(Math.min(f.wallet.money, ARMOR.heavy.price));
    return dropped;
  }
  if (plan === 'full') {
    if (cur < WEAPON_PRICE.lancer) {
      const g = pickAffordable(rng, f.wallet.money - ARMOR.light.price, FULL_GUNS) ?? pickAffordable(rng, f.wallet.money, FORCE_GUNS);
      if (g) get(g);
    }
    if (f.wallet.money >= ARMOR.heavy.price) get('heavy');
    else get('light');
    for (const t of ['flash', 'smoke', 'grenade'] as const) if (f.wallet.money >= 600) get(t);
    return dropped;
  }
  // force: SMG·샷건 + 가벼운 조끼
  if (cur === 0) {
    const g = pickAffordable(rng, f.wallet.money - ARMOR.light.price, FORCE_GUNS);
    if (g) get(g);
  }
  get('light');
  return dropped;
}
