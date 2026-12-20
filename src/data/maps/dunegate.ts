/**
 * 네 번째 경기 맵 DUNEGATE(듄게이트), 92×96m.
 * 참고 탑뷰(Dust II) 1:1 실루엣·구역 비율에 맞춘 사막 성채 폭파 맵.
 * 공격 스폰은 남쪽(+Z), 수비 스폰은 북쪽(-Z).
 *
 * 핵심 랜드마크:
 * - T 스폰 좌측 하단 + Suicide 직선 저격로 + 중앙 블록 우회로 → 탑 미드
 * - 미드 더블 도어(관통 얇은 나무 문 2짝 + 중앙 스나이퍼 틈) → CT 미드
 * - CT 스폰 위를 가로지르는 A 숏 캣워크 다리(y=2.4m, 아래 천장고 2.1m) → A 사이트(2.4m)
 * - A 롱 도어 실내 방(관통 문짝) → 피트(Pit) · A 롱 → A 램프 계단 → A 사이트 & 구스
 * - B 어퍼 터널(실내 지붕, 남·북 좁은 목) · 로어 터널(미드 연결) → B 사이트 ↔ B 도어 & 윈도우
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

type Rect = readonly [number, number, number, number]; // [x0, z0, x1, z1]

/** 걸어다닐 수 있는 구역(참고 Dust II 탑뷰 1:1 실루엣, 2m 격자 정렬) */
const WALKABLE: readonly Rect[] = [
  // ── 남쪽 공격 스폰(T 스폰) · 좌측 언덕 · 아웃사이드 터널
  [-44, 34, 14, 44],        // T 스폰 하단 가로 광장(좌측 끝 ~ 우측 끝)
  [-44, 24, -18, 36],       // T 스폰 서쪽 넓은 마당
  [-42, 6, -24, 26],        // 아웃사이드 터널(Outside Tunnels)
  [-34, -2, -30, 8],        // 아웃사이드 → 어퍼 터널 남쪽 목

  // ── Suicide(직선 저격로) + 중앙 블록 우회로 + 탑 미드
  [-8, 12, -2, 36],         // Suicide 직선 저격 통로 (T 스폰 → 미드 더블 도어 직선 시야!)
  [8, 12, 16, 36],          // 중앙 블록 동쪽 우회로(T 램프)
  [-12, 6, 16, 14],         // 탑 미드(Top Mid) 광장

  // ── A 롱 도어 · 피트(Pit) · A 롱 · A 사이트 · 구스(Goose)
  [16, 10, 24, 28],         // A 롱 도어 남쪽 진입 통로
  [16, 0, 26, 14],          // A 롱 도어 방(실내)
  [16, -8, 44, 2],          // A 롱 도어 출구 → A 롱 하단 연결
  [34, 0, 44, 14],          // 피트(Pit, 남동쪽 파인 공간)
  [32, -34, 44, -6],        // A 롱 직선 교전로
  [16, -40, 42, -24],       // A 사이트 본체
  [26, -46, 40, -38],       // A 구스(Goose, 북동쪽 돌출부)

  // ── 미드 · X-Box · A 숏 캣워크 · CT 미드 · CT 스폰
  [-8, -22, 0, 12],         // 미드 본체(세로 중앙 통로)
  [0, -14, 16, -8],         // A 숏 캣워크 가로(미드 동쪽 → 캣워크)
  [10, -34, 16, -8],        // A 숏 캣워크 세로(CT 스폰 위 빗금 다리 → A 사이트!)
  [-24, -34, 18, -22],      // CT 미드 + CT 스폰(캣워크 다리 아래 통과!)
  [14, -30, 24, -22],       // CT 스폰 → A 사이트 램프 하단

  // ── B 어퍼 터널 · 로어 터널 · B 사이트 · B 도어/윈도우
  [-44, -12, -20, -2],      // B 어퍼 터널 본체(실내)
  [-22, -18, -8, -10],      // B 로어 터널(어퍼 터널 ↔ 미드)
  [-40, -20, -36, -10],     // B 어퍼 터널 → B 사이트 북쪽 목
  [-44, -42, -24, -18],     // B 사이트 본체
  [-44, -46, -36, -40],     // B 사이트 북서쪽 돌출부(B 백플랫)
];

/** WALKABLE 여집합을 사막 성채 솔리드 건물 박스로 병합 생성한다 */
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
    if (cx < -44 || cx > 44 || cz < -46 || cz > 44) return { mat: 'wall', h: 8.5 };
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

// 참고 이미지 녹색 박스 위치: T 스폰 좌측 하단, CT 스폰 북쪽 중앙 캣워크 다리 옆
const ATTACK_SPAWNS = row([-20, -16, -12, -8, -4], 40, 0);
const DEFEND_SPAWNS = row([3, 5, 7, 9, 11], -28, Math.PI);

export const DUNEGATE_MAP: MapData = {
  id: 'dunegate',
  name: 'DUNEGATE',
  boxes: [
    // 바닥(사막 모래/석재)
    box(MIN_X, -0.5, MIN_Z, MAX_X, 0, MAX_Z, 'floor'),

    // 참고 탑뷰 1:1 외곽·내부 솔리드 성채 벽
    ...buildSolidWalls(),

    // ── ★ 핵심 1: 미드 더블 도어 (z = -22, 관통 가능한 얇은 나무 문 2짝 + 중앙 1.6m 스나이퍼 틈)
    // 미드 폭 x: -8..0 (8m). Suicide(x:-8..-2)에서 북쪽으로 직선 저격 시야 확보!
    box(-8, 0, -22.8, -6.4, 6.5, -21.2, 'brick'),                // 미드 도어 서쪽 기둥
    box(-1.6, 0, -22.8, 0, 6.5, -21.2, 'brick'),                 // 미드 도어 동쪽 기둥
    box(-6.4, 3.6, -22.8, -1.6, 6.5, -21.2, 'brick'),            // 미드 도어 상인방(천장고 3.6m)
    box(-6.4, 0, -22.15, -4.8, 3.6, -21.9, 'plank', true),       // 미드 더블 도어 좌측 문짝(관통)
    box(-3.2, 0, -22.15, -1.6, 3.6, -21.9, 'plank', true),       // 미드 더블 도어 우측 문짝(관통)
    // 중앙 틈: x = -4.8 .. -3.2 (폭 1.6m >= 1.0m)

    // ── ★ 핵심 2: A 숏 캣워크(2.4m) + CT 스폰 위 다리(빗금 영역) + A 사이트(2.4m 고지대)
    // 미드 동쪽 → A 숏 계단 (x: 0..2.4, z: -14..-8, 8단 × 0.3m = 2.4m)
    ...stairs('x', 0, 1, -14, -8, 8, 0.3, 0.3),
    box(2.4, 0, -14, 16, A_HIGH, -8, 'roof'),                    // A 숏 캣워크 가로 본체
    box(10, 0, -22, 16, A_HIGH, -14, 'roof'),                    // A 숏 캣워크 세로 지지부
    // CT 스폰 위를 가로지르는 캣워크 다리(y: 2.1 ~ 2.4m, 아래 CT 스폰 천장고 2.1m!)
    box(10, 2.1, -34, 16, A_HIGH, -22, 'roof'),                  // ★ 캣워크 다리 상판(CT 스폰 위)
    // A 사이트 고지대(x: 16..42, z: -40..-30 + 북쪽 구스 -46..-38)
    box(16, 0, -40, 42, A_HIGH, -30, 'roof'),                    // A 사이트 고지대 바닥
    box(26, 0, -46, 40, A_HIGH, -40, 'roof'),                    // A 구스(Goose) 바닥
    // A 롱 → A 사이트 램프 계단 (z: -27.6..-30, x: 32..42)
    ...stairs('z', -27.6, -1, 32, 42, 8, 0.3, 0.3),
    // CT 스폰 → A 사이트 램프 계단 (z: -27.6..-30, x: 18..24)
    ...stairs('z', -27.6, -1, 18, 24, 8, 0.3, 0.3),

    // ── ★ 핵심 3: A 롱 도어 (실내 방 지붕 + 관통 나무 문짝 2짝)
    box(16, 4.2, 0, 26, 7.5, 14, 'wall'),                        // A 롱 도어 실내 방 지붕(천장고 4.2m)
    box(25.7, 0, -2.0, 26.0, 4.2, -0.8, 'plank', true),          // A 롱 도어 출구 북측 문짝(관통)
    box(25.7, 0, 1.0, 26.0, 4.2, 2.0, 'plank', true),            // A 롱 도어 출구 남측 문짝(관통, 중앙 1.8m 통로)

    // ── ★ 핵심 4: B 어퍼 터널 & 로어 터널 실내 지붕 + B 도어 & B 윈도우
    box(-44, 4.0, -12, -20, 7.0, -2, 'concrete'),                // B 어퍼 터널 지붕(주변 7.0m 벽과 일체화)
    box(-22, 3.8, -18, -8, 7.0, -10, 'concrete'),                // B 로어 터널 지붕(천장고 3.8m)
    // B 도어 & B 윈도우 벽 (x = -24, z: -34..-22)
    box(-24.4, 0, -34, -23.6, 7.0, -31.8, 'concrete'),           // B 윈도우 북쪽 기둥
    box(-24.4, 0, -31.8, -23.6, 1.0, -29.4, 'concrete'),         // ★ B 윈도우 낮은 턱(높이 1.0m, 점프·시야 교전)
    box(-24.4, 3.4, -31.8, -23.6, 7.0, -29.4, 'concrete'),       // B 윈도우 상인방
    box(-24.4, 0, -29.4, -23.6, 7.0, -26.8, 'concrete'),         // B 윈도우-도어 사이 기둥
    box(-24.4, 3.4, -26.8, -23.6, 7.0, -24.8, 'concrete'),       // B 도어 상인방(통로 폭 2.0m)
    box(-24.4, 0, -24.8, -23.6, 7.0, -22.0, 'concrete'),         // B 도어 남쪽 기둥
    box(-23.9, 0, -26.8, -23.65, 3.4, -26.2, 'plank', true),     // B 도어 열린 나무 문짝(관통)

    // ── 전 구역 핵심 엄폐 구조물
    // A 사이트(y = 2.4m 고지대 위)
    tallCrate(29, -35, A_HIGH),                                  // A 사이트 중앙 대형 상자
    crate(30.8, -35, A_HIGH),                                    // A 사이트 중앙 앞 낮은 상자(밀착)
    crate(38.4, -46, A_HIGH),                                    // A 구스 북동 코너 상자
    crate(16, -40, A_HIGH),                                      // A 사이트 북서 엄폐 상자

    // A 롱 · 피트 · A 롱 도어 앞
    tallCrate(32, -16),                                          // A 롱 서쪽 벽 2단 상자
    crate(42.4, -12),                                            // A 롱 동쪽 벽 상자
    crate(42.4, 12.4),                                           // 피트 남동 코너 상자
    crate(16, 12.4),                                             // A 롱 도어 방 남서 상자

    // 미드(X-Box) · 탑 미드 · CT 미드
    crate(-8, -8),                                               // X-Box 위치 엄폐 상자(미드 서쪽 벽 밀착)
    tallCrate(-12, 6),                                           // 탑 미드 서쪽 2단 상자
    crate(14.4, 14),                                             // T 램프 동쪽 벽 상자
    crate(-20, -34),                                             // CT 미드 북서 상자
    crate(0, -34),                                               // CT 스폰 북쪽 상자

    // B 사이트 & B 터널 & T 스폰
    tallCrate(-33, -34),                                         // B 사이트 중앙 더블 스택 상자
    crate(-31.2, -34),                                           // B 중앙 앞 낮은 상자(밀착)
    crate(-44, -24),                                             // B 사이트 서쪽 벽 상자
    crate(-44, -46),                                             // B 백플랫 북서 코너 상자
    crate(-44, -6),                                              // B 어퍼 터널 서쪽 상자
    crate(-42, 16),                                              // 아웃사이드 터널 서쪽 상자
    crate(-44, 42.4),                                            // T 스폰 남서 코너 상자
    crate(12.4, 42.4),                                           // T 스폰 남동 코너 상자
  ],
  ladders: [],
  spawns: ATTACK_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: ATTACK_SPAWNS, defend: DEFEND_SPAWNS },
    barriers: {
      attack: [
        box(-42, 0, 14, -24, 4, 14.2, 'metal'),                  // 아웃사이드 터널 북쪽
        box(-8, 0, 14, -2, 4, 14.2, 'metal'),                    // Suicide 북쪽 끝
        box(8, 0, 14, 16, 4, 14.2, 'metal'),                     // T 램프 북쪽 끝
        box(16, 0, 14, 24, 4, 14.2, 'metal'),                    // A 롱 도어 진입구
      ],
      defend: [
        box(-40, 0, -18, -36, 4, -17.8, 'metal'),                // B 사이트 터널 출구
        box(-8, 0, -18, 0, 4, -17.8, 'metal'),                   // 미드 더블 도어 앞
        box(10, A_HIGH, -16, 16, A_HIGH + 4, -15.8, 'metal'),    // A 숏 캣워크 중앙
        box(32, 0, -18, 44, 4, -17.8, 'metal'),                  // A 롱 상단
      ],
    },
    sites: [
      { id: 'A', zone: { min: [25, A_HIGH - 0.5, -39], max: [38, A_HIGH + 2.5, -31] }, plant: [27, A_HIGH, -35] },
      { id: 'B', zone: { min: [-38, -0.5, -40], max: [-26, 2.5, -30] }, plant: [-35, 0, -35] },
    ],
    lanes: { A: 'a_long_mid', B: 'b_upper_c' },
    mid: 'mid_c',
    nav: {
      nodes: [
        // T 스폰 & 3갈래
        n('atk_spawn', -12, 0, 39),
        n('atk_w', -32, 0, 34),
        n('atk_out_tun', -32, 0, 18),
        n('atk_tun_neck', -32, 0, 2),
        n('atk_suicide_s', -5, 0, 34),
        n('atk_suicide_n', -5, 0, 16),
        n('atk_ramp_s', 11, 0, 36),
        n('atk_ramp_n', 11, 0, 16),
        n('top_mid', -4, 0, 10),

        // A 롱 도어 · 피트 · A 롱
        n('a_door_s', 20, 0, 20),
        n('a_door_in', 21, 0, 0),
        n('a_door_out', 28, 0, 0),
        n('a_long_bot', 36, 0, -3),
        n('a_pit', 39, 0, 8),
        n('a_long_mid', 38, 0, -14),
        n('a_long_n', 37, 0, -25),

        // B 어퍼 터널 · 로어 터널 · B 사이트
        n('b_upper_c', -32, 0, -7),
        n('b_upper_w', -38, 0, -8),
        n('b_upper_e', -22, 0, -8),
        n('b_lower', -14, 0, -14),
        n('b_tun_exit', -38, 0, -20),
        n('b_site_s', -34, 0, -26, 'B', face(-34, -26, -38, -20)),
        n('b_site_w', -38, 0, -35, 'B', face(-38, -35, -38, -20)),
        n('b_site_n', -34, 0, -39, 'B', face(-34, -39, -38, -20)),
        n('b_site_e', -27, 0, -26, 'B', face(-27, -26, -38, -20)),
        n('b_door_out', -21, 0, -26),

        // 미드 · CT 미드 · CT 스폰
        n('mid_s', -4, 0, 2),
        n('mid_c', -4, 0, -11, 'mid', face(-4, -11, -4, 2)),
        n('mid_door_s', -4, 0, -20),
        n('mid_door_n', -4, 0, -26),
        n('ct_mid', -12, 0, -28),
        n('def_spawn', 6, 0, -28),
        n('ct_bridge', 13, 0, -27),
        n('ct_ramp_bot', 21, 0, -25),

        // A 숏 캣워크 · A 사이트(2.4m) · 구스
        n('a_short_bot', -1, 0, -11),
        n('a_cat_corner', 13, A_HIGH, -11, 'mid', face(13, -11, -4, -11)),
        n('a_cat_bridge', 13, A_HIGH, -32, 'A', face(13, -32, 27, -35)),
        n('a_site_w', 21, A_HIGH, -33, 'A', face(21, -33, 37, -25)),
        n('a_site_c', 27, A_HIGH, -35, 'A', face(27, -35, 37, -25)),
        n('a_site_n', 32, A_HIGH, -41, 'A', face(32, -41, 37, -25)),
        n('a_site_e', 37, A_HIGH, -35, 'A', face(37, -35, 37, -25)),
        n('a_site_ramp_top', 37, A_HIGH, -31),
      ],
      links: [
        // T 스폰 & 3갈래
        ['atk_spawn', 'atk_w'],
        ['atk_spawn', 'atk_suicide_s'],
        ['atk_spawn', 'atk_ramp_s'],
        ['atk_w', 'atk_out_tun'],
        ['atk_out_tun', 'atk_tun_neck'],
        ['atk_tun_neck', 'b_upper_c'],
        ['atk_suicide_s', 'atk_suicide_n'],
        ['atk_suicide_n', 'top_mid'],
        ['atk_ramp_s', 'atk_ramp_n'],
        ['atk_ramp_n', 'top_mid'],
        ['atk_ramp_n', 'a_door_s'],
        ['a_door_s', 'a_door_in'],
        ['a_door_in', 'a_door_out'],
        ['a_door_out', 'a_long_bot'],
        ['a_long_bot', 'a_pit'],
        ['a_long_bot', 'a_long_mid'],
        ['a_long_mid', 'a_long_n'],

        // B 라인
        ['b_upper_c', 'b_upper_w'],
        ['b_upper_c', 'b_upper_e'],
        ['b_upper_e', 'b_lower'],
        ['b_lower', 'mid_c'],
        ['b_upper_w', 'b_tun_exit'],
        ['b_tun_exit', 'b_site_s'],
        ['b_site_s', 'b_site_w'],
        ['b_site_s', 'b_site_e'],
        ['b_site_w', 'b_site_n'],
        ['b_site_e', 'b_door_out'],
        ['b_door_out', 'ct_mid'],

        // 미드 · CT 미드 · CT 스폰
        ['top_mid', 'mid_s'],
        ['mid_s', 'mid_c'],
        ['mid_c', 'mid_door_s'],
        ['mid_door_s', 'mid_door_n'],
        ['mid_door_n', 'ct_mid'],
        ['mid_door_n', 'def_spawn'],
        ['ct_mid', 'def_spawn'],
        ['def_spawn', 'ct_bridge'],
        ['ct_bridge', 'ct_ramp_bot'],

        // A 숏 캣워크 · A 사이트
        ['mid_c', 'a_short_bot'],
        ['a_short_bot', 'a_cat_corner'],
        ['a_cat_corner', 'a_cat_bridge'],
        ['a_cat_bridge', 'a_site_w'],
        ['ct_ramp_bot', 'a_site_w'],
        ['a_site_w', 'a_site_c'],
        ['a_site_c', 'a_site_n'],
        ['a_site_n', 'a_site_e'],
        ['a_site_e', 'a_site_ramp_top'],
        ['a_site_w', 'a_site_ramp_top'],
        ['a_site_ramp_top', 'a_long_n'],
      ],
    },
  },
};
