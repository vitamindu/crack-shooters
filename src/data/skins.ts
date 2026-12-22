/**
 * 무기 스킨 데이터와 장착 저장소.
 * 스킨은 무기 3D 외형·킬 배너 문양·총성 프리셋·총구 화염·예광탄 색을 묶어 관리한다.
 */
import type { WeaponId } from './weapons';

export type SkinId = 'default' | 'neon_punk' | 'void_karambit' | 'milicon' | 'prime';
/** 총성 */
export type SkinSoundPreset = 'default' | 'funky_cyber' | 'milicon' | 'prime';
/** 처치음·에이스음 */
export type SkinKillSound = 'default' | 'neon' | 'milicon' | 'prime';
export type SkinMuzzleStyle = 'default' | 'neon_punk' | 'milicon' | 'prime';
export type SkinAdsReticle = 'default' | 'neon_punk' | 'milicon' | 'prime';

export interface WeaponSkinDef {
  readonly id: SkinId;
  readonly name: string;
  readonly tagline: string;
  /** 적용 가능한 무기 목록 ('all'이면 전체 무기 공통) */
  readonly weapons: 'all' | readonly WeaponId[];
  readonly killBanner: 'default' | 'neon_punk' | 'milicon' | 'prime';
  readonly adsReticle: SkinAdsReticle;
  readonly soundPreset: SkinSoundPreset;
  /** 처치음·에이스음(없으면 기본) */
  readonly killSound?: SkinKillSound;
  readonly muzzleStyle: SkinMuzzleStyle;
  /** 예광탄 색상 오버라이드 (null이면 기본 팀 색 사용) */
  readonly tracerColor: number | null;
  /** 로비 무기고 카드용 대표 3색 [시작, 끝, 포인트] */
  readonly swatch: readonly [string, string, string];
  readonly features: readonly string[];
}

export const WEAPON_SKINS: Record<SkinId, WeaponSkinDef> = {
  default: {
    id: 'default',
    name: '기본 지급',
    tagline: '표준 전술 도색 및 기본 사운드',
    weapons: 'all',
    killBanner: 'default',
    adsReticle: 'default',
    soundPreset: 'default',
    muzzleStyle: 'default',
    tracerColor: null,
    swatch: ['#353c45', '#5c6673', '#94a3b8'],
    features: ['기본 외형', '기본 킬 배너', '표준 총성'],
  },
  neon_punk: {
    id: 'neon_punk',
    name: '네온 펑크',
    tagline: '마젠타·시안 홀로 프레임 · 골드 트림 · 사이버 펑크 펄스',
    weapons: ['viper'],
    killBanner: 'neon_punk',
    adsReticle: 'neon_punk',
    soundPreset: 'funky_cyber',
    killSound: 'neon',
    muzzleStyle: 'neon_punk',
    tracerColor: 0xff42dc,
    swatch: ['#d926c4', '#06d6e6', '#e8b954'],
    features: ['전용 3D 모델', '네온 킬 배너', '네온 ADS 조준', '펑키 사이버 총성', '네온 처치음·에이스음', '네온 화염·예광'],
  },
  void_karambit: {
    id: 'void_karambit',
    name: '어둠 카람빗',
    tagline: '어둠의 힘에 휩싸인 원형 카람빗 · 보라 빛 칼날 · 꺼낼 때 손가락으로 한 바퀴',
    weapons: ['knife'],
    killBanner: 'default',
    adsReticle: 'default',
    soundPreset: 'default',
    muzzleStyle: 'default',
    tracerColor: null,
    swatch: ['#1a0d2b', '#5b1f9c', '#c58bff'],
    features: ['전용 3D 카람빗', '어둠 연기·보라 빛', '꺼낼 때 시계 방향 한 바퀴'],
  },
  milicon: {
    id: 'milicon',
    name: '밀리콘',
    tagline: '다크 어반 카모 · 일체형 소음기 · NVG 전술 리콘',
    weapons: ['lancer'],
    killBanner: 'milicon',
    adsReticle: 'milicon',
    soundPreset: 'milicon',
    killSound: 'milicon',
    muzzleStyle: 'milicon',
    tracerColor: 0xff3b4d,
    swatch: ['#23272e', '#646e7a', '#d92638'],
    features: ['전용 3D 카모·소음기', 'NVG 킬 배너', 'NVG ADS 조준', '전용 금속 총성', '베이스 처치음·에이스음', '크림슨 스파크 화염·예광'],
  },
  prime: {
    id: 'prime',
    name: '프라임',
    tagline: '모던 럭셔리 · 매트 블랙·골드·바이올렛 · 펄 화이트 프레임',
    weapons: ['viper'],
    killBanner: 'prime',
    adsReticle: 'prime',
    soundPreset: 'prime',
    killSound: 'prime',
    muzzleStyle: 'prime',
    tracerColor: 0x9b82ff,
    swatch: ['#1f2228', '#e2b74a', '#7c5cff'],
    features: ['전용 3D 모던 프레임', '울프 킬 배너(1~5 막대)', '프라임 ADS 조준', '쫀득한 전용 총성', '골드 벨 처치음·에이스음', '골드·바이올렛 화염·예광'],
  },
};

export const SKIN_ORDER: readonly SkinId[] = ['default', 'neon_punk', 'prime', 'void_karambit', 'milicon'];

export type EquippedSkins = Partial<Record<WeaponId, SkinId>>;

/** 신규 시그니처 스킨을 바로 체험할 수 있도록 바이퍼·칼·랜서는 시그니처 스킨을 기본 장착한다 */
export const DEFAULT_EQUIPPED_SKINS: EquippedSkins = {
  viper: 'neon_punk',
  knife: 'void_karambit',
  lancer: 'milicon',
};

const STORE_KEY = 'cs.skins.v1';

export function canEquipSkin(skinId: SkinId, weapon: WeaponId): boolean {
  const def = WEAPON_SKINS[skinId];
  if (!def) return false;
  return def.weapons === 'all' || def.weapons.includes(weapon);
}

export function skinsForWeapon(weapon: WeaponId): WeaponSkinDef[] {
  return SKIN_ORDER.map((id) => WEAPON_SKINS[id]).filter((s) => canEquipSkin(s.id, weapon));
}

export function equippedSkinFor(equipped: EquippedSkins, weapon: WeaponId): WeaponSkinDef {
  const id = equipped[weapon];
  if (id && canEquipSkin(id, weapon)) return WEAPON_SKINS[id];
  return WEAPON_SKINS.default;
}

export function loadEquippedSkins(storage: Pick<Storage, 'getItem'> | null = safeStorage()): EquippedSkins {
  const base: EquippedSkins = { ...DEFAULT_EQUIPPED_SKINS };
  if (!storage) return base;
  try {
    const raw = storage.getItem(STORE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return base;
    const out: EquippedSkins = { ...base };
    for (const [weapon, skin] of Object.entries(parsed)) {
      if (typeof skin === 'string' && skin in WEAPON_SKINS && canEquipSkin(skin as SkinId, weapon as WeaponId)) {
        out[weapon as WeaponId] = skin as SkinId;
      }
    }
    return out;
  } catch {
    return base;
  }
}

export function saveEquippedSkins(equipped: EquippedSkins, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(STORE_KEY, JSON.stringify(equipped));
  } catch {
    // 저장이 막힌 환경은 이번 세션에서만 유지한다
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}
