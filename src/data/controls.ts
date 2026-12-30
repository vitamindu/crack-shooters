/** 터치 조작·시점 수치(설계 좌표 1280×800 기준). 바꾸면 docs/00-spec.md §F-1도 같이 고친다. */

export const VIEW = {
  /** 세로 시야각(도) */
  fovY: 70,
} as const;

export const LOOK = {
  /** 설계 좌표 1px 드래그당 회전(도). X/Y 분리(C8), 설정 화면은 7단계 */
  sensitivityX: 0.2,
  sensitivityY: 0.2,
  /** 시점 드래그 영역: 화면 가로 비율 이상 */
  zoneMinX: 0.5,
} as const;

export const JOYSTICK = {
  /** 조이스틱이 생길 수 있는 영역(가로 비율 미만, 세로 비율 이상) */
  zoneMaxX: 0.45,
  zoneMinY: 0.3,
  /** 끝까지 미는 거리(설계 px) */
  radius: 80,
} as const;

/** 버튼 기본 배치(설계 좌표, 중심과 반지름). 크기·위치 조절은 7단계. icon이 있으면 글자 대신 그림 */
export const BUTTONS = {
  fire: { x: 1110, y: 500, r: 72, label: '발사', icon: 'bullet' },
  /** 왼손 보조 발사(E1-3) — 왼쪽 위 상시 미니맵 아래로 배치 */
  fire2: { x: 150, y: 366, r: 46, label: '발사', icon: 'bullet' },
  jump: { x: 1200, y: 660, r: 52, label: '점프' },
  crouch: { x: 1060, y: 705, r: 44, label: '앉기' },
  reload: { x: 1222, y: 388, r: 38, label: '장전', icon: 'reload' },
  scope: { x: 985, y: 585, r: 38, label: '조준' },
  /** 궁극기(§P-1): 조준 키 위, 보라색에 충전 % */
  ult: { x: 982, y: 496, r: 39, label: '궁극기' },
  /** 칼 꺼내기, 한 번 더 누르면 들고 있던 총으로(오른쪽 조작 버튼들 아래에 작게) */
  knife: { x: 1146, y: 758, r: 31, label: '칼', icon: 'knife' },
  /** 요원 능력(§P): 대쉬, 앵커 설치·이동. 누르는 능력이 있는 요원만 보인다. 재장전 왼쪽 위(사용자). recall은 앵커 회수(그 왼쪽에 작게) */
  skill: { x: 1148, y: 322, r: 40, label: '능력', icon: 'dash' },
  recall: { x: 1080, y: 330, r: 24, label: '회수', icon: 'recall' },
  /** 폭탄 설치·해체(누르고 있기). 할 수 있을 때만 보인다 */
  bomb: { x: 915, y: 695, r: 46, label: '설치' },
} as const;
export type ButtonId = keyof typeof BUTTONS;

/**
 * 아래 가운데 무기 칸(E1-17): 주무기 칸, 보조무기 전환 키, 그 오른쪽에 투척물 3종(칼은 BUTTONS.knife).
 * 주무기 칸을 누르면 주무기, 전환 키는 보조무기 ↔ 주무기, 투척물 칸을 누르면 손에 들고(발사 버튼으로 조준·던지기), 다시 누르면 내려놓는다.
 */
export const SLOT_BAR = {
  /** 가운데 x, 칸 위쪽 y */
  centerX: 630,
  top: 724,
  weaponW: 84,
  throwW: 60,
  height: 58,
  gap: 6,
  /** 무기 칸과 투척물 칸 사이 */
  groupGap: 16,
} as const;

/**
 * 작은 버튼(§E-2-1): 총 버리기, 폭탄 버리기(들고 있을 때만), 칸이 찬 채로 줍기(가까이 무기가 있을 때만).
 * 설계 좌표의 왼쪽 위 + 크기. 실수로 누르지 않도록 작게 둔다.
 */
export const ITEM_BUTTONS = {
  drop: { left: 334, top: 742, w: 52, h: 40, label: '버리기' },
  dropBomb: { left: 276, top: 742, w: 52, h: 40, label: '폭탄' },
  pickup: { left: 276, top: 668, w: 150, h: 48, label: '줍기' }, // 버리기 버튼 위(총알 수와 안 겹치게)
} as const;

/** 컴퓨터 조작 키(§F-3). 값은 KeyboardEvent.code라서 한글 입력 상태에서도 된다. 능력·궁극기·무기 숫자는 사용자 지정 */
export const PC_KEYS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD',
  jump: 'Space', walk: 'ShiftLeft', crouch: 'KeyC', crouchAlt: 'ControlLeft',
  reload: 'KeyR', skill: 'KeyE', ult: 'KeyX', recall: 'KeyQ',
  /** 폭탄 설치·해체(누르고 있기), 할 수 없으면 줍기 */
  use: 'KeyF',
  primary: 'Digit1', secondary: 'Digit2', knife: 'Digit3',
  throw1: 'Digit4', throw2: 'Digit5', throw3: 'Digit6',
  drop: 'KeyG', dropBomb: 'KeyH', shop: 'KeyB', map: 'KeyM', scores: 'Tab',
} as const;

export const PC_MOVE = {
  /** 걷기 키를 누를 때 조이스틱 세기(걷기·달리기 경계 45% 아래) */
  walk: 0.4,
} as const;

/** 멈춤 창과 설정의 조작키 안내 */
export const PC_KEY_HELP: readonly (readonly [string, string])[] = [
  ['W A S D', '이동'], ['마우스', '시점'], ['왼쪽 클릭', '발사'], ['오른쪽 클릭', '조준'],
  ['Space', '점프'], ['C', '앉기'], ['Shift', '걷기'], ['R', '장전'],
  ['E', '능력'], ['Q', '회수·취소'], ['X', '궁극기'], ['1', '주무기'],
  ['2', '권총'], ['3', '칼'], ['4 5 6', '투척물'], ['F', '설치·해체·줍기'],
  ['G', '총 버리기'], ['H', '폭탄 버리기'], ['B', '구매·무기 선택'], ['M', '지도'],
  ['Tab', '점수판'], ['Enter', '채팅'], ['Esc', '멈춤·설정'],
];
