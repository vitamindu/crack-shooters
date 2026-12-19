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

/** 버튼 기본 배치(설계 좌표, 중심과 반지름). 크기·위치 조절은 7단계 */
export const BUTTONS = {
  fire: { x: 1110, y: 500, r: 72, label: '발사' },
  /** 왼손 보조 발사(E1-3) */
  fire2: { x: 150, y: 300, r: 46, label: '발사' },
  jump: { x: 1200, y: 660, r: 52, label: '점프' },
  crouch: { x: 1060, y: 705, r: 44, label: '앉기' },
  reload: { x: 1222, y: 388, r: 38, label: '장전' },
  swap: { x: 1105, y: 335, r: 38, label: '교체' },
  scope: { x: 985, y: 585, r: 38, label: '조준' },
  throw: { x: 975, y: 425, r: 42, label: '투척' },
  throwCycle: { x: 900, y: 395, r: 28, label: '변경' },
  /** 폭탄 설치·해체(누르고 있기). 할 수 있을 때만 보인다 */
  bomb: { x: 915, y: 695, r: 46, label: '설치' },
} as const;
export type ButtonId = keyof typeof BUTTONS;
