/** 무기 수치. 바꾸면 docs/00-spec.md §E-1 표도 같이 고친다. 각도는 도(°) 단위. */

export type WeaponId =
  | 'spark' | 'hammer' | 'lancer' | 'viper' | 'buzz' | 'longshot' | 'breacher' | 'knife'
  | 'scatter' | 'hornet' | 'falcon' | 'blitz' | UltWeaponId;
/** 궁극기로만 드는 무기(§P-1): 칼바람, 명품, 물감포 */
export type UltWeaponId = 'blades' | 'opus' | 'rocket';
export type WeaponSlot = 'primary' | 'secondary' | 'melee' | 'ult';
export type WeaponClass = 'pistol' | 'rifle' | 'smg' | 'sniper' | 'shotgun' | 'knife';
export type FireMode = 'semi' | 'auto' | 'bolt' | 'pump' | 'melee'
  /** 칼바람: 톡 치면 하나, 꾹 누르면 전부 / 물감포: 날아가는 포탄 */
  | 'blades' | 'launch';

export interface RecoilPattern {
  /** 한 발마다 위로 올라가는 각도 */
  pitchPerShot: number;
  /** 이 발 수까지는 위로만 올라간다 */
  climbShots: number;
  /** 그 뒤 좌우로 흔들리는 폭과 주기(발) */
  yawSway: number;
  swayPeriod: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  slot: WeaponSlot;
  cls: WeaponClass;
  mode: FireMode;
  /** 몸 기준 피해(샷건은 산탄 1발당) */
  damage: number;
  /** 머리 피해를 따로 정할 때(거리 감쇠 전). 없으면 몸 피해 × 머리 배율(4) */
  headDamage?: number;
  /**
   * 거리 구간별 피해(계단식, v0.10.6). 있으면 damage·headDamage·rangeMul 대신 쓴다.
   * upTo(m) 이하면 그 구간, 마지막 구간은 그 너머 전부. 다리 = 몸 × 다리 배율
   */
  damageSteps?: readonly { upTo: number; body: number; head: number }[];
  /** 산탄 수(샷건 외 1) */
  pellets: number;
  rpm: number;
  magSize: number;
  reserve: number;
  /** 재장전 시간(초). 샷건은 한 발당 */
  reloadTime: number;
  reloadPerShell: boolean;
  /** 10m당 피해 배율 */
  rangeMul: number;
  /** 최대 사거리(m) */
  range: number;
  /** 기본 퍼짐(원뿔 반각) */
  spread: number;
  /** 연사 중 한 발마다 늘어나는 퍼짐과 상한 */
  spreadPerShot: number;
  spreadMax: number;
  recoil: RecoilPattern;
  /** 쏜 뒤 반동이 내려오기 시작할 때까지(초). 없으면 연사 간격 + 0.02 */
  recoverDelay?: number;
  /** 꺼내는 데 걸리는 시간(초) */
  equipTime: number;
  /** 줌 단계별 배율(없으면 빈 배열). 'full'은 화면 전체, 'sniper'는 가운데 원(스코프) 안만 확대 */
  scopeZoom: readonly number[];
  /** 줌 중 기본 퍼짐(도) */
  scopedSpread: number;
  /** 스코프 원 지름(화면 높이 비율, 화면 전용). 줌이 없으면 0 */
  scopeSize: number;
  /**
   * 줌 방식. 'sniper': 원 안만 확대 + 십자선, 두꺼운 테두리로 바깥은 거의 안 보인다.
   * 'full': 화면 전체 확대 + 스코프 테두리와 빨간 점, 바깥은 살짝 어둡게.
   */
  scopeStyle: 'sniper' | 'full';
  /** 움직여도 퍼지지 않는다 */
  steady?: boolean;
}

const NO_RECOIL: RecoilPattern = { pitchPerShot: 0, climbShots: 0, yawSway: 0, swayPeriod: 1 };

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  spark: {
    id: 'spark', name: '스파크', slot: 'secondary', cls: 'pistol', mode: 'semi',
    damage: 26, pellets: 1, rpm: 400, magSize: 12, reserve: 36, reloadTime: 1.4, reloadPerShell: false,
    rangeMul: 0.92, range: 120, spread: 0.6, spreadPerShot: 0.25, spreadMax: 2.0,
    recoil: { pitchPerShot: 1.2, climbShots: 4, yawSway: 0.6, swayPeriod: 6 },
    equipTime: 0.5, scopeZoom: [], scopedSpread: 0, scopeSize: 0, scopeStyle: 'full',
  },
  hammer: {
    id: 'hammer', name: '해머', slot: 'secondary', cls: 'pistol', mode: 'semi',
    damage: 50, pellets: 1, rpm: 150, magSize: 7, reserve: 21, reloadTime: 1.55, reloadPerShell: false,
    rangeMul: 0.92, range: 120, spread: 0.5, spreadPerShot: 0.6, spreadMax: 2.5,
    recoil: { pitchPerShot: 3.0, climbShots: 3, yawSway: 1.0, swayPeriod: 4 },
    equipTime: 0.6, scopeZoom: [], scopedSpread: 0, scopeSize: 0, scopeStyle: 'full',
  },
  lancer: {
    id: 'lancer', name: '랜서', slot: 'primary', cls: 'rifle', mode: 'auto',
    // v0.10.6(사용자 요청): 거리 계단식. 머리 156(15m까지) → 140(30m까지) → 126, 몸은 그 1/4
    damage: 39, pellets: 1, rpm: 600, magSize: 30, reserve: 90, reloadTime: 1.75, reloadPerShell: false,
    damageSteps: [{ upTo: 15, body: 39, head: 156 }, { upTo: 30, body: 35, head: 140 }, { upTo: Infinity, body: 32, head: 126 }],
    rangeMul: 0.98, range: 200, spread: 0.25, spreadPerShot: 0.04, spreadMax: 1.5,
    // v0.10.7: 반동 20% 줄임(사용자 요청, 0.55 → 0.44, 1.2 → 0.96)
    // v1.0.0 연사 버프(자동 총 5종): 위 반동 -30%, 좌우 -40%, 발당 퍼짐 -50%
    recoil: { pitchPerShot: 0.31, climbShots: 8, yawSway: 0.58, swayPeriod: 10 },
    equipTime: 0.6, scopeZoom: [1.25], scopedSpread: 0.18, scopeSize: 0.24, scopeStyle: 'full',
  },
  viper: {
    id: 'viper', name: '바이퍼', slot: 'primary', cls: 'rifle', mode: 'auto',
    // v0.10.5: 머리 152 → 160, v0.10.6: 거리 감쇠 없음(rangeMul 1, 사용자 요청)
    damage: 38, headDamage: 160, pellets: 1, rpm: 550, magSize: 25, reserve: 75, reloadTime: 1.7, reloadPerShell: false,
    // v0.10.2 버프: 반동·퍼짐 20% 줄임(0.7→0.56°/발, 흔들림 1.6→1.3, 퍼짐 +0.1→0.08/발·최대 1.8→1.45)
    rangeMul: 1, range: 200, spread: 0.2, spreadPerShot: 0.04, spreadMax: 1.45,
    recoil: { pitchPerShot: 0.39, climbShots: 7, yawSway: 0.78, swayPeriod: 8 },
    equipTime: 0.6, scopeZoom: [1.25], scopedSpread: 0.14, scopeSize: 0.24, scopeStyle: 'full',
  },
  buzz: {
    id: 'buzz', name: '버즈', slot: 'primary', cls: 'smg', mode: 'auto',
    damage: 24, pellets: 1, rpm: 850, magSize: 25, reserve: 100, reloadTime: 1.45, reloadPerShell: false,
    rangeMul: 0.88, range: 150, spread: 0.5, spreadPerShot: 0.03, spreadMax: 1.6,
    recoil: { pitchPerShot: 0.25, climbShots: 10, yawSway: 0.6, swayPeriod: 12 },
    equipTime: 0.5, scopeZoom: [], scopedSpread: 0, scopeSize: 0, scopeStyle: 'full',
  },
  longshot: {
    id: 'longshot', name: '롱샷', slot: 'primary', cls: 'sniper', mode: 'bolt',
    // v0.10.5: 몸 115 → 150(사용자 요청)
    damage: 150, pellets: 1, rpm: 48, magSize: 5, reserve: 20, reloadTime: 2.3, reloadPerShell: false,
    // v0.10.7: 저격총은 거리 감쇠 없음(사용자 요청)
    rangeMul: 1, range: 300, spread: 6.0, spreadPerShot: 0, spreadMax: 6.0,
    recoil: { pitchPerShot: 5.0, climbShots: 1, yawSway: 0, swayPeriod: 1 },
    // v1.0.3(너프): 발사 간격과 조준이 제자리로 오는 시간 모두 1.25초
    recoverDelay: 0.95,
    equipTime: 0.8, scopeZoom: [2.5, 6], scopedSpread: 0.03, scopeSize: 0.97, scopeStyle: 'sniper',
  },
  breacher: {
    id: 'breacher', name: '브리처', slot: 'primary', cls: 'shotgun', mode: 'pump',
    damage: 20, pellets: 9, rpm: 70, magSize: 8, reserve: 32, reloadTime: 0.35, reloadPerShell: true,
    rangeMul: 0.6, range: 60, spread: 3.5, spreadPerShot: 0, spreadMax: 3.5,
    recoil: { pitchPerShot: 4.0, climbShots: 1, yawSway: 0, swayPeriod: 1 },
    equipTime: 0.6, scopeZoom: [], scopedSpread: 0, scopeSize: 0, scopeStyle: 'full',
  },
  /** 권총 샷건: 두 발짜리 짧은 산탄 권총. 가까이서만 강하다 */
  scatter: {
    id: 'scatter', name: '스캐터', slot: 'secondary', cls: 'shotgun', mode: 'semi',
    damage: 11, pellets: 12, rpm: 200, magSize: 2, reserve: 8, reloadTime: 1.25, reloadPerShell: false,
    rangeMul: 0.45, range: 40, spread: 5.0, spreadPerShot: 0, spreadMax: 5.0,
    recoil: { pitchPerShot: 4.5, climbShots: 1, yawSway: 0, swayPeriod: 1 },
    equipTime: 0.55, scopeZoom: [], scopedSpread: 0, scopeSize: 0, scopeStyle: 'full',
  },
  /** 연사 권총: 가까이서 빠르게 쏟아붓는다. 연사하면 많이 퍼진다 */
  hornet: {
    id: 'hornet', name: '호넷', slot: 'secondary', cls: 'pistol', mode: 'auto',
    damage: 21, pellets: 1, rpm: 600, magSize: 13, reserve: 26, reloadTime: 1.35, reloadPerShell: false,
    rangeMul: 0.85, range: 100, spread: 0.8, spreadPerShot: 0.175, spreadMax: 3.5,
    recoil: { pitchPerShot: 0.63, climbShots: 5, yawSway: 0.84, swayPeriod: 6 },
    equipTime: 0.5, scopeZoom: [], scopedSpread: 0, scopeSize: 0, scopeStyle: 'full',
  },
  /** 소형 저격총: 머리 한 방·몸 두 방, 줌 1단 */
  falcon: {
    id: 'falcon', name: '팔콘', slot: 'primary', cls: 'sniper', mode: 'bolt',
    damage: 85, pellets: 1, rpm: 60, magSize: 5, reserve: 15, reloadTime: 1.8, reloadPerShell: false,
    // v0.10.7: 저격총은 거리 감쇠 없음(사용자 요청)
    rangeMul: 1, range: 250, spread: 4.0, spreadPerShot: 0, spreadMax: 4.0,
    recoil: { pitchPerShot: 3.5, climbShots: 1, yawSway: 0, swayPeriod: 1 },
    equipTime: 0.7, scopeZoom: [2.5], scopedSpread: 0.05, scopeSize: 0.97, scopeStyle: 'sniper',
  },
  /** 기관단총: 버즈보다 느리지만 정확하고 멀리까지, 소총식 1.15배 줌 */
  blitz: {
    id: 'blitz', name: '블리츠', slot: 'primary', cls: 'smg', mode: 'auto',
    damage: 27, pellets: 1, rpm: 720, magSize: 30, reserve: 90, reloadTime: 1.55, reloadPerShell: false,
    rangeMul: 0.92, range: 170, spread: 0.35, spreadPerShot: 0.025, spreadMax: 1.4,
    recoil: { pitchPerShot: 0.28, climbShots: 9, yawSway: 0.6, swayPeriod: 11 },
    equipTime: 0.5, scopeZoom: [1.15], scopedSpread: 0.22, scopeSize: 0.24, scopeStyle: 'full',
  },
  knife: {
    id: 'knife', name: '칼', slot: 'melee', cls: 'knife', mode: 'melee',
    damage: 50, pellets: 1, rpm: 120, magSize: 0, reserve: 0, reloadTime: 0, reloadPerShell: false,
    rangeMul: 1, range: 2.4, spread: 0, spreadPerShot: 0, spreadMax: 0,
    recoil: NO_RECOIL,
    equipTime: 0.3, scopeZoom: [], scopedSpread: 0, scopeSize: 0, scopeStyle: 'full',
  },
  /** GANGDU 궁극기: 던지는 칼날 5개. 처치하면 다시 5개 */
  blades: {
    id: 'blades', name: '칼바람', slot: 'ult', cls: 'pistol', mode: 'blades',
    damage: 50, headDamage: 150, pellets: 1, rpm: 180, magSize: 5, reserve: 0, reloadTime: 0, reloadPerShell: false,
    rangeMul: 1, range: 200, spread: 0, spreadPerShot: 0, spreadMax: 0,
    recoil: NO_RECOIL, steady: true,
    equipTime: 0.5, scopeZoom: [], scopedSpread: 0, scopeSize: 0, scopeStyle: 'full',
  },
  /** LEE 궁극기: 5발 저격총. 피해는 롱샷과 같다 */
  opus: {
    id: 'opus', name: '명품', slot: 'ult', cls: 'sniper', mode: 'bolt',
    damage: 150, pellets: 1, rpm: 60, magSize: 5, reserve: 0, reloadTime: 0, reloadPerShell: false,
    rangeMul: 1, range: 300, spread: 6.0, spreadPerShot: 0, spreadMax: 6.0,
    recoil: { pitchPerShot: 4.0, climbShots: 1, yawSway: 0, swayPeriod: 1 },
    recoverDelay: 0.75,
    equipTime: 0.7, scopeZoom: [2.5, 6], scopedSpread: 0.03, scopeSize: 0.97, scopeStyle: 'sniper',
  },
  /** DR. WOO 궁극기: 포탄 한 발(피해는 data/ults.ts) */
  rocket: {
    id: 'rocket', name: '물감포', slot: 'ult', cls: 'pistol', mode: 'launch',
    damage: 150, pellets: 1, rpm: 60, magSize: 1, reserve: 0, reloadTime: 0, reloadPerShell: false,
    rangeMul: 1, range: 200, spread: 0, spreadPerShot: 0, spreadMax: 0,
    recoil: { pitchPerShot: 5.0, climbShots: 1, yawSway: 0, swayPeriod: 1 }, steady: true,
    equipTime: 0.7, scopeZoom: [], scopedSpread: 0, scopeSize: 0, scopeStyle: 'full',
  },
};

/**
 * 무기 순서(구매 창·연습 무기 선택·컬렉션): 종류별로 묶고 그 안에서는 값싼 것부터(§E-2 E2-10).
 * 권총(보조 무기 전부, 권총 샷건 포함) → 기관단총 → 산탄총 → 소총 → 저격총
 */
export const WEAPON_GROUPS: readonly { id: string; name: string; items: readonly WeaponId[] }[] = [
  { id: 'pistol', name: '권총', items: ['spark', 'scatter', 'hornet', 'hammer'] },
  { id: 'smg', name: '기관단총', items: ['buzz', 'blitz'] },
  { id: 'shotgun', name: '산탄총', items: ['breacher'] },
  { id: 'rifle', name: '소총', items: ['lancer', 'viper'] },
  { id: 'sniper', name: '저격총', items: ['falcon', 'longshot'] },
];

export const WEAPON_ORDER: readonly WeaponId[] = WEAPON_GROUPS.flatMap((g) => g.items);

/** 부위 배율(칼은 적용하지 않는다) */
export const ZONE_MULTIPLIER = { head: 4, body: 1, leg: 0.75 } as const;
export type HitZone = keyof typeof ZONE_MULTIPLIER;

/** 이동 상태별 퍼짐: (기본 + 연사 누적) × mul + add × 종류 배율(MOVE_SPREAD). v1.6.0: 움직이며 쏘면 크게 퍼진다 */
export const GAIT_SPREAD = {
  idle: { mul: 1, add: 0 },
  crouch: { mul: 0.8, add: 0 },
  crouchWalk: { mul: 1.2, add: 0.8 },
  walk: { mul: 1.4, add: 1.6 },
  run: { mul: 2, add: 5 },
  air: { mul: 2.5, add: 8 },
} as const;
/** 총 종류별로 움직임이 퍼짐에 주는 정도: 소총·저격총은 멈춰야 맞고, 산탄총·기관단총은 덜하다 */
export const MOVE_SPREAD: Readonly<Record<WeaponClass, number>> = { rifle: 1, sniper: 1, pistol: 0.7, smg: 0.6, shotgun: 0.5, knife: 0 };
/** 실제 속도(m/s) 기준: stop보다 느리면 멈춘 것(브레이킹), run보다 빠르면 달리기 */
export const SPREAD_SPEED = { stop: 1.5, run: 3.5 } as const;
export type SpreadGait = keyof typeof GAIT_SPREAD;

export const SHOOTING = {
  /** 반동 회복 시간 상수(초). 약 3배(0.3초)면 거의 회복 */
  recoilRecoverTau: 0.1,
  /** 예광은 이 발 수마다(첫 발 포함) */
  tracerEvery: 3,
  /** 얇은 벽이나 사람을 관통할 때마다 곱하는 피해 배율(E1-14): 관통력 높은 총 / 나머지 */
  penHigh: 0.8,
  penLow: 0.5,
  /** 관통 가능한 벽 수 */
  maxPenetrations: 1,
} as const;

/** 관통력이 높은 총: 소총과 지정사수·저격소총 */
export function penetrationOf(def: Pick<WeaponDef, 'cls'>): number {
  return def.cls === 'rifle' || def.cls === 'sniper' ? SHOOTING.penHigh : SHOOTING.penLow;
}

/** 칼 판정: 조준선 한 줄 + 둘레 원뿔(coneDeg) 위 rays줄. 가운데가 맞으면 가운데, 아니면 가장 가까운 줄 */
export const MELEE = {
  coneDeg: 14,
  rays: 8,
} as const;

/** 반동 패턴: n번째 발(0부터)의 누적 반동 [위, 좌우](도) */
export function recoilOffset(r: RecoilPattern, n: number): [number, number] {
  if (n <= 0) return [0, 0];
  const climb = Math.min(n, r.climbShots);
  const after = Math.max(0, n - r.climbShots);
  const pitch = r.pitchPerShot * (climb + after * 0.2);
  const yaw = after > 0 ? r.yawSway * Math.sin((after / r.swayPeriod) * Math.PI * 2) : 0;
  return [pitch, yaw];
}

/** 거리에 따른 피해 */
export function damageAt(def: WeaponDef, distance: number, zone: HitZone): number {
  if (def.damageSteps && def.cls !== 'knife') {
    const st = def.damageSteps.find((x) => distance <= x.upTo) ?? def.damageSteps[def.damageSteps.length - 1]!;
    return Math.round(zone === 'head' ? st.head : st.body * ZONE_MULTIPLIER[zone]);
  }
  const base = def.cls === 'knife' ? def.damage : zone === 'head' && def.headDamage !== undefined ? def.headDamage : def.damage * ZONE_MULTIPLIER[zone];
  return Math.round(base * Math.pow(def.rangeMul, distance / 10));
}

/**
 * 든 무기에 따른 이동 속도 배율(§F-1 F1-15, v0.10.3 사용자 요청). 칼만 원래 속도(달리기 5.5m/s),
 * 큰 총일수록 조금씩 느리다. 걷기·앉아 걷기도 같은 비율
 */
export const MOVE_SPEED: Readonly<Record<WeaponId, number>> = {
  knife: 1,
  spark: 0.95, scatter: 0.95, hornet: 0.95, hammer: 0.95,
  buzz: 0.93, blitz: 0.93,
  breacher: 0.9,
  lancer: 0.88, viper: 0.88, falcon: 0.88,
  longshot: 0.83,
  blades: 1, rocket: 1, opus: 0.88,
};
