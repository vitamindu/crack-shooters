/**
 * 버튼·무기 칸 아이콘(직접 그린 SVG, 색은 currentColor).
 * 총은 오른쪽을 향한 옆모습, viewBox 120×48. 투척물·버튼은 48×48.
 */
import type { WeaponId } from '../data/weapons';
import type { UltId } from '../data/ults';
import type { ThrowableId } from '../data/throwables';

const svg = (vb: string, body: string): string =>
  `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" fill="currentColor" aria-hidden="true">${body}</svg>`;

const GUN: Record<WeaponId, string> = {
  // 권총: 슬라이드 + 손잡이
  spark: '<path d="M30 12h54v10H30z"/><path d="M84 14h6v6h-6z"/><path d="M34 22h20l-4 4h-4l-6 18H30l4-18z"/><path d="M50 26q4 0 4 6h-3q0-3-3-3z" opacity=".8"/>',
  // 큰 권총: 더 길고 두꺼운 슬라이드, 공이치기
  hammer: '<path d="M24 10h66v13H24z"/><path d="M90 13h6v7h-6z"/><path d="M20 9h5v6h-5z"/><path d="M28 23h22l-4 4h-4l-6 18H22l5-18z"/><path d="M46 27q5 0 5 7h-3q0-4-3-4z" opacity=".8"/>',
  // 소총 1: 개머리판·몸통·휜 탄창·긴 총열
  lancer: '<path d="M4 16h18l6 4v8l-6 4H6z"/><path d="M28 16h48v12H28z"/><path d="M76 19h34v5H76z"/><path d="M106 15h3v4h-3z"/><path d="M50 28h12l4 14-10 3-6-14z"/><path d="M34 28h10l-3 14h-7z"/><path d="M40 12h22v4H40z"/>',
  // 소총 2: 운반 손잡이, 곧은 탄창
  viper: '<path d="M4 18h20v10H8l-4-4z"/><path d="M24 17h50v11H24z"/><path d="M74 20h32v4H74z"/><path d="M38 8h26v3H38zM40 11h3v6h-3zM60 11h3v6h-3z"/><path d="M52 28h9v15h-9z"/><path d="M30 28h9l-2 13h-7z"/>',
  // SMG: 짧은 몸통, 손잡이 앞 곧은 탄창, 접은 개머리판
  buzz: '<path d="M10 18h10v3H10zM10 18h3v12h-3z"/><path d="M20 15h50v12H20z"/><path d="M70 18h18v5H70z"/><path d="M50 27h8v17h-8z"/><path d="M28 27h10l-2 13h-7z"/>',
  // 저격총: 긴 총열, 위에 스코프, 큰 개머리판
  longshot: '<path d="M2 18h20l6 3v7l-6 3H6l-4-5z"/><path d="M28 18h40v10H28z"/><path d="M68 21h48v4H68z"/><path d="M36 8h30v7H36z"/><path d="M33 9h4v5h-4zM65 9h4v5h-4z"/><path d="M44 15h3v3h-3zM56 15h3v3h-3z"/><path d="M40 28h9l-2 12h-7z"/><path d="M54 28h8v8h-8z"/>',
  // 샷건: 굵은 총열과 아래 튜브, 펌프 손잡이
  breacher: '<path d="M4 18h20l4 3v6l-4 3H6l-2-4z"/><path d="M28 16h34v12H28z"/><path d="M62 17h48v5H62z"/><path d="M62 23h40v4H62z"/><path d="M70 22h18v9H70z"/><path d="M34 28h9l-2 13h-7z"/>',
  // 권총 샷건: 짧은 두 줄 총열 + 굵은 손잡이
  scatter: '<path d="M28 11h50v7H28z"/><path d="M28 19h50v6H28z"/><path d="M78 12h4v12h-4z"/><path d="M22 12h7v10h-7z"/><path d="M30 25h20l-4 4h-4l-6 16H24l4-16z"/><path d="M46 29q4 0 4 6h-3q0-3-3-3z" opacity=".8"/>',
  // 연사 권총: 슬라이드 + 앞 보정기 + 긴 탄창
  hornet: '<path d="M30 12h52v10H30z"/><path d="M82 13h10v8H82z"/><path d="M85 11h2v2h-2zM89 11h2v2h-2z"/><path d="M34 22h18l-4 4h-3l-5 12H31l4-12z"/><path d="M31 38h9v8h-9z"/><path d="M50 26q4 0 4 6h-3q0-3-3-3z" opacity=".8"/>',
  // 소형 저격총: 롱샷보다 짧은 총열, 작은 스코프, 뼈대 개머리판
  falcon: '<path d="M6 17h4v12H6zM6 17h18v4H6zM6 26h18v3H6z"/><path d="M24 17h40v11H24z"/><path d="M64 20h38v4H64z"/><path d="M98 19h6v6h-6z"/><path d="M34 9h24v6H34z"/><path d="M38 15h3v2h-3zM51 15h3v2h-3z"/><path d="M34 28h9l-2 12h-7z"/><path d="M48 28h8v7h-8z"/>',
  // 기관단총 2: 굵은 소음기, 레드닷, 곧은 탄창, 짧은 개머리판
  blitz: '<path d="M6 17h14v9H6z"/><path d="M20 15h46v13H20z"/><path d="M66 17h28v8H66z"/><path d="M36 9h12v6H36z"/><path d="M48 28h8v15h-8z"/><path d="M26 28h10l-2 13h-7z"/>',
  // 칼바람: 부채꼴로 펼친 칼날 다섯
  blades: '<path d="M60 44l-4-6 4-34 4 34z"/><path d="M52 44l-6-4-8-30 15 27z"/><path d="M68 44l6-4 8-30-15 27z"/><path d="M45 45l-7-1-20-20 23 13z" opacity=".85"/><path d="M75 45l7-1 20-20-23 13z" opacity=".85"/>',
  // 명품: 긴 팔각 총열, 스코프, 세모 무늬 개머리판
  opus: '<path d="M2 17h24l5 4v8l-6 2H8l-6-5z"/><path d="M9 20l5 7H7zM19 20l-5 7h9z" fill="#111" opacity=".55"/><path d="M30 17h40v11H30z"/><path d="M36 20l4 5h-7zM46 20l4 5h-7zM56 20l4 5h-7z" fill="#111" opacity=".55"/><path d="M70 20h42v5H70z"/><path d="M110 17h7v11h-7z"/><path d="M36 7h32v7H36z"/><path d="M33 8l4-2v9l-4-2zM67 6l5-1v11l-5-1z"/><path d="M44 14h3v3h-3zM58 14h3v3h-3z"/><path d="M42 28h9l-3 13h-7z"/><path d="M56 28h9v8h-9z"/>',
  // 물감포: 굵은 통, 물감통, 앞뒤 나팔
  rocket: '<path d="M22 14h64v14H22z"/><path d="M86 11h12v20H86z"/><path d="M10 12l12 3v12l-12 3z"/><path d="M48 4h22v10H48z"/><path d="M53 7h12v4H53z" fill="#111" opacity=".5"/><path d="M36 28h9l-2 14h-8z"/><path d="M64 28h8l-1 10h-7z"/>',
  // 칼: 날 + 손잡이
  knife: '<path d="M8 20h30v8H8z"/><path d="M38 17h4v14h-4z"/><path d="M42 20h50l20 4-22 4H42z"/>',
};

const THROW: Record<ThrowableId, string> = {
  // 수류탄: 둥근 몸통, 레버, 고리
  grenade: '<ellipse cx="24" cy="30" rx="12" ry="14"/><path d="M19 12h10v6H19z"/><path d="M28 13l9 3v3l-9-2z"/><circle cx="14" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2.5"/>',
  // 연막: 원통, 위 마개, 연기 구멍
  smoke: '<path d="M14 14h20v30H14z"/><path d="M17 9h14v5H17z"/><path d="M14 20h20v2H14zM14 36h20v2H14z" opacity=".55"/><circle cx="12" cy="7" r="3" opacity=".7"/><circle cx="36" cy="6" r="2.5" opacity=".6"/>',
  // 섬광: 원통 + 번개
  flash: '<path d="M15 14h18v30H15z"/><path d="M18 9h12v5H18z"/><path d="M26 18l-7 12h5l-3 10 9-14h-5l3-8z" fill="#111" opacity=".7"/>',
};

/** 발사 버튼: 비스듬히 선 총알 */
const BULLET = svg('0 0 48 48',
  '<g transform="rotate(35 24 24)"><path d="M18 18q0-12 6-15 6 3 6 15z"/><path d="M17 20h14v20H17z"/><path d="M15 40h18v4H15z"/><path d="M17 20h14v2H17z" opacity=".5"/></g>');

/** 재장전 버튼: 꼬리를 무는 원형 화살표 */
const RELOAD = svg('0 0 48 48',
  '<path d="M37.5 15.5A16 16 0 1 0 40 24" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M42 6v14H28z"/>');

/** 전환 키: 양쪽 화살표 */
const SWAP = svg('0 0 48 48',
  '<path d="M32 6l12 10-12 10v-6H8v-8h24zM16 22v6h24v8H16v6L4 32z"/>');

export function weaponIcon(id: WeaponId): string {
  return svg('0 0 120 48', GUN[id]);
}

export function throwIcon(id: ThrowableId): string {
  return svg('0 0 48 48', THROW[id]);
}

/** 조끼(방어구): 가벼운 것은 얇게, 무거운 것은 판을 덧댄다 */
const VEST_LIGHT = svg('0 0 48 48',
  '<path d="M16 6h5q3 6 6 0h5l8 8-4 6v22H12V20l-4-6z"/><path d="M21 6q3 7 6 0" fill="none" stroke="#111" stroke-width="1.5" opacity=".5"/>');
const VEST_HEAVY = svg('0 0 48 48',
  '<path d="M15 5h6q3 6 6 0h6l9 9-4 7v23H10V21l-4-7z"/><path d="M16 22h16v8H16zM16 32h16v8H16z" fill="#111" opacity=".35"/>');

/** 폭탄(버리기 버튼) */
const BOMB = svg('0 0 48 48',
  '<path d="M8 16h32v24H8z"/><path d="M12 20h10v6H12z" fill="#111" opacity=".55"/><path d="M26 20h10v2H26zM26 24h10v2H26z" fill="#111" opacity=".55"/><path d="M20 8h8v8h-8z"/>');

/** 설정 톱니(§F-2 F2-2) */
const GEAR = `<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><rect x="10.5" y="1" width="3" height="5" rx="0.8" transform="rotate(0 12 12)"/><rect x="10.5" y="1" width="3" height="5" rx="0.8" transform="rotate(45 12 12)"/><rect x="10.5" y="1" width="3" height="5" rx="0.8" transform="rotate(90 12 12)"/><rect x="10.5" y="1" width="3" height="5" rx="0.8" transform="rotate(135 12 12)"/><rect x="10.5" y="1" width="3" height="5" rx="0.8" transform="rotate(180 12 12)"/><rect x="10.5" y="1" width="3" height="5" rx="0.8" transform="rotate(225 12 12)"/><rect x="10.5" y="1" width="3" height="5" rx="0.8" transform="rotate(270 12 12)"/><rect x="10.5" y="1" width="3" height="5" rx="0.8" transform="rotate(315 12 12)"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3" fill="#1b2027"/></svg>`;

/** 전체화면 진입/해제 아이콘 */
const FULLSCREEN_ENTER = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`;
const FULLSCREEN_EXIT = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>`;

/** 점수표(시상대) */
const SCORES = `<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><rect x="2" y="12" width="6" height="9" rx="1"/><rect x="9" y="6" width="6" height="15" rx="1"/><rect x="16" y="15" width="6" height="6" rx="1"/></svg>`;

/** 대쉬: 겹화살표와 속도선 */
const DASH = svg('0 0 48 48',
  '<path d="M20 8h9l15 16-15 16h-9l15-16z"/><path d="M6 13h14l4 4H6zM2 22h24l2 2-2 2H2zM6 31h18l-4 4H6z" opacity=".75"/>');

/** 앵커: 받침 위 마름모 */
const ANCHOR = svg('0 0 48 48', '<path d="M24 5l8 12-8 12-8-12z"/><path d="M21.5 31h5v6h-5z"/><path d="M12 38h24l3 5H9z" opacity=".8"/>');
/** 앵커로 이동: 마름모로 들어가는 화살표 */
const TELEPORT = svg('0 0 48 48', '<path d="M32 8l9 16-9 16-9-16z"/><path d="M4 20h10v-7l11 11-11 11v-7H4z" opacity=".8"/>');
/** 회수: 되돌아오는 화살표 */
const RECALL = svg('0 0 48 48', '<path d="M18 8v8h10a13 13 0 0 1 0 26H12v-7h16a6 6 0 0 0 0-12H18v8L5 19z"/>');

/** 트랩: 두 벽 장치 사이의 줄 */
const TRAP = svg('0 0 48 48', '<path d="M3 8h6v32H3zM39 8h6v32h-6z" opacity=".7"/><path d="M9 17l8 4v6l-8 4zM39 17l-8 4v6l8 4z"/><path d="M17 23h14v2.500H17z"/>');
/** 보호막 */
const SHIELD = svg('0 0 48 48', '<path d="M24 4l17 6v13c0 10-7 17-17 21C14 40 7 33 7 23V10z" opacity=".55"/><path d="M24 10l11 4v9c0 7-4.500 11.500-11 14.500z"/>');
/** 화염병 */
const MOLOTOV = svg('0 0 48 48', '<path d="M29 14l5 5-3 4c2 4 1 7-1 9L18 44c-2 2-5 2-7 0l-7-7c-2-2-2-5 0-7l12-12c2-2 5-3 9-1z"/><path d="M36 17c-5-3-5-7-1-10 0 2 1 3 2 3 1-3 3-5 6-6-1 4 4 7 0 11-2 2-4 3-7 2z" opacity=".85"/>');

/** 궁극기(§P-1): 요원마다 하나 */
const ULT_ICON: Record<UltId, string> = {
  // 불꽃 날개 사이의 씨앗
  undying: svg('0 0 48 48', '<path d="M24 14c5 5 8 8 8 13a8 8 0 0 1-16 0c0-5 3-8 8-13z"/><path d="M13 7C5 15 4 30 14 40c-2-6-3-10-2-15s3-9 1-18zM35 7c8 8 9 23-1 33 2-6 3-10 2-15s-3-9-1-18z" opacity=".8"/><circle cx="24" cy="7" r="3"/>'),
  blades: svg('0 0 48 48', '<path d="M24 2l4 32-4 6-4-6z"/><path d="M9 9l12 25-1 7-5-3zM39 9L27 34l1 7 5-3z" opacity=".85"/><path d="M1 23l15 14 1 5-6-1zM47 23L32 37l-1 5 6-1z" opacity=".65"/>'),
  opus: svg('0 0 48 48', '<path d="M24 4a20 20 0 1 0 0 40 20 20 0 0 0 0-40zm0 5a15 15 0 1 1 0 30 15 15 0 0 1 0-30z"/><path d="M24 15l8 9-8 9-8-9z"/><path d="M22 0h4v11h-4zM22 37h4v11h-4zM0 22h11v4H0zM37 22h11v4H37z"/>'),
  rift: svg('0 0 48 48', '<path d="M24 1l13 23-13 23-13-23z" opacity=".5"/><path d="M24 9l8.5 15L24 39l-8.5-15z"/><path d="M4 14l5 10-5 10zM44 14l-5 10 5 10z"/>'),
  rocket: svg('0 0 48 48', '<path d="M30 5c7-3 12-3 13-2s1 6-2 13L25 32l-9-9z"/><path d="M14 22l-8 2 6-9 8-1zM26 34l-2 8 9-6 1-8z" opacity=".8"/><path d="M13 29c-6 1-9 7-10 16 9-1 15-4 16-10z" opacity=".7"/>'),
  scan: svg('0 0 48 48', '<path d="M4 17c0-4 3-6 7-6h26c4 0 7 2 7 6v8c0 5-4 9-9 9-6 0-7-6-11-6s-5 6-11 6c-5 0-9-4-9-9z"/><path d="M9 17h11v8H9zM28 17h11v8H28z" fill="#111" opacity=".6"/><path d="M23 0h2v8h-2zM23 38h2v10h-2z" opacity=".8"/>'),
};

export function ultIcon(id: UltId): string {
  return ULT_ICON[id];
}

export const ICON = {
  shield: SHIELD,
  trap: TRAP,
  molotov: MOLOTOV,
  dash: DASH,
  anchor: ANCHOR,
  teleport: TELEPORT,
  recall: RECALL,
  bullet: BULLET,
  reload: RELOAD,
  swap: SWAP,
  knife: svg('0 0 120 48', GUN.knife),
  vestLight: VEST_LIGHT,
  vestHeavy: VEST_HEAVY,
  bomb: BOMB,
  gear: GEAR,
  scores: SCORES,
  fullscreenEnter: FULLSCREEN_ENTER,
  fullscreenExit: FULLSCREEN_EXIT,
} as const;
