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
  jump: { x: 1150, y: 620, r: 60 },
  crouch: { x: 1020, y: 700, r: 48 },
} as const;
