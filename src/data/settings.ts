/** 설정 화면 수치(§F-2). 바꾸면 docs/00-spec.md §F-2도 같이 고친다. */
import { LOOK, type ButtonId } from './controls';

export type GraphicsQuality = 'auto' | 'high' | 'low';

/** 조작 방식(§F-3): 자동이면 기기를 보고 정한다 */
export type InputMode = 'auto' | 'touch' | 'pc';

/** 조준선 색(F2-7) */
export const CROSSHAIR_COLORS = [
  { id: 'white', name: '흰색', hex: '#ffffff' },
  { id: 'green', name: '초록', hex: '#4dff7a' },
  { id: 'yellow', name: '노랑', hex: '#ffe14d' },
  { id: 'cyan', name: '하늘', hex: '#5fe3ff' },
  { id: 'red', name: '빨강', hex: '#ff4d5e' },
  { id: 'pink', name: '분홍', hex: '#ff7ad9' },
] as const;
export type CrosshairColor = (typeof CROSSHAIR_COLORS)[number]['id'];

/** 적 테두리 빛 색(F2-12): 캐릭터는 양 팀 겉모습이 같고 적만 이 색 테두리로 구분한다 */
export const ENEMY_OUTLINE_COLORS = [
  { id: 'red', name: '빨강', hex: '#ff2d2d' },
  { id: 'yellow', name: '노랑', hex: '#ffd400' },
  { id: 'purple', name: '보라', hex: '#b04dff' },
] as const;
export type EnemyOutline = (typeof ENEMY_OUTLINE_COLORS)[number]['id'];

export interface CrosshairSettings {
  color: CrosshairColor;
  /** 선 길이·두께·가운데 간격(설계 px) */
  length: number;
  thickness: number;
  gap: number;
  dot: boolean;
  outline: boolean;
  /** 0.2~1 */
  opacity: number;
  /** 움직이고 쏠 때 벌어짐 */
  dynamic: boolean;
}

/** 버튼 배치(F2-11): 설계 좌표 중심과 크기 배율 */
export interface ButtonPlace {
  x: number;
  y: number;
  scale: number;
}

export interface Settings {
  input: InputMode;
  /** 마우스 1칸당 회전(도) */
  mouseSens: number;
  sensX: number;
  sensY: number;
  /** 줌 중 감도 배율(줌 배율로 낮춘 값에 곱한다) */
  scopeSens: number;
  gyro: boolean;
  gyroSens: number;
  aimAssist: boolean;
  crosshair: CrosshairSettings;
  graphics: GraphicsQuality;
  enemyOutline: EnemyOutline;
  showFps: boolean;
  /** 0~100 */
  volume: number;
  buttons: Partial<Record<ButtonId, ButtonPlace>>;
}

/** 슬라이더 범위·한 칸 */
export const RANGE = {
  sens: { min: 0.05, max: 0.6, step: 0.01 },
  mouseSens: { min: 0.01, max: 0.3, step: 0.005 },
  scopeSens: { min: 0.3, max: 1.5, step: 0.05 },
  gyroSens: { min: 0.2, max: 3, step: 0.1 },
  /** 0이면 선을 안 그린다(가운데 점만, v0.10.5 사용자 요청) */
  length: { min: 0, max: 20, step: 1 },
  thickness: { min: 1, max: 6, step: 1 },
  gap: { min: 0, max: 20, step: 1 },
  opacity: { min: 0.2, max: 1, step: 0.05 },
  volume: { min: 0, max: 100, step: 1 },
  buttonScale: { min: 0.6, max: 1.6, step: 0.05 },
} as const;

export const DEFAULT_CROSSHAIR: CrosshairSettings = {
  color: 'white', length: 10, thickness: 2, gap: 4, dot: false, outline: true, opacity: 1, dynamic: true,
};

export const DEFAULT_SETTINGS: Settings = {
  input: 'auto',
  mouseSens: 0.07,
  sensX: LOOK.sensitivityX,
  sensY: LOOK.sensitivityY,
  scopeSens: 1,
  gyro: false,
  gyroSens: 1,
  aimAssist: true,
  crosshair: DEFAULT_CROSSHAIR,
  graphics: 'auto',
  enemyOutline: 'red',
  showFps: true,
  volume: 60,
  buttons: {},
};

/** 에임 어시스트(F2-6): 몸 판정보다 넓히는 거리(m)와 감도 배율 */
export const AIM_ASSIST = {
  inflate: 0.25,
  slow: 0.6,
  maxRange: 60,
} as const;

/** 그래픽(F2-8) */
export const GRAPHICS = {
  highPixelRatio: 1.5,
  lowPixelRatio: 1,
  /** 자동: 끊기면 한 단계씩 낮추고, 여유가 있으면 한 단계씩 올린다. 마지막은 많이 끊길 때(autoBadFps 밑)만 */
  autoLevels: [1.5, 1.35, 1.2, 1.1, 1, 0.9],
  /** 재는 시간(초) */
  autoWindow: 2,
  autoMinFps: 54,
  autoBadFps: 42,
  /** 이 이상이 autoGoodWindows번 이어지면 한 단계 올려 본다 */
  autoGoodFps: 58,
  autoGoodWindows: 5,
  /** 낮춰도 안 빨라지는 기기에서 되돌아갈 단계(1.2배) */
  autoFallback: 2,
} as const;
