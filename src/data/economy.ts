/** 6단계 경제·구매 수치(docs/00-spec.md §E-2). 바꾸면 문서도 같이 고친다. 폭파 모드에만 쓴다. */
import type { ThrowableId } from './throwables';
import type { UltWeaponId, WeaponId } from './weapons';

export const ECONOMY = {
  startMoney: 800,
  maxMoney: 9000,
  winReward: 3000,
  /** 진 팀: lossBase + 연패마다 lossStep, 최대 lossMax */
  lossBase: 1900,
  lossStep: 500,
  lossMax: 2900,
  killReward: 200,
  /** 폭탄을 설치하면 공격팀 전원 */
  plantReward: 300,
  /** 연장 라운드마다 모두 이 금액으로 시작 */
  overtimeMoney: 5000,
} as const;

export type BuyableWeapon = Exclude<WeaponId, 'knife' | UltWeaponId>;
export type ArmorId = 'light' | 'heavy';
export type ShopItem = BuyableWeapon | ArmorId | ThrowableId;

export const WEAPON_PRICE: Record<BuyableWeapon, number> = {
  spark: 0,
  scatter: 300,
  hornet: 450,
  hammer: 700,
  falcon: 1000,
  buzz: 1500,
  blitz: 1700,
  breacher: 1800,
  lancer: 2900,
  viper: 3100,
  longshot: 4500,
};

export const ARMOR: Record<ArmorId, { name: string; price: number; value: number }> = {
  light: { name: '가벼운 조끼', price: 400, value: 25 },
  heavy: { name: '무거운 조끼', price: 1000, value: 50 },
};

export const THROW_PRICE: Record<ThrowableId, number> = { grenade: 300, smoke: 200, flash: 200 };
export const THROW_MAX: Record<ThrowableId, number> = { grenade: 1, smoke: 1, flash: 2 };

/** 상점 순서(네트워크 번호로도 쓴다: 바꾸면 PROTOCOL_VERSION을 올린다) */
export const SHOP_ITEMS: readonly ShopItem[] = [
  'spark', 'scatter', 'hornet', 'hammer', 'buzz', 'blitz', 'breacher', 'falcon', 'lancer', 'viper', 'longshot',
  'light', 'heavy', 'grenade', 'smoke', 'flash',
];

export function isArmor(item: ShopItem): item is ArmorId {
  return item === 'light' || item === 'heavy';
}

export function isThrowable(item: ShopItem): item is ThrowableId {
  return item === 'grenade' || item === 'smoke' || item === 'flash';
}

export function priceOf(item: ShopItem): number {
  if (isArmor(item)) return ARMOR[item].price;
  if (isThrowable(item)) return THROW_PRICE[item];
  return WEAPON_PRICE[item];
}

/** 떨어진 무기(§E-2-1) */
export const DROPS = {
  /** 줍는 거리(m, 수평)와 높이 차 */
  range: 1.5,
  rangeY: 1.5,
  /** 버리면 앞으로 이만큼(m). 줍는 거리보다 멀어야 버리자마자 다시 줍지 않는다 */
  ahead: 2,
  /** 버린 사람이 다시 자동으로 줍지 않는 시간(초) */
  relock: 1,
  /** 팀 데스매치에서 사라지기까지(초) */
  tdmLife: 20,
  /** 봇이 주우러 가는 거리(m) */
  botSeek: 10,
} as const;
