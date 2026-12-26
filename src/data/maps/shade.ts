/**
 * 세 번째 경기 맵 SHADE(셰이드), 76×76m.
 * 수직 고저차(2층 A·B 타워/래프터), 좁은 중앙(미드 하단·상단·메일·벤트), A 하수구, A 램프,
 * B 차고, B 링크, A 스크린으로 구성된 정밀 구획 도심 폭파 맵.
 * 좌측(서쪽)은 세이지 그린 구도심 상가와 B 지점, 중앙은 코랄 핑크 고층 빌딩,
 * 우측(동쪽)은 화이트 미래형 모던 타워와 A 지점으로 대비를 이룬다.
 * 공격 스폰은 남쪽(+Z), 수비 스폰은 북쪽(-Z).
 *
 * 2m 격자의 통로(WALKABLE) 여집합을 솔리드 건물 박스로 자동 병합해
 * 좁은 틈(<1m)과 낮은 천장(<2m)이 원천적으로 생기지 않는다.
 */
import { box, type MapBox, type MapData, type MaterialKey, type NavNode, type SiteId, type Spawn } from '../../game/map';

const MIN_X = -38;
const MAX_X = 38;
const MIN_Z = -38;
const MAX_Z = 38;
const CELL = 2;
const COLS = (MAX_X - MIN_X) / CELL;
const ROWS = (MAX_Z - MIN_Z) / CELL;

/** A 타워·래프터 2층 높이(2.1m), B 타워·래프터 고층 높이(캐릭터 키 1.8m × 3 = 5.4m) */
const A_TOWER_H = 2.1;
const B_TOWER_H = 5.4;

type Rect = readonly [number, number, number, number]; // [x0, z0, x1, z1]

/** 걸어다닐 수 있는 구역(참고 탑뷰 1:1 대응, 2m 격자 정렬) */
const WALKABLE: readonly Rect[] = [
  // ── 북쪽 수비 스폰 & 회전 통로
  [-6, -36, 4, -18],       // 수비 스폰 돌출부
  [4, -26, 14, -22],       // 수비 스폰 → A 스크린 연결
  [14, -30, 30, -24],      // A 스크린
  [20, -24, 26, -14],      // A 스크린 → A 지점 목
  [26, -22, 34, -18],      // A 뒷공간
  [-28, -26, -16, -22],    // B 골목 상단
  [-26, -22, -22, -16],    // B 골목 → B 지점 세로
  [-20, -22, -6, -18],     // B 골목 → 수비 스폰 연결

  // ── B 지점(가운데 x:-30..-24, z:-12..-8은 중앙 대형 필러)
  [-36, -22, -30, -4],     // B 뒷공간 + B 서쪽
  [-30, -18, -20, -12],    // B 지점 북쪽(설치 구역)
  [-24, -12, -20, -8],     // B 지점 동쪽(래프터 앞)
  [-30, -8, -20, -4],      // B 지점 남쪽(차고 출구)

  // ── B 계단 · B 래프터 · B 타워(고층 5.4m)
  [-14, -18, -10, -12],    // B 계단
  [-20, -12, -14, -6],     // B 래프터
  [-16, -12, -10, 4],      // B 타워(남쪽 돌출)

  // ── 미드 벤트 · A 타워(2층 2.1m) · A 래프터 · A 지점
  [-4, -10, 6, -4],        // 미드 벤트 하단
  [4, -14, 10, -8],        // 미드 벤트 상단(→ A 타워 계단)
  [10, -22, 14, -18],      // A 타워 북쪽 계단 진입(수비)
  [10, -18, 20, -12],      // A 타워 본체(북동 빈 공간 벽으로 메움)
  [16, -14, 24, -10],      // A 래프터
  [20, -18, 36, -6],       // A 지점 본체
  [18, -10, 24, -4],       // A 지점 남서(A 메인 출구)

  // ── 중단: B 차고 · 미드 메일 · 미드 상단 · A 램프 · A 메인
  [-36, -4, -30, 4],       // B 차고 출구 목
  [-36, 2, -22, 10],       // B 차고 본체
  [-26, 10, -22, 14],      // B 차고 → B 로비 목
  [-10, -4, -4, 0],        // 미드 메일(B 타워 ↔ 미드 상단)
  [-6, -4, 2, 6],          // 미드 상단
  [12, -12, 16, -8],       // A 램프 상단 계단 전용(서쪽 2m 벽으로 차단)
  [10, -8, 16, 4],         // A 램프 남쪽 세로
  [14, 0, 22, 4],          // A 램프 → A 메인 연결
  [20, -4, 26, 4],         // A 메인 북쪽
  [18, 2, 32, 8],          // A 메인 광장
  [26, 8, 32, 14],         // A 메인 → A 로비 목

  // ── 하단: B 로비 · B 링크 · 미드 하단 · A 하수구 · A 로비 · 공격 스폰
  [-8, 6, 2, 16],          // 미드 하단 본체
  [-14, 10, -8, 16],       // 미드 하단 서쪽
  [-18, 10, -12, 20],      // B 링크
  [-28, 14, -18, 26],      // B 로비
  [-24, 24, -8, 28],       // B 로비 → 공격 스폰
  [2, 10, 10, 14],         // 미드 하단 → A 하수구
  [6, 10, 10, 18],         // A 하수구 서쪽 세로
  [8, 14, 24, 18],         // A 하수구 가로
  [20, 12, 26, 18],        // A 하수구 → A 로비
  [24, 14, 34, 24],        // A 로비
  [8, 20, 28, 26],         // A 로비 → 공격 스폰
  [-18, 24, 14, 28],       // 공격 스폰 상단 가로 연결
  [-8, 28, 4, 36],         // 공격 스폰 남쪽 돌출부
];

/** WALKABLE 여집합을 구역별 테마 재질의 최소 개수 솔리드 건물 박스로 병합 생성한다 */
function buildSolidWalls(): MapBox[] {
  const open: boolean[][] = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(false));
  for (const [x0, z0, x1, z1] of WALKABLE) {
    const c0 = Math.max(0, Math.floor((x0 - MIN_X) / CELL));
    const c1 = Math.min(COLS, Math.ceil((x1 - MIN_X) / CELL));
    const r0 = Math.max(0, Math.floor((z0 - MIN_Z) / CELL));
    const r1 = Math.min(ROWS, Math.ceil((z1 - MIN_Z) / CELL));
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) open[r]![c] = true;
    }
  }

  const matAt = (c: number, r: number): { mat: MaterialKey; h: number } => {
    const cx = MIN_X + (c + 0.5) * CELL;
    const cz = MIN_Z + (r + 0.5) * CELL;
    // B 지점 중앙 대형 필러(낮은 구조물 느낌 4.5m)
    if (cx > -30 && cx < -24 && cz > -12 && cz < -8) return { mat: 'shadeSage', h: 4.5 };
    if (cx < -10) return { mat: 'shadeSage', h: 10.5 };
    if (cx <= 10) return { mat: 'shadeCoral', h: cz < 0 ? 11 : 8.5 };
    return { mat: 'shadeTower', h: 8.5 };
  };

  // 2D 그리드 탐욕 병합(같은 재질·높이끼리 최대 직사각형으로 합침)
  const used: boolean[][] = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(false));
  const out: MapBox[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (open[r]![c] || used[r]![c]) continue;
      const spec = matAt(c, r);
      let w = 1;
      while (c + w < COLS && !open[r]![c + w] && !used[r]![c + w]) {
        const s = matAt(c + w, r);
        if (s.mat !== spec.mat || s.h !== spec.h) break;
        w++;
      }
      let h = 1;
      outer: while (r + h < ROWS) {
        for (let k = 0; k < w; k++) {
          if (open[r + h]![c + k] || used[r + h]![c + k]) break outer;
          const s = matAt(c + k, r + h);
          if (s.mat !== spec.mat || s.h !== spec.h) break outer;
        }
        h++;
      }
      for (let dr = 0; dr < h; dr++) {
        for (let dc = 0; dc < w; dc++) used[r + dr]![c + dc] = true;
      }
      out.push(box(
        MIN_X + c * CELL, 0, MIN_Z + r * CELL,
        MIN_X + (c + w) * CELL, spec.h, MIN_Z + (r + h) * CELL,
        spec.mat,
      ));
    }
  }
  return out;
}

/** 계단: 낮은 쪽 끝(start)에서 dir 방향으로 count단 올라간다. 단마다 땅부터 채운 박스 */
function stairs(
  axis: 'x' | 'z', start: number, dir: 1 | -1, across0: number, across1: number, count: number, rise: number, depth: number,
): MapBox[] {
  const out: MapBox[] = [];
  for (let k = 1; k <= count; k++) {
    const a = start + dir * (k - 1) * depth;
    const b = start + dir * k * depth;
    out.push(axis === 'x'
      ? box(a, 0, across0, b, k * rise, across1, 'trim')
      : box(across0, 0, a, across1, k * rise, b, 'trim'));
  }
  return out;
}

function crate(x: number, z: number, y = 0): MapBox {
  return box(x, y, z, x + 1.4, y + 1.3, z + 1.4, 'crate');
}

/** 2단으로 쌓은 높은 엄폐 상자(높이 2.4m) */
function tallCrate(x: number, z: number): MapBox {
  return box(x, 0, z, x + 1.4, 2.4, z + 1.4, 'crate');
}

function n(id: string, x: number, y: number, z: number, area?: SiteId | 'mid', yaw = 0): NavNode {
  return area ? { id, pos: [x, y, z], hold: { area, yaw } } : { id, pos: [x, y, z] };
}

function face(x0: number, z0: number, x1: number, z1: number): number {
  return Math.atan2(-(x1 - x0), -(z1 - z0));
}

function row(xs: number[], z: number, yaw: number): Spawn[] {
  return xs.map((x) => ({ pos: [x, 0, z] as const, yaw }));
}

const ATTACK_SPAWNS = row([-6, -4, -2, 0, 2], 33, 0);
const DEFEND_SPAWNS = row([-4, -2, 0, 2, -2], -31, Math.PI).map((s, i) => (i === 4 ? { pos: [0, 0, -29] as const, yaw: Math.PI } : s));

export const SHADE_MAP: MapData = {
  id: 'shade',
  name: 'SHADE',
  boxes: [
    // 바닥
    box(MIN_X, -0.5, MIN_Z, MAX_X, 0, MAX_Z, 'shadeRoad'),

    // 참고 탑뷰 1:1 외곽·내부 솔리드 건물 벽
    ...buildSolidWalls(),

    // ── B 타워 · B 래프터 (고층 5.4m, 캐릭터 3명 키) + 벽 일체형 상층 지붕(y 8.6~10.5m) + 지지 기둥 + 2방향 계단(서쪽은 로프)
    box(-16, 0, -12, -10, B_TOWER_H, 4, 'roof'),            // B 타워 바닥(5.4m)
    box(-16, 8.6, -12, -10, 10.5, 4, 'shadeSage'),          // B 타워 상층 지붕(주변 10.5m 벽과 완전 연결)
    box(-16, B_TOWER_H, -12, -15, 8.6, -11, 'shadeSage'),   // B 타워 북서 지지 기둥
    box(-20, 0, -12, -16, B_TOWER_H, -6, 'roof'),           // B 래프터(5.4m, 서쪽 로프 연결)
    ...stairs('z', -16.5, 1, -14, -10, 18, 0.3, 0.25),      // B 계단 (북 → B 타워 5.4m)
    ...stairs('x', -5.5, -1, -4, 0, 18, 0.3, 0.25),         // 미드 메일 계단 (동 → B 타워 5.4m)

    // ── A 타워 · A 래프터 (2층 2.1m) + 벽 일체형 상층 지붕(y 5.3~8.5m) + 지지 기둥 + 3방향 계단
    box(10, 0, -18, 20, A_TOWER_H, -12, 'roof'),            // A 타워 본체 바닥
    box(10, 5.3, -18, 20, 8.5, -12, 'shadeTower'),          // A 타워 상층 지붕(주변 8.5m 벽과 완전 연결)
    box(19, A_TOWER_H, -18, 20, 5.3, -17, 'shadeTower'),    // A 타워 북동 지지 기둥
    box(19, A_TOWER_H, -13, 20, 5.3, -12, 'shadeTower'),    // A 타워 남동 지지 기둥
    box(16, 0, -12, 22, A_TOWER_H, -10, 'roof'),            // A 래프터 발코니
    ...stairs('z', -20.1, 1, 10, 14, 7, 0.3, 0.3),          // A 타워 북쪽 계단(수비)
    ...stairs('x', 7.9, 1, -14, -10, 7, 0.3, 0.3),          // 미드 벤트 계단(서 → A 타워)
    ...stairs('z', -9.9, -1, 12, 16, 7, 0.3, 0.3),          // A 램프 계단(남 → A 타워)

    // ── B 지점 · B 뒷공간 · B 타워 엄폐 구조물
    crate(-29, -18),                  // B 지점 북쪽 벽 밀착 상자
    crate(-30, -13.4),                // B 중앙 필러 북면 밀착 엄폐 상자
    crate(-26.4, -8),                 // B 중앙 필러 남면 밀착 엄폐 상자
    tallCrate(-36, -13),              // B 지점 서쪽 벽 밀착 2단 상자
    crate(-36, -22),                  // B 뒷공간 북서 코너 상자(벽 밀착)
    crate(-28, -26),                  // B 골목 북서 코너 상자
    box(-16, B_TOWER_H, 2.6, -14.6, B_TOWER_H + 1.1, 4, 'crate'), // B 타워 2층 남서 코너 상자

    // ── B 차고 · B 로비 · B 링크 엄폐 구조물
    crate(-36, 4.6),                  // B 차고 서쪽 벽 상자
    tallCrate(-36, 8.6),              // B 차고 남서 코너 2단 상자
    tallCrate(-28, 18),               // B 로비 서쪽 벽 2단 상자
    crate(-28, 24.6),                 // B 로비 남서 코너 상자
    crate(-18, 18.6),                 // B 링크 남서 코너 상자

    // ── 미드 (하단 · 상단 · 벤트) 엄폐 구조물
    crate(-4, 14.6),                  // 미드 하단 남쪽 벽 상자
    tallCrate(-8, 14.6),              // 미드 하단 남서 2단 상자
    crate(-6, 1.0),                   // 미드 상단 서쪽 벽 상자
    crate(0.6, 2.5),                  // 미드 상단 동쪽 벽 상자
    box(0.6, 0, -5.4, 2, 1.2, -4, 'shadeTower'), // 미드 벤트 입구 콘크리트 엄폐(벽 밀착)

    // ── A 지점 · A 뒷공간 · A 스크린 엄폐 구조물
    tallCrate(30.5, -15.5),           // A 지점 중앙 대형 2단 상자
    crate(30.5, -14.1),               // A 지점 중앙 상자 앞 낮은 상자(밀착)
    crate(34.6, -9),                  // A 지점 동쪽 벽 상자
    tallCrate(34.6, -18),             // A 지점 북동 코너 2단 상자(벽 밀착)
    crate(32.6, -22),                 // A 뒷공간 북동 코너 상자
    tallCrate(28.6, -30),             // A 스크린 북동 코너 2단 상자
    crate(14, -30),                   // A 스크린 북서 코너 상자

    // ── A 메인 · A 램프 · A 로비 · A 하수구 엄폐 구조물
    tallCrate(30.6, 2),               // A 메인 동쪽 벽 2단 상자
    crate(24, 6.6),                   // A 메인 남쪽 벽 상자
    crate(10, 2.6),                   // A 램프 남서 코너 상자
    crate(12, 16.6),                  // A 하수구 남쪽 벽 상자
    crate(32.6, 14),                  // A 로비 북동 코너 상자
    tallCrate(32.6, 22.6),            // A 로비 남동 코너 2단 상자

    // ── 스폰 코너 상자
    crate(-8, 34.6),
    crate(2.6, 34.6),
    crate(-6, -36),
    crate(2.6, -36),
  ],
  ladders: [
    // B 지점 → B 래프터 수직 로프(5.4m)
    { min: [-20.4, 0, -10.4], max: [-20, B_TOWER_H + 0.05, -9.6], normal: [-1, 0], style: 'rope' },
  ],
  spawns: ATTACK_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: ATTACK_SPAWNS, defend: DEFEND_SPAWNS },
    barriers: {
      attack: [
        box(-26, 0, 12, -22, 4, 12.2, 'metal'),   // B 로비 → B 차고(양옆 벽 밀착)
        box(-12, 0, 10, -11.8, 4, 16, 'metal'),   // B 링크 → 미드 하단(위·아래 벽 밀착)
        box(5.8, 0, 10, 6, 4, 14, 'metal'),       // A 하수구 → 미드 하단(위·아래 벽 밀착)
        box(26, 0, 11.8, 32, 4, 12, 'metal'),     // A 로비 → A 메인(양옆 벽 밀착)
      ],
      defend: [
        box(-36, 0, -4, -30, 4, -3.8, 'metal'),   // B 차고 출구(양옆 벽 밀착)
        box(-10, B_TOWER_H, -4, -9.8, 8.6, 0, 'metal'), // 미드 메일 상단 입구(위·아래 벽 밀착)
        box(-4, 0, -4, 2, 4, -3.8, 'metal'),      // 미드 벤트 입구(양옆 벽 밀착)
        box(12, 0, -8, 16, 4, -7.8, 'metal'),     // A 램프 상단(양옆 벽 밀착)
        box(20, 0, -4, 26, 4, -3.8, 'metal'),     // A 메인 출구(양옆 벽 밀착)
      ],
    },
    sites: [
      { id: 'A', zone: { min: [22, -0.5, -18], max: [36, 2.5, -6] }, plant: [28, 0, -15] },
      { id: 'B', zone: { min: [-34, -0.5, -18], max: [-21, 2.5, -12] }, plant: [-26, 0, -15] },
    ],
    lanes: { A: 'a_main', B: 'b_garage' },
    mid: 'mid_top',
    nav: {
      nodes: [
        // 공격 스폰 & 로비
        n('atk_spawn', -2, 0, 31),
        n('atk_hub', -2, 0, 26),
        n('b_lobby_s', -20, 0, 26),
        n('b_lobby_n', -24, 0, 16),
        n('b_link', -15, 0, 14),
        n('mid_bot_w', -10, 0, 13),
        n('mid_bot', -1, 0, 11),
        n('a_sewer_w', 8, 0, 12),
        n('a_sewer_mid', 8, 0, 16),
        n('a_sewer_e', 22, 0, 16),
        n('a_lobby', 29, 0, 19),
        n('a_lobby_s', 22, 0, 23),
        n('a_spawn_link', 10, 0, 25),

        // B 차고 → B 지점 → B 뒷공간 → B 골목
        n('b_garage_e', -24, 0, 6),
        n('b_garage', -32, 0, 3),
        n('b_choke', -33, 0, -5),
        n('b_site_s', -26, 0, -6, 'B', face(-26, -6, -33, -5)),
        n('b_site_w', -33, 0, -15, 'B', face(-33, -15, -33, -5)),
        n('b_site_n', -26, 0, -15, 'B', face(-26, -15, -33, -5)),
        n('b_site_e', -23, 0, -10, 'B', face(-23, -10, -33, -5)),
        n('b_alley_s', -24, 0, -20),
        n('b_alley_n', -24, 0, -24),
        n('b_alley_ne', -18, 0, -24),
        n('b_alley_e', -18, 0, -20),

        // B 계단 · B 타워 · B 래프터 (고층 5.4m)
        n('b_stairs_bot', -12, 0, -17.4),
        n('b_tower_n', -13, B_TOWER_H, -10, 'B', face(-13, -10, -26, -15)),
        n('b_tower_s', -13, B_TOWER_H, -2, 'mid', face(-13, -2, -2, -2)),
        n('b_rafter', -18, B_TOWER_H, -10, 'B', face(-18, -10, -26, -15)),

        // 미드 (상단 · 메일 · 벤트)
        n('mid_top', -2, 0, 1, 'mid', face(-2, 1, -1, 11)),
        n('mid_mail', -4.6, 0, -2),
        n('mid_vent_s', 0, 0, -7, 'mid', face(0, -7, -2, 1)),
        n('mid_vent_n', 6, 0, -12),

        // A 램프 · A 타워(2층 2.1m) · A 래프터
        n('a_ramp_s', 14, 0, 2),
        n('a_ramp_n', 14, 0, -8),
        n('a_tower_c', 14, A_TOWER_H, -14, 'A', face(14, -14, 28, -15)),
        n('a_rafter', 19, A_TOWER_H, -11, 'A', face(19, -11, 28, -15)),
        n('a_tower_n_bot', 12, 0, -21),

        // A 메인 → A 지점 → A 뒷공간 → A 스크린
        n('a_main_s', 29, 0, 11),
        n('a_main', 28, 0, 5),
        n('a_main_w', 22, 0, 2),
        n('a_choke', 23, 0, -5),
        n('a_site_s', 25, 0, -8, 'A', face(25, -8, 23, -5)),
        n('a_site_c', 28, 0, -15, 'A', face(28, -15, 23, -5)),
        n('a_site_e', 33, 0, -12, 'A', face(33, -12, 23, -5)),
        n('a_back', 29, 0, -20),
        n('a_ct', 23, 0, -20),
        n('a_screens', 22, 0, -27),
        n('a_screens_w', 15, 0, -25),
        n('def_link_e', 8, 0, -24),
        n('def_spawn', -1, 0, -24),
      ],
      links: [
        // 공격 스폰 & 로비
        ['atk_spawn', 'atk_hub'],
        ['atk_hub', 'b_lobby_s'],
        ['atk_hub', 'a_spawn_link'],
        ['b_lobby_s', 'b_lobby_n'],
        ['b_lobby_n', 'b_link'],
        ['b_link', 'mid_bot_w'],
        ['mid_bot_w', 'mid_bot'],
        ['mid_bot', 'a_sewer_w'],
        ['a_sewer_w', 'a_sewer_mid'],
        ['a_sewer_mid', 'a_sewer_e'],
        ['a_sewer_e', 'a_lobby'],
        ['a_lobby', 'a_lobby_s'],
        ['a_lobby_s', 'a_spawn_link'],

        // B 라인
        ['b_lobby_n', 'b_garage_e'],
        ['b_garage_e', 'b_garage'],
        ['b_garage', 'b_choke'],
        ['b_choke', 'b_site_s'],
        ['b_choke', 'b_site_w'],
        ['b_site_s', 'b_site_e'],
        ['b_site_w', 'b_site_n'],
        ['b_site_n', 'b_site_e'],
        ['b_site_n', 'b_alley_s'],
        ['b_alley_s', 'b_alley_n'],
        ['b_alley_n', 'b_alley_ne'],
        ['b_alley_ne', 'b_alley_e'],
        ['b_alley_e', 'def_spawn'],

        // B 타워(고층 5.4m) 2방향 계단(서쪽 로프는 봇 길찾기 제외)
        ['b_alley_e', 'b_stairs_bot'],
        ['b_stairs_bot', 'b_tower_n'],
        ['b_tower_n', 'b_tower_s'],
        ['b_tower_n', 'b_rafter'],
        ['b_tower_s', 'mid_mail'],

        // 미드
        ['mid_bot', 'mid_top'],
        ['mid_top', 'mid_mail'],
        ['mid_top', 'mid_vent_s'],
        ['mid_vent_s', 'mid_vent_n'],
        ['mid_vent_n', 'a_tower_c'],

        // A 램프 · A 타워(2층)
        ['a_main_w', 'a_ramp_s'],
        ['a_ramp_s', 'a_ramp_n'],
        ['a_ramp_n', 'a_tower_c'],
        ['a_tower_c', 'a_rafter'],
        ['a_tower_c', 'a_tower_n_bot'],
        ['a_tower_n_bot', 'def_link_e'],

        // A 메인 · A 지점 · A 스크린
        ['a_lobby', 'a_main_s'],
        ['a_main_s', 'a_main'],
        ['a_main', 'a_main_w'],
        ['a_main_w', 'a_choke'],
        ['a_choke', 'a_site_s'],
        ['a_site_s', 'a_site_c'],
        ['a_site_s', 'a_site_e'],
        ['a_site_c', 'a_site_e'],
        ['a_site_c', 'a_ct'],
        ['a_site_c', 'a_back'],
        ['a_back', 'a_ct'],
        ['a_ct', 'a_screens'],
        ['a_screens', 'a_screens_w'],
        ['a_screens_w', 'def_link_e'],
        ['def_link_e', 'def_spawn'],
      ],
    },
  },
};
