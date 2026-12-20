/**
 * 네 번째 경기 맵 DUNEGATE(듄게이트), 92×96m.
 * 사막 성채 테마의 대형 클래식 폭파 맵(공격 스폰 남쪽 +Z, 수비 스폰 북쪽 -Z).
 * 핵심 구도:
 * - 미드 더블 도어(관통 가능한 얇은 나무 문 2짝 + 중앙 스나이퍼 틈)
 * - 공격 스폰 중앙 직선 저격 라인 → 미드 → CT 미드
 * - A 숏 캣워크(높이 2.4m 고가 통로, 아래로 CT 스폰 통과) → A 사이트(2.4m 고지대)
 * - A 롱 도어(실내 방 + 관통 나무 문) → A 롱 직선로 → A 램프 계단 → A 사이트
 * - B 어퍼 터널(실내 지붕) · 로어 터널(미드 연결) → B 사이트(플랫폼·더블 스택) ↔ B 더블 도어 & 윈도우
 */
import { box, type MapBox, type MapData, type MaterialKey, type NavNode, type SiteId, type Spawn } from '../../game/map';

const MIN_X = -46;
const MAX_X = 46;
const MIN_Z = -48;
const MAX_Z = 48;
const CELL = 2;
const COLS = (MAX_X - MIN_X) / CELL;
const ROWS = (MAX_Z - MIN_Z) / CELL;

/** A 사이트·캣워크 고지대 높이(8단 × 0.3m = 2.4m, 아래 CT 스폰 통로 천장고 2.1m 확보) */
const A_HIGH = 2.4;
/** B 사이트 북쪽 플랫폼 높이(4단 × 0.3m = 1.2m) */
const B_PLAT = 1.2;

type Rect = readonly [number, number, number, number]; // [x0, z0, x1, z1]

/** 걸어다닐 수 있는 구역(2m 격자 정렬) */
const WALKABLE: readonly Rect[] = [
  // ── 남쪽 공격 스폰(T 스폰) & 3갈래 출구
  [-18, 36, 18, 44],        // 공격 스폰 광장
  [-36, 30, -14, 38],       // 공격 스폰 → B 외곽(서쪽)
  [-38, 16, -26, 32],       // B 어퍼 터널 진입 광장
  [-4, 24, 4, 38],          // 미드 중앙 저격 라인(Suicide)
  [-10, 22, 10, 28],        // 탑 미드 광장
  [14, 30, 32, 38],         // 공격 스폰 → A 롱 도어 앞
  [22, 16, 34, 32],         // A 롱 도어 방(실내)
  [30, 12, 42, 22],         // A 롱 도어 출구 → A 롱 하단

  // ── B 어퍼 터널 · 로어 터널 · B 사이트 · B 도어
  [-38, -22, -26, 18],      // B 어퍼 터널 본체(남→북 직진)
  [-26, -12, -8, -4],       // B 로어 터널(어퍼 터널 ↔ 미드)
  [-42, -44, -22, -22],     // B 사이트 본체(20×22m)
  [-22, -36, -10, -26],     // B 도어 & 윈도우 바깥(CT 미드 서쪽)

  // ── 미드 · CT 미드 · 수비 스폰(CT 스폰)
  [-10, -24, 6, 24],        // 미드 본체(남→북 긴 통로)
  [-12, -36, 18, -24],      // CT 미드 + 수비 스폰(캣워크 다리 아래 통과!)
  [-4, -44, 12, -36],       // 수비 스폰 북쪽 후방 공간
  [12, -40, 20, -34],       // 수비 스폰 → A 사이트 램프 진입로

  // ── A 숏(캣워크) · A 롱 · A 사이트
  [6, -4, 14, 4],           // 미드 → A 숏 계단 진입
  [8, -26, 16, -2],         // A 숏 캣워크(2.4m 고가 통로, CT 스폰 위를 가로지름)
  [14, -34, 24, -24],       // A 숏 → A 사이트 연결 및 CT→A 램프
  [32, -24, 42, 14],        // A 롱 직선 교전로
  [20, -44, 42, -22],       // A 사이트 본체(22×22m)
];

/** WALKABLE 여집합을 사막 성채 테마 솔리드 건물 박스로 병합 생성한다 */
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
    // 외곽 성벽은 8.5m, 내부 건물은 구역별로 높이와 사막 석재/벽돌 톤 구분
    if (cx < -42 || cx > 42 || cz < -44 || cz > 44) return { mat: 'wall', h: 8.5 };
    if (cx < -10) return { mat: 'concrete', h: 7.0 };
    if (cx > 14) return { mat: 'wall', h: 7.5 };
    return { mat: 'brick', h: 6.5 };
  };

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

/** 계단: 낮은 쪽 끝(start)에서 dir 방향으로 count단 올라간다 */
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
  return box(x, y, z, x + 1.6, y + 1.3, z + 1.6, 'crate');
}

function tallCrate(x: number, z: number, y = 0): MapBox {
  return box(x, y, z, x + 1.8, y + 2.4, z + 1.8, 'crate');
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

const ATTACK_SPAWNS = row([-8, -4, 0, 4, 8], 41, 0);
const DEFEND_SPAWNS = row([0, 3, 6, 9, 12], -39, Math.PI);

export const DUNEGATE_MAP: MapData = {
  id: 'dunegate',
  name: 'DUNEGATE',
  boxes: [
    // 바닥(사막 모래/석재)
    box(MIN_X, -0.5, MIN_Z, MAX_X, 0, MAX_Z, 'floor'),

    // 외곽·내부 솔리드 성채 벽
    ...buildSolidWalls(),

    // ── ★ 핵심 1: 미드 더블 도어 (z = -24, 관통 가능한 얇은 나무 문 2짝 + 중앙 1.6m 스나이퍼 틈)
    // 미드 폭은 x: -10..6 (16m). 좌·우 석재 문기둥 + 중앙 나무 문짝 2개(관통 thin=true)
    box(-10, 0, -25, -4.4, 6.5, -23.4, 'brick'),                 // 미드 도어 서쪽 기둥
    box(2.8, 0, -25, 6, 6.5, -23.4, 'brick'),                    // 미드 도어 동쪽 기둥
    box(-4.4, 3.6, -25, 2.8, 6.5, -23.4, 'brick'),               // 미드 도어 상인방(천장고 3.6m)
    box(-4.4, 0, -24.3, -1.6, 3.6, -24.05, 'plank', true),       // 미드 더블 도어 좌측 문짝(관통)
    box(0.0, 0, -24.3, 2.8, 3.6, -24.05, 'plank', true),         // 미드 더블 도어 우측 문짝(관통)
    // 중앙 틈: x = -1.6 .. 0.0 (폭 1.6m >= 1.0m, 공격 스폰에서 CT 미드 직선 저격 가능!)

    // ── ★ 핵심 2: A 숏 캣워크(2.4m 고가 통로 + 다리) & A 사이트(2.4m 고지대)
    // 미드 → A 숏 계단 (동쪽, x: 5.6..8, z: -4..0, 8단 × 0.3m = 2.4m)
    ...stairs('x', 5.6, 1, -4, 0, 8, 0.3, 0.3),
    box(8, 0, -24, 16, A_HIGH, 0, 'roof'),                       // A 숏 캣워크 본체(남쪽 지지부)
    // CT 스폰 위를 가로지르는 캣워크 다리(y: 2.1 ~ 2.4m, 아래 CT 스폰 통로 천장고 2.1m 확보!)
    box(8, 2.1, -30, 16, A_HIGH, -24, 'roof'),                   // A 숏 다리 상판(CT 스폰 위)
    box(16, 0, -34, 20, A_HIGH, -24, 'roof'),                    // A 숏 → A 사이트 연결 단상
    // A 사이트 고지대(x: 20..40, z: -40..-24, 높이 2.4m) + 2방향 램프 계단
    box(20, 0, -40, 40, A_HIGH, -24, 'roof'),                    // A 사이트 고지대 바닥
    ...stairs('z', -21.6, -1, 32, 40, 8, 0.3, 0.3),              // A 롱 → A 사이트 램프 계단
    ...stairs('z', -36.4, 1, 16, 20, 8, 0.3, 0.3),               // CT 스폰 → A 사이트 램프 계단

    // ── ★ 핵심 3: A 롱 도어 (실내 방 지붕 + 관통 나무 문짝)
    box(22, 4.2, 16, 34, 7.5, 30, 'wall'),                       // A 롱 도어 실내 방 지붕(천장고 4.2m)
    box(33.7, 0, 16, 34.0, 4.2, 18.2, 'plank', true),            // A 롱 더블 도어 북측 문짝(관통)
    box(33.7, 0, 20.0, 34.0, 4.2, 22.0, 'plank', true),          // A 롱 더블 도어 남측 문짝(관통, 중앙 1.8m 통로)

    // ── ★ 핵심 4: B 어퍼 터널 실내 지붕 + B 사이트 플랫폼 + B 더블 도어 & 윈도우
    box(-38, 4.0, -18, -26, 7.0, 16, 'concrete'),                // B 어퍼 터널 지붕(주변 7.0m 벽과 일체화)
    box(-26, 3.8, -12, -10, 7.0, -4, 'concrete'),                // B 로어 터널 지붕(천장고 3.8m)
    // B 사이트 북쪽 플랫폼(높이 1.2m, 4단 계단)
    box(-42, 0, -44, -26, B_PLAT, -38, 'roof'),                  // B 플랫폼 바닥
    ...stairs('z', -36.8, -1, -34, -28, 4, 0.3, 0.3),            // B 플랫폼 계단
    // B 더블 도어 & B 윈도우 벽 (x = -22, z: -36..-26)
    box(-22.4, 0, -36, -21.6, 7.0, -33.6, 'concrete'),           // B 도어 북쪽 기둥
    box(-22.4, 0, -31.8, -21.6, 7.0, -29.4, 'concrete'),         // B 도어-윈도우 사이 기둥(도어 통로 1.8m)
    box(-22.4, 3.4, -33.6, -21.6, 7.0, -31.8, 'concrete'),       // B 도어 상인방
    box(-22.4, 0, -29.4, -21.6, 1.0, -27.2, 'concrete'),         // ★ B 윈도우 낮은 턱(높이 1.0m, 점프·시야 교전)
    box(-22.4, 3.4, -29.4, -21.6, 7.0, -27.2, 'concrete'),       // B 윈도우 상인방(개구부 높이 2.4m)
    box(-22.4, 0, -27.2, -21.6, 7.0, -26.0, 'concrete'),         // B 윈도우 남쪽 기둥
    box(-21.9, 0, -33.6, -21.65, 3.4, -33.0, 'plank', true),     // B 도어 열린 나무 문짝(관통)

    // ── 전 구역 핵심 엄폐 구조물 (상자 · 더블 스택 · 롱 코너)
    // A 사이트(y = 2.4m 고지대 위)
    tallCrate(28, -33, A_HIGH),                                  // A 사이트 중앙 대형 상자
    crate(29.8, -33, A_HIGH),                                    // A 사이트 중앙 앞 낮은 상자(밀착)
    crate(38.4, -40, A_HIGH),                                    // A 구스(북동 코너) 상자
    crate(20, -40, A_HIGH),                                      // A 사이트 북서 엄폐 상자

    // A 롱 & A 롱 도어 앞
    tallCrate(32, -8),                                           // A 롱 중앙 2단 상자(벽 밀착)
    crate(40.4, 4),                                              // A 롱 동쪽 벽 상자
    crate(40.4, -18),                                            // A 롱 북쪽 코너 상자
    crate(22, 28.4),                                             // A 롱 도어 방 남서 코너 상자

    // 미드 · 탑 미드 · CT 미드
    tallCrate(-10, 12),                                          // 탑 미드 서쪽 2단 엄폐(X-box 역할)
    crate(-10, 2),                                               // 미드 서쪽 벽 상자
    crate(4.4, 14),                                              // 미드 동쪽 벽 상자
    crate(-12, -36),                                             // CT 미드 북서 상자
    crate(-4, -44),                                              // 수비 스폰 코너 상자

    // B 사이트 & B 터널
    tallCrate(-33, -31),                                         // B 사이트 중앙 더블 스택 상자
    crate(-31.2, -31),                                           // B 중앙 상자 앞 낮은 상자(밀착)
    crate(-42, -25),                                             // B 사이트 서쪽 벽 상자
    box(-42, 0, -44, -40.4, B_PLAT + 1.3, -42.4, 'crate'),       // B 플랫폼 북서 코너 상자
    crate(-38, 4),                                               // B 어퍼 터널 서쪽 엄폐 상자
    crate(-38, 28),                                              // B 외곽 진입 상자

    // 공격 스폰 코너 상자
    crate(-18, 42.4),
    crate(16.4, 42.4),
  ],
  ladders: [],
  spawns: ATTACK_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: ATTACK_SPAWNS, defend: DEFEND_SPAWNS },
    barriers: {
      attack: [
        box(-38, 0, 22, -26, 4, 22.2, 'metal'),                  // B 어퍼 터널 입구
        box(-10, 0, 22, 6, 4, 22.2, 'metal'),                    // 탑 미드 입구
        box(22, 0, 24, 34, 4, 24.2, 'metal'),                    // A 롱 도어 방 중앙
      ],
      defend: [
        box(-38, 0, -22, -26, 4, -21.8, 'metal'),                // B 사이트 터널 출구
        box(-10, 0, -22, 6, 4, -21.8, 'metal'),                  // 미드 더블 도어 앞
        box(8, A_HIGH, -14, 16, A_HIGH + 4, -13.8, 'metal'),     // A 숏 캣워크 중앙
        box(32, 0, -14, 42, 4, -13.8, 'metal'),                  // A 롱 상단
      ],
    },
    sites: [
      { id: 'A', zone: { min: [22, A_HIGH - 0.5, -39], max: [38, A_HIGH + 2.5, -26] }, plant: [26, A_HIGH, -32] },
      { id: 'B', zone: { min: [-40, -0.5, -37], max: [-25, 2.5, -25] }, plant: [-36, 0, -32] },
    ],
    lanes: { A: 'a_long_mid', B: 'b_tun_mid' },
    mid: 'mid_c',
    nav: {
      nodes: [
        // 공격 스폰 & 3갈래
        n('atk_spawn', 0, 0, 40),
        n('atk_w', -18, 0, 35),
        n('atk_e', 18, 0, 34),
        n('b_outside', -32, 0, 25),
        n('top_mid', -2, 0, 25),
        n('a_door_s', 28, 0, 33),
        n('a_door_in', 28, 0, 24),
        n('a_door_out', 36, 0, 18),

        // B 터널 · 로어 · B 사이트
        n('b_tun_s', -32, 0, 12),
        n('b_tun_mid', -32, 0, -8),
        n('b_lower', -16, 0, -8),
        n('b_tun_exit', -32, 0, -20),
        n('b_site_s', -32, 0, -26, 'B', face(-32, -26, -32, -20)),
        n('b_site_w', -37, 0, -32, 'B', face(-37, -32, -32, -20)),
        n('b_site_e', -26, 0, -32, 'B', face(-26, -32, -32, -20)),
        n('b_plat_bot', -31, 0, -35),
        n('b_plat', -31, B_PLAT, -41, 'B', face(-31, -41, -32, -20)),
        n('b_door_out', -16, 0, -32),

        // 미드 · CT 미드 · 수비 스폰
        n('mid_s', -2, 0, 14),
        n('mid_c', -2, 0, 0, 'mid', face(-2, 0, -2, 14)),
        n('mid_n', -2, 0, -14, 'mid', face(-2, -14, -2, 14)),
        n('mid_door_s', -1, 0, -22),
        n('mid_door_n', -1, 0, -27),
        n('ct_mid', -8, 0, -31),
        n('ct_bridge', 11, 0, -27),
        n('def_spawn', 5, 0, -37),

        // A 숏 캣워크 · A 롱 · A 사이트(2.4m)
        n('a_short_bot', 4, 0, -2),
        n('a_cat_s', 12, A_HIGH, -2, 'mid', face(12, -2, -2, 0)),
        n('a_cat_n', 12, A_HIGH, -27, 'A', face(12, -27, 26, -32)),
        n('a_site_w', 23, A_HIGH, -28, 'A', face(23, -28, 36, -20)),
        n('a_site_c', 26, A_HIGH, -32, 'A', face(26, -32, 36, -20)),
        n('a_site_n', 30, A_HIGH, -37, 'A', face(30, -37, 36, -20)),
        n('a_site_e', 35, A_HIGH, -33, 'A', face(35, -33, 36, -20)),
        n('a_site_ramp_top', 36, A_HIGH, -26),
        n('a_long_n', 36, 0, -19),
        n('a_long_mid', 37, 0, -4),
        n('a_long_s', 37, 0, 10),
        n('ct_ramp_bot', 18, 0, -37.5),
        n('ct_ramp_top', 18, A_HIGH, -32),
      ],
      links: [
        // 공격 스폰 & 3갈래
        ['atk_spawn', 'atk_w'],
        ['atk_spawn', 'top_mid'],
        ['atk_spawn', 'atk_e'],
        ['atk_w', 'b_outside'],
        ['b_outside', 'b_tun_s'],
        ['atk_e', 'a_door_s'],
        ['a_door_s', 'a_door_in'],
        ['a_door_in', 'a_door_out'],
        ['a_door_out', 'a_long_s'],

        // B 라인
        ['b_tun_s', 'b_tun_mid'],
        ['b_tun_mid', 'b_lower'],
        ['b_lower', 'mid_c'],
        ['b_lower', 'mid_n'],
        ['b_tun_mid', 'b_tun_exit'],
        ['b_tun_exit', 'b_site_s'],
        ['b_site_s', 'b_site_w'],
        ['b_site_s', 'b_site_e'],
        ['b_site_w', 'b_plat_bot'],
        ['b_site_e', 'b_plat_bot'],
        ['b_plat_bot', 'b_plat'],
        ['b_site_e', 'b_door_out'],
        ['b_door_out', 'ct_mid'],

        // 미드 · CT 미드 · 수비 스폰
        ['top_mid', 'mid_s'],
        ['mid_s', 'mid_c'],
        ['mid_c', 'mid_n'],
        ['mid_n', 'mid_door_s'],
        ['mid_door_s', 'mid_door_n'],
        ['mid_door_n', 'ct_mid'],
        ['mid_door_n', 'ct_bridge'],
        ['mid_door_n', 'def_spawn'],
        ['ct_mid', 'def_spawn'],
        ['ct_bridge', 'def_spawn'],
        ['ct_bridge', 'ct_ramp_bot'],
        ['def_spawn', 'ct_ramp_bot'],

        // A 숏 캣워크 · A 롱 · A 사이트
        ['mid_c', 'a_short_bot'],
        ['a_short_bot', 'a_cat_s'],
        ['a_cat_s', 'a_cat_n'],
        ['a_cat_n', 'a_site_w'],
        ['ct_ramp_bot', 'ct_ramp_top'],
        ['ct_ramp_top', 'a_site_w'],
        ['a_site_w', 'a_site_c'],
        ['a_site_c', 'a_site_n'],
        ['a_site_n', 'a_site_e'],
        ['a_site_e', 'a_site_ramp_top'],
        ['a_site_w', 'a_site_ramp_top'],
        ['a_site_ramp_top', 'a_long_n'],
        ['a_long_n', 'a_long_mid'],
        ['a_long_mid', 'a_long_s'],
      ],
    },
  },
};
