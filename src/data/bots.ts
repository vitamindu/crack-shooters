/** 4단계 봇 수치(docs/00-spec.md §K-1). 바꾸면 문서도 같이 고친다. 각도는 도(°). */
import type { WeaponId } from './weapons';

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export interface BotSkill {
  name: string;
  /** 적을 처음 본 뒤 쏘기 시작할 때까지(초, ±20% 무작위) */
  reaction: number;
  /** 처음 조준 오차(도). 따라가는 동안 errorTau(초)로 줄어든다 */
  aimError: number;
  errorTau: number;
  /** 최대 회전 속도(도/초) */
  turnSpeed: number;
  /** 머리를 노릴 확률 */
  headChance: number;
  /** 연사 묶음(발)과 묶음 사이 쉬는 시간(초) */
  burst: number;
  burstPause: number;
  /** 반동을 되돌리는 정도(0~1) */
  recoilComp: number;
  /** 거리가 멀 때 앉아서 쏠 확률 */
  crouchChance: number;
  /** 가까울 때 좌우로 움직이며 쏘는가 */
  strafe: boolean;
}

export const BOT_SKILL: Record<BotDifficulty, BotSkill> = {
  easy: {
    name: '쉬움', reaction: 0.7, aimError: 7, errorTau: 0.9, turnSpeed: 200, headChance: 0.1,
    burst: 3, burstPause: 0.5, recoilComp: 0.3, crouchChance: 0, strafe: false,
  },
  normal: {
    name: '보통', reaction: 0.4, aimError: 4, errorTau: 0.55, turnSpeed: 320, headChance: 0.25,
    burst: 4, burstPause: 0.35, recoilComp: 0.6, crouchChance: 0.25, strafe: true,
  },
  hard: {
    name: '어려움', reaction: 0.22, aimError: 2, errorTau: 0.3, turnSpeed: 480, headChance: 0.45,
    burst: 6, burstPause: 0.25, recoilComp: 0.85, crouchChance: 0.5, strafe: true,
  },
};

export const DIFFICULTY_ORDER: readonly BotDifficulty[] = ['easy', 'normal', 'hard'];

export const BOT = {
  /** 시야각(전체, 도)과 거리(m) */
  fovDeg: 130,
  sightRange: 70,
  /** 총소리·달리는 발소리를 듣는 거리(m) */
  hearShot: 40,
  hearStep: 12,
  /** 놓친 적을 기억하는 시간(초) */
  memory: 5,
  /** 주변을 훑는 간격(초) */
  scanInterval: 0.1,
  /** 웨이포인트 도착 반경(m) */
  arrive: 0.6,
  /** 이 시간 동안 거의 못 움직이면 점프, 두 배면 길을 다시 찾는다(초) */
  stuckTime: 0.8,
  /** 가까운 교전(좌우 이동하며 쏨) 거리(m) */
  closeRange: 12,
  /** 조준이 이 각도(도) 안이면 쏜다 */
  fireCone: 2.5,
  /** 걸으며 쏠 때 조이스틱 크기(걷기 속도) */
  walkStick: 0.2,
  /** 섬광에 이만큼(초) 이상 남으면 아무것도 못 본다 */
  blindAt: 0.3,
} as const;

/** 라운드마다 봇이 고르는 주무기와 비율(구매는 6단계) */
export const BOT_WEAPONS: readonly { id: WeaponId; weight: number }[] = [
  { id: 'lancer', weight: 4 },
  { id: 'viper', weight: 3 },
  { id: 'buzz', weight: 2 },
  { id: 'breacher', weight: 1 },
  { id: 'blitz', weight: 2 },
];

/** 봇이 피스톨 라운드·절약 라운드에 사는 보조 권총과 비율(§E-2 E2-13) */
export const BOT_PISTOLS: readonly { id: WeaponId; weight: number }[] = [
  { id: 'hornet', weight: 2 },
  { id: 'scatter', weight: 1 },
  { id: 'hammer', weight: 1 },
];

/** 봇 이름(팀마다 앞에서부터 쓴다) */
export const BOT_NAMES: Readonly<Record<'us' | 'them', readonly string[]>> = {
  us: ['매', '여우', '곰', '수달'],
  them: ['늑대', '코브라', '상어', '황소', '살쾡이'],
};
