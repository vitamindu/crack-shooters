/**
 * 네 번째 경기 맵 DUNEGATE(듄게이트), 92×96m.
 * 참고 Dust II 탑뷰 1:1 실루엣 + 사용자 피드백 반영(d8-e8 벽 차단, f8→e8 우회 개방,
 * 미드 더블 도어 전 완만한 내리막길 1.8m→0m, B 로어 터널 좁은 통로 연결).
 * 공격 스폰은 남쪽(+Z, 고도 1.8m), 수비 스폰은 북쪽(-Z, 고도 0m).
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
/** 남쪽(T 스폰·탑 미드·아웃사이드·A 롱 도어) 고도(6단 × 0.3m = 1.8m → 미드 내리막길로 0m 연결) */
const T_HIGH = 1.8;

type Rect = readonly [number, number, number, number]; // [x0, z0, x1, z1]

/** 걸어다닐 수 있는 구역(2m 격자 정렬) */
const WALKABLE: readonly Rect[] = [
  // ── 남쪽 공격 스폰(T 스폰) · 좌측 언덕 · 아웃사이드 터널 (고도 1.8m)
  [-44, 34, 14, 44],        // T 스폰 하단 가로 광장
  [-44, 24, -18, 36],       // T 스폰 서쪽 넓은 마당
  [-42, 6, -24, 26],        // 아웃사이드 터널(Outside Tunnels)
  [-34, -2, -30, 8],        // 아웃사이드 → 어퍼 터널 남쪽 목(내리막 계단)

  // ── Suicide(하단 E8 벽 차단 + E7~F7 가로 통로로 T 램프와 연결) + 동쪽 T 램프 → 탑 미드
  [-8, 12, -2, 28],         // Suicide 통로(하단 z:28..34는 벽으로 차단)
  [-2, 22, 8, 28],          // ★ E7~F7 가로 통로(T 램프 ↔ Suicide 연결)
  [8, 12, 16, 36],          // 동쪽 T 램프(f8)
  [-12, 6, 16, 14],         // 탑 미드(Top Mid) 광장

  // ── A 롱 도어 · A 롱 · A 사이트 · 구스(Goose) (남동쪽 피트는 벽으로 차단)
  [16, 10, 24, 28],         // A 롱 도어 남쪽 진입 통로
  [16, 0, 26, 14],          // A 롱 도어 방(실내, 1.8m)
  [16, -8, 44, 2],          // A 롱 도어 출구(내리막) → A 롱 하단 연결
  [32, -34, 44, -6],        // A 롱 직선 교전로
  [16, -40, 42, -24],       // A 사이트 본체
  [26, -46, 40, -38],       // A 구스(Goose, 북동쪽 돌출부)

  // ── 미드(내리막길 → 더블 도어) · A 숏 캣워크 · G3~G4 L자 우회 · CT 미드 · CT 스폰
  [-8, -22, 0, 12],         // 미드 본체(z: 2..-5.2 완만한 내리막길 1.8m→0m)
  [0, -14, 16, -8],         // A 숏 캣워크 가로(미드 동쪽 → 캣워크)
  [10, -18, 16, -8],        // A 숏 캣워크 세로(F3 z:-22..-18은 벽으로 차단)
  [16, -18, 24, -14],       // ★ G4~G3 가로 통로(A 숏 → 동쪽 내리막 계단)
  [20, -22, 24, -14],       // ★ G3 세로 통로(→ CT 스폰 / A 램프 하단 연결)
  [-24, -34, 18, -22],      // CT 미드 + CT 스폰(캣워크 다리 아래 통과!)
  [14, -30, 24, -22],       // CT 스폰 → A 사이트 램프 하단

  // ── B 어퍼 터널 · B 로어 좁은 통로 · B 사이트 · B 도어/윈도우
  [-44, -12, -20, -2],      // B 어퍼 터널 본체(실내)
  [-20, -12, -16, -6],      // ★ C4~D4 코너 확장(B 어퍼 터널 동쪽 ↔ B 로어 남쪽)
  [-22, -16, -8, -12],      // ★ B 로어 좁은 통로(폭 4m, B 메인/어퍼 터널 ↔ 미드 연결)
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
    if (cx < -44 || cx > 44 || cz < -46 || cz > 44) return { mat: 'wall', h: 9.0 };
    if (cx < -10) return { mat: 'concrete', h: 7.5 };
    if (cx > 14) return { mat: 'wall', h: 8.0 };
    return { mat: 'brick', h: 7.5 };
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

/** 바닥부터 채우는 상자(고지대 위에서도 바닥과 틈/낮은 천장이 생기지 않도록 y=0부터 채움) */
function crate(x: number, z: number, base = 0): MapBox {
  return box(x, 0, z, x + 1.6, base + 1.3, z + 1.6, 'crate');
}

function tallCrate(x: number, z: number, base = 0): MapBox {
  return box(x, 0, z, x + 1.8, base + 2.4, z + 1.8, 'crate');
}

function n(id: string, x: number, y: number, z: number, area?: SiteId | 'mid', yaw = 0): NavNode {
  return area ? { id, pos: [x, y, z], hold: { area, yaw } } : { id, pos: [x, y, z] };
}

function face(x0: number, z0: number, x1: number, z1: number): number {
  return Math.atan2(-(x1 - x0), -(z1 - z0));
}

function row(xs: number[], z: number, yaw: number, y = 0): Spawn[] {
  return xs.map((x) => ({ pos: [x, y, z] as const, yaw }));
}

const ATTACK_SPAWNS = row([-20, -16, -12, -8, -4], 40, 0, T_HIGH);
const DEFEND_SPAWNS = row([3, 5, 7, 9, 11], -28, Math.PI, 0);

export const DUNEGATE_MAP: MapData = {
  id: 'dunegate',
  name: 'DUNEGATE',
  boxes: [
    // 바닥(북쪽·미드 하단 0m)
    box(MIN_X, -0.5, MIN_Z, MAX_X, 0, MAX_Z, 'floor'),

    // 외곽·내부 솔리드 성채 벽
    ...buildSolidWalls(),

    // ── ★ 남쪽 T 측 완만한 고지대 바닥 (y = 1.8m) + 3곳 완만한 내리막길(1.8m → 0m)
    box(-44, 0, 6, 26, T_HIGH, 44, 'floor'),                     // T 스폰·아웃사이드·f8~e8·탑 미드·A 롱 도어 남쪽(1.8m)
    box(16, 0, -2, 26, T_HIGH, 6, 'floor'),                      // A 롱 도어 방 바닥(1.8m)
    box(-8, 0, 2, 0, T_HIGH, 6, 'floor'),                        // 탑 미드 → 미드 능선 연결(1.8m)

    // ★ 핵심: 미드 더블 도어 전 완만한 내리막길 (z: 2 → -5.2, 6단×0.3m×1.2m = 총 7.2m)
    // 탑 미드(y=1.8m)에서 능선에 가려져 더블 도어 너머 CT 쪽 직선 저격 불가!
    ...stairs('z', -5.2, 1, -8, 0, 6, 0.3, 1.2),                 // 미드 내리막길(1.8m → 0m)
    ...stairs('z', 0, 1, -34, -30, 6, 0.3, 1.0),                 // 아웃사이드 → B 어퍼 터널 내리막길(1.8m → 0m)
    ...stairs('x', 32, -1, -2, 2, 6, 0.3, 1.0),                  // A 롱 도어 출구 → A 롱 내리막길(1.8m → 0m)

    // ── ★ 핵심 1: 미드 더블 도어 (z = -22, 관통 가능한 얇은 나무 문 2짝 + 중앙 1.6m 틈)
    box(-8, 0, -22.8, -6.4, 7.5, -21.2, 'brick'),                // 미드 도어 서쪽 기둥
    box(-1.6, 0, -22.8, 0, 7.5, -21.2, 'brick'),                 // 미드 도어 동쪽 기둥
    box(-6.4, 3.4, -22.8, -1.6, 7.5, -21.2, 'brick'),            // 미드 도어 상인방(천장고 3.4m)
    box(-6.4, 0, -22.15, -4.8, 3.4, -21.9, 'plank', true),       // 미드 더블 도어 좌측 문짝(관통)
    box(-3.2, 0, -22.15, -1.6, 3.4, -21.9, 'plank', true),       // 미드 더블 도어 우측 문짝(관통)

    // ── ★ 핵심 2: A 숏 캣워크(2.4m) + G4~G3 내리막 계단 + CT 스폰 위 발코니 + A 사이트(2.4m 고지대)
    ...stairs('x', 0, 1, -14, -8, 8, 0.3, 0.3),                  // 미드 동쪽 → A 숏 계단
    box(2.4, 0, -14, 16, A_HIGH, -8, 'roof'),                    // A 숏 캣워크 가로 본체
    box(10, 0, -18, 16, A_HIGH, -14, 'roof'),                    // A 숏 캣워크 세로 지지부(F3 z:-22..-18 벽 차단)
    box(16, 0, -18, 17.6, A_HIGH, -14, 'roof'),                  // G4 가로 통로 상단(2.4m)
    ...stairs('x', 20.0, -1, -18, -14, 8, 0.3, 0.3),             // ★ G4~G3 내리막 계단(2.4m → 0m)
    box(10, 2.1, -34, 16, A_HIGH, -22, 'roof'),                  // CT 스폰 위 발코니 상판(천장고 2.1m)
    box(16, 0, -40, 42, A_HIGH, -30, 'roof'),                    // A 사이트 고지대 바닥
    box(26, 0, -46, 40, A_HIGH, -40, 'roof'),                    // A 구스(Goose) 바닥
    ...stairs('z', -27.6, -1, 32, 42, 8, 0.3, 0.3),              // A 롱 → A 사이트 램프 계단
    ...stairs('z', -27.6, -1, 18, 24, 8, 0.3, 0.3),              // CT 스폰 → A 사이트 램프 계단

    // ── ★ 핵심 3: A 롱 도어 (실내 방 지붕을 북쪽 벽 z=-8까지 연장, 출구 나무 판자 삭제)
    box(16, 5.4, -8, 26, 8.0, 14, 'wall'),                       // A 롱 도어 실내 방 지붕(z: -8..14)

    // ── ★ 핵심 4: B 어퍼 터널 & B 로어 좁은 통로 지붕(y=4.0..7.5m) + B 도어 & B 윈도우
    box(-44, 4.0, -12, -20, 7.5, -2, 'concrete'),                // B 어퍼 터널 지붕(천장고 4.0m)
    box(-20, 4.0, -12, -16, 7.5, -6, 'concrete'),                // ★ C4~D4 코너 지붕(천장고 4.0m)
    box(-22, 4.0, -16, -8, 7.5, -12, 'concrete'),                // ★ B 로어 좁은 통로 지붕(천장고 4.0m, 탑뷰 반투명 표시)
    box(-24.4, 0, -34, -23.6, 7.5, -31.8, 'concrete'),           // B 윈도우 북쪽 기둥
    box(-24.4, 0, -31.8, -23.6, 1.0, -29.4, 'concrete'),         // B 윈도우 낮은 턱(높이 1.0m)
    box(-24.4, 3.4, -31.8, -23.6, 7.5, -29.4, 'concrete'),       // B 윈도우 상인방
    box(-24.4, 0, -29.4, -23.6, 7.5, -26.8, 'concrete'),         // B 윈도우-도어 사이 기둥
    box(-24.4, 3.4, -26.8, -23.6, 7.5, -24.8, 'concrete'),       // B 도어 상인방(통로 폭 2.0m)
    box(-24.4, 0, -24.8, -23.6, 7.5, -22.0, 'concrete'),         // B 도어 남쪽 기둥
    box(-23.9, 0, -26.8, -23.65, 3.4, -26.2, 'plank', true),     // B 도어 열린 나무 문짝(관통)

    // ── 전 구역 핵심 엄폐 구조물
    // A 사이트(y = 2.4m 고지대 위)
    tallCrate(29, -35, A_HIGH),
    crate(30.8, -35, A_HIGH),
    crate(38.4, -46, A_HIGH),
    crate(16, -40, A_HIGH),

    // A 롱 · A 롱 도어 방
    tallCrate(32, -16),
    crate(42.4, -12),
    crate(16, 12.4, T_HIGH),

    // 미드(X-Box) · 탑 미드 · CT 미드
    crate(-8, -8),                                               // X-Box 위치 엄폐 상자(미드 하단 0m)
    tallCrate(-12, 6, T_HIGH),                                   // 탑 미드 서쪽 2단 상자(1.8m)
    crate(14.4, 14, T_HIGH),                                     // T 램프 동쪽 상자(1.8m)
    crate(-20, -34),
    crate(0, -34),

    // B 사이트 & B 터널 & T 스폰
    tallCrate(-33, -34),
    crate(-31.2, -34),
    crate(-44, -24),
    crate(-44, -46),
    crate(-44, -6),
    crate(-42, 16, T_HIGH),
    crate(-44, 42.4, T_HIGH),
    crate(12.4, 42.4, T_HIGH),
  ],
  ladders: [],
  spawns: ATTACK_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: ATTACK_SPAWNS, defend: DEFEND_SPAWNS },
    barriers: {
      attack: [
        box(-42, T_HIGH, 14, -24, T_HIGH + 4, 14.2, 'metal'),    // 아웃사이드 터널 북쪽
        box(-8, T_HIGH, 14, -2, T_HIGH + 4, 14.2, 'metal'),      // Suicide 북쪽 끝
        box(8, T_HIGH, 14, 16, T_HIGH + 4, 14.2, 'metal'),       // T 램프 북쪽 끝
        box(16, T_HIGH, 14, 24, T_HIGH + 4, 14.2, 'metal'),      // A 롱 도어 진입구
      ],
      defend: [
        box(-40, 0, -18, -36, 4, -17.8, 'metal'),                // B 사이트 터널 출구
        box(-8, 0, -18, 0, 4, -17.8, 'metal'),                   // 미드 더블 도어 앞
        box(10, A_HIGH, -14, 16, A_HIGH + 4, -13.8, 'metal'),    // A 숏 캣워크 진입구(G4 우회 직전)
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
        // T 스폰 & 3갈래 (고도 1.8m)
        n('atk_spawn', -12, T_HIGH, 39),
        n('atk_w', -32, T_HIGH, 34),
        n('atk_out_tun', -32, T_HIGH, 18),
        n('atk_tun_top', -32, T_HIGH, 7),
        n('atk_ramp_s', 11, T_HIGH, 36),
        n('atk_ramp_m', 11, T_HIGH, 25),
        n('atk_cross', 3, T_HIGH, 25),
        n('atk_suicide_m', -5, T_HIGH, 25),
        n('atk_suicide_n', -5, T_HIGH, 16),
        n('atk_ramp_n', 11, T_HIGH, 11),
        n('top_mid', -4, T_HIGH, 10),
        n('mid_slope_top', -4, T_HIGH, 3),

        // A 롱 도어(1.8m) · 내리막 → A 롱(0m)
        n('a_door_s', 20, T_HIGH, 20),
        n('a_door_in', 21, T_HIGH, 0),
        n('a_door_out', 33, 0, 0),
        n('a_long_bot', 36, 0, -4),
        n('a_long_mid', 38, 0, -14),
        n('a_long_n', 37, 0, -25),

        // B 어퍼 터널 · B 로어 좁은 통로 · B 사이트 (0m)
        n('b_tun_bot', -32, 0, -1),
        n('b_upper_c', -32, 0, -7),
        n('b_upper_w', -38, 0, -8),
        n('b_upper_e', -18, 0, -8),
        n('b_lower_w', -18, 0, -14),
        n('b_lower', -13, 0, -14),
        n('b_tun_exit', -38, 0, -20),
        n('b_site_s', -34, 0, -26, 'B', face(-34, -26, -38, -20)),
        n('b_site_w', -38, 0, -35, 'B', face(-38, -35, -38, -20)),
        n('b_site_n', -34, 0, -39, 'B', face(-34, -39, -38, -20)),
        n('b_site_e', -27, 0, -26, 'B', face(-27, -26, -38, -20)),
        n('b_door_out', -21, 0, -26),

        // 미드 하단(0m) · CT 미드 · CT 스폰
        n('mid_slope_bot', -4, 0, -6),
        n('mid_c', -4, 0, -14, 'mid', face(-4, -14, -4, -6)),
        n('mid_door_s', -4, 0, -20),
        n('mid_door_n', -4, 0, -26),
        n('ct_mid', -12, 0, -28),
        n('def_spawn', 6, 0, -28),
        n('ct_bridge', 13, 0, -27),
        n('ct_ramp_bot', 21, 0, -25),

        // A 숏 캣워크 · G4~G3 L자 우회 · A 사이트(2.4m) · 구스
        n('a_short_bot', -1, 0, -11),
        n('a_cat_corner', 13, A_HIGH, -11, 'mid', face(13, -11, -4, -11)),
        n('a_cat_turn', 13, A_HIGH, -16),
        n('a_cat_g3_bot', 22, 0, -16),
        n('a_cat_g3_top', 22, 0, -23),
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
        ['atk_spawn', 'atk_ramp_s'],
        ['atk_w', 'atk_out_tun'],
        ['atk_out_tun', 'atk_tun_top'],
        ['atk_tun_top', 'b_tun_bot'],
        ['b_tun_bot', 'b_upper_c'],
        ['atk_ramp_s', 'atk_ramp_m'],
        ['atk_ramp_m', 'atk_cross'],
        ['atk_cross', 'atk_suicide_m'],
        ['atk_suicide_m', 'atk_suicide_n'],
        ['atk_suicide_n', 'top_mid'],
        ['atk_ramp_m', 'atk_ramp_n'],
        ['atk_ramp_n', 'top_mid'],
        ['atk_ramp_n', 'a_door_s'],
        ['a_door_s', 'a_door_in'],
        ['a_door_in', 'a_door_out'],
        ['a_door_out', 'a_long_bot'],
        ['a_long_bot', 'a_long_mid'],
        ['a_long_mid', 'a_long_n'],

        // B 라인 & B 로어 좁은 통로
        ['b_upper_c', 'b_upper_w'],
        ['b_upper_c', 'b_upper_e'],
        ['b_upper_e', 'b_lower_w'],
        ['b_lower_w', 'b_lower'],
        ['b_lower', 'mid_c'],
        ['b_upper_w', 'b_tun_exit'],
        ['b_tun_exit', 'b_site_s'],
        ['b_site_s', 'b_site_w'],
        ['b_site_s', 'b_site_e'],
        ['b_site_w', 'b_site_n'],
        ['b_site_e', 'b_door_out'],
        ['b_door_out', 'ct_mid'],

        // 미드(완만한 내리막길) · CT 미드 · CT 스폰
        ['top_mid', 'mid_slope_top'],
        ['mid_slope_top', 'mid_slope_bot'],
        ['mid_slope_bot', 'mid_c'],
        ['mid_c', 'mid_door_s'],
        ['mid_door_s', 'mid_door_n'],
        ['mid_door_n', 'ct_mid'],
        ['mid_door_n', 'def_spawn'],
        ['ct_mid', 'def_spawn'],
        ['def_spawn', 'ct_bridge'],
        ['ct_bridge', 'ct_ramp_bot'],

        // A 숏 캣워크 · G4~G3 L자 우회 · A 사이트
        ['mid_c', 'a_short_bot'],
        ['a_short_bot', 'a_cat_corner'],
        ['a_cat_corner', 'a_cat_turn'],
        ['a_cat_turn', 'a_cat_g3_bot'],
        ['a_cat_g3_bot', 'a_cat_g3_top'],
        ['a_cat_g3_top', 'ct_ramp_bot'],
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
