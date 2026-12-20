/**
 * 세 번째 경기 맵 SHADE(셰이드), 약 76×64m.
 * 수직 고저차(2층 A·B 타워/래프터)와 좁은 중앙(미드 메일·미드 벤트)이 핵심인 도심 폭파 맵.
 * 좌측(서쪽)은 세이지 그린 구도심 상가와 B 지점, 중앙은 코랄 핑크 고층 빌딩 랜드마크,
 * 우측(동쪽)은 화이트 미래형 모던 타워와 A 지점으로 대비를 이룬다.
 * 공격 스폰은 남쪽(+Z), 수비 스폰은 북쪽(-Z).
 *
 *   북(-Z)  B 뒷공간 ─ B 골목 ──── [수비 스폰] ──── A 스크린 ─ A 뒷공간
 *           [ B 지점 ] [B 타워 2층] [코랄 빌딩] [A 타워 2층] [ A 지점 ]
 *           B 차고    │ 세이지 상가 │ 미드 상단 │  A 램프   │ A 메인
 *           B 로비    ── B 링크 ──  미드 하단  ── A 하수구 ── A 로비
 *   남(+Z)                        [공격 스폰]
 *
 * 좌표: 미터, y 위. 박스는 땅(y=0)부터 쌓은 솔리드 덩어리만 사용해 낮은 천장이 생기지 않게 한다.
 */
import { box, type MapBox, type MapData, type NavNode, type SiteId, type Spawn } from '../../game/map';

const WALL_H = 10;
/** 2층 타워·래프터 높이(8단 × 0.3m = 2.4m, 수평 길이 2.8m) */
const TOWER_H = 2.4;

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

/** 1.4m 상자(낮은 엄폐) */
function crate(x: number, z: number): MapBox {
  return box(x, 0, z, x + 1.4, 1.3, z + 1.4, 'crate');
}

/** 웨이포인트. area가 있으면 수비가 지키는 자리이고 yaw 방향을 본다 */
function n(id: string, x: number, y: number, z: number, area?: SiteId | 'mid', yaw = 0): NavNode {
  return area ? { id, pos: [x, y, z], hold: { area, yaw } } : { id, pos: [x, y, z] };
}

/** (x0, z0)에서 (x1, z1)을 보는 yaw */
function face(x0: number, z0: number, x1: number, z1: number): number {
  return Math.atan2(-(x1 - x0), -(z1 - z0));
}

function row(xs: number[], z: number, yaw: number): Spawn[] {
  return xs.map((x) => ({ pos: [x, 0, z] as const, yaw }));
}

const ATTACK_SPAWNS = row([-4, -2, 0, 2, 4], 28, 0);
const DEFEND_SPAWNS = row([-4, -2, 0, 2, 4], -28, Math.PI);

export const SHADE_MAP: MapData = {
  id: 'shade',
  name: 'SHADE',
  boxes: [
    // 바닥과 외벽
    box(-38, -0.5, -32, 38, 0, 32, 'shadeRoad'),
    box(-38.5, 0, -32.5, 38.5, WALL_H, -32, 'concrete'),
    box(-38.5, 0, 32, 38.5, WALL_H, 32.5, 'concrete'),
    box(-38.5, 0, -32, -38, WALL_H, 32, 'shadeSage'),
    box(38, 0, -32, 38.5, WALL_H, 32, 'shadeTower'),

    // ── 핵심 구역 분리 건물 블록
    // 북중앙 코랄 핑크 고층 빌딩(상징 랜드마크)
    box(-10, 0, -24, 10, 12, -13, 'shadeCoral'),
    // 서쪽 구도심 세이지 상가 블록(B 차고 ↔ 미드 분리)
    box(-26, 0, -8, -14, 7.5, 12, 'shadeSage'),
    // B 차고 남서쪽 돌출 벽(차고 진입로 폭 6m 확보: x -32..-26)
    box(-38, 0, -10, -32, 7.5, -4, 'shadeSage'),
    // 동쪽 미래형 화이트 타워 블록(미드 ↔ A 램프 ↔ A 메인 분리)
    box(6, 0, -4, 12, 8.5, 12, 'shadeTower'),
    box(20, 0, -4, 26, 8.5, 12, 'shadeTower'),
    // 남서·남동 외곽 로비 블록(공격 스폰 양옆)
    box(-38, 0, 22, -20, 7, 32, 'shadeSage'),
    box(20, 0, 22, 38, 7, 32, 'shadeTower'),
    // A 하수구 남쪽 벽(A 하수구 통로 z: 12..18 확보)
    box(10, 0, 18, 22, 6, 22, 'concrete'),

    // ── B 타워 · B 래프터 (2층 2.4m) + 계단 3곳(북쪽 B 계단, 동쪽 미드 메일, 서쪽 B 지점)
    box(-22, 0, -20, -14, TOWER_H, -8, 'roof'),
    ...stairs('z', -22.8, 1, -18, -14, 8, 0.3, 0.35),
    ...stairs('x', -11.2, -1, -13, -9, 8, 0.3, 0.35),
    ...stairs('x', -24.8, 1, -14, -11, 8, 0.3, 0.35),

    // ── A 타워 · A 래프터 (2층 2.4m) + 계단 3곳(북쪽 A 스크린, 서쪽 미드 벤트, 남쪽 A 램프)
    box(12, 0, -20, 22, TOWER_H, -10, 'roof'),
    ...stairs('z', -22.8, 1, 14, 18, 8, 0.3, 0.35),
    ...stairs('x', 9.2, 1, -13, -10, 8, 0.3, 0.35),
    ...stairs('z', -7.2, -1, 14, 18, 8, 0.3, 0.35),

    // ── B 지점 & B 차고 엄폐물
    box(-32, 0, -19, -28, 2.6, -15, 'shadeSage'),
    crate(-36, -23),
    crate(-31, 2),

    // ── A 지점 & A 메인 엄폐물
    box(29, 0, -18, 33, 2.6, -14, 'shadeTower'),
    crate(25, -11),
    crate(31, 2),

    // ── 미드 엄폐물
    crate(-6, 6),
    box(-4, 0, -6, -1.5, 1.5, -4, 'concrete'),
  ],
  ladders: [],
  spawns: ATTACK_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: ATTACK_SPAWNS, defend: DEFEND_SPAWNS },
    barriers: {
      attack: [
        box(-38, 0, 12, -26, 4, 12.2, 'metal'),
        box(-14, 0, 12, 6, 4, 12.2, 'metal'),
        box(12, 0, 12, 38, 4, 12.2, 'metal'),
      ],
      defend: [
        box(-32, 0, -10, -26, 4, -9.8, 'metal'),
        box(-14, 0, -13, -10, 4, -12.8, 'metal'),
        box(6, 0, -13, 12, 4, -12.8, 'metal'),
        box(26, 0, -8, 38, 4, -7.8, 'metal'),
      ],
    },
    sites: [
      { id: 'A', zone: { min: [23, -0.5, -23], max: [37, 2.5, -9] }, plant: [27, 0, -16] },
      { id: 'B', zone: { min: [-37, -0.5, -23], max: [-24, 2.5, -11] }, plant: [-30, 0, -13] },
    ],
    lanes: { A: 'a_main', B: 'b_garage' },
    mid: 'mid_top',
    nav: {
      nodes: [
        // 공격 스폰 & 로비
        n('atk_spawn', 0, 0, 27),
        n('b_lobby', -28, 0, 17),
        n('b_link', -14, 0, 17),
        n('mid_bot', -2, 0, 15),
        n('a_sewer', 16, 0, 15),
        n('a_lobby', 30, 0, 17),

        // B 라인 (차고 → B 지점 → B 뒷공간 → B 골목)
        n('b_garage', -34, 0, 2),
        n('b_choke', -29, 0, -7),
        n('b_site_s', -30, 0, -13, 'B', face(-30, -13, -29, -7)),
        n('b_site_w', -35, 0, -17, 'B', face(-35, -17, -29, -7)),
        n('b_site_e', -26, 0, -17, 'B', face(-26, -17, -29, -7)),
        n('b_back', -30, 0, -27),
        n('b_alley', -16, 0, -27),

        // B 타워(2층 2.4m) & 계단 입구
        n('b_stairs_bot', -16, 0, -24),
        n('b_tower_n', -16, TOWER_H, -17, 'B', face(-16, -17, -30, -13)),
        n('b_tower_s', -16, TOWER_H, -11, 'mid', face(-16, -11, -2, -9)),
        n('b_rafter_w', -20, TOWER_H, -12.5, 'B', face(-20, -12.5, -30, -13)),
        n('b_site_ramp', -26, 0, -12.5),

        // 미드 (하단 → 상단 → 메일/벤트)
        n('mid_center', 0, 0, 3),
        n('mid_top', 0, 0, -9, 'mid', face(0, -9, 0, 3)),
        n('mid_mail', -9.5, 0, -11),
        n('mid_vent', 7.5, 0, -11.5),

        // A 타워(2층 2.4m) & A 램프
        n('a_ramp_bot', 16, 0, 3),
        n('a_ramp_mid', 16, 0, -5),
        n('a_tower_s', 16, TOWER_H, -11.5, 'A', face(16, -11.5, 29, -12)),
        n('a_tower_n', 16, TOWER_H, -18, 'A', face(16, -18, 29, -12)),
        n('a_stairs_bot', 16, 0, -24),

        // A 라인 (A 메인 → A 지점 → A 뒷공간 → A 스크린)
        n('a_main', 34, 0, 2),
        n('a_choke', 32, 0, -6),
        n('a_site_w', 27, 0, -16, 'A', face(27, -16, 32, -6)),
        n('a_site_s', 31, 0, -11, 'A', face(31, -11, 32, -6)),
        n('a_site_e', 35, 0, -16, 'A', face(35, -16, 32, -6)),
        n('a_back', 31, 0, -27),
        n('a_screens', 16, 0, -27),

        // 수비 스폰
        n('def_spawn', 0, 0, -28),
      ],
      links: [
        // 공격 스폰 & 로비 연결
        ['atk_spawn', 'b_link'],
        ['atk_spawn', 'mid_bot'],
        ['b_link', 'b_lobby'],
        ['b_link', 'mid_bot'],
        ['mid_bot', 'a_sewer'],
        ['a_sewer', 'a_lobby'],

        // B 메인 라인
        ['b_lobby', 'b_garage'],
        ['b_garage', 'b_choke'],
        ['b_choke', 'b_site_s'],
        ['b_site_s', 'b_site_w'],
        ['b_site_s', 'b_site_e'],
        ['b_site_s', 'b_site_ramp'],
        ['b_site_w', 'b_back'],
        ['b_site_e', 'b_back'],
        ['b_back', 'b_alley'],
        ['b_alley', 'def_spawn'],

        // B 타워(2층) 계단 연결 3방향
        ['b_alley', 'b_stairs_bot'],
        ['b_stairs_bot', 'b_tower_n'],
        ['b_tower_n', 'b_tower_s'],
        ['b_tower_s', 'b_rafter_w'],
        ['b_rafter_w', 'b_site_ramp'],
        ['b_tower_s', 'mid_mail'],

        // 미드 연결
        ['mid_bot', 'mid_center'],
        ['mid_center', 'mid_top'],
        ['mid_top', 'mid_mail'],
        ['mid_top', 'mid_vent'],

        // A 램프 & A 타워(2층) 계단 연결 3방향
        ['a_sewer', 'a_ramp_bot'],
        ['a_ramp_bot', 'a_ramp_mid'],
        ['a_ramp_mid', 'a_tower_s'],
        ['mid_vent', 'a_tower_s'],
        ['a_tower_s', 'a_tower_n'],
        ['a_tower_n', 'a_stairs_bot'],
        ['a_stairs_bot', 'a_screens'],

        // A 메인 라인
        ['a_lobby', 'a_main'],
        ['a_main', 'a_choke'],
        ['a_choke', 'a_site_s'],
        ['a_site_s', 'a_site_w'],
        ['a_site_s', 'a_site_e'],
        ['a_site_w', 'a_back'],
        ['a_site_e', 'a_back'],
        ['a_back', 'a_screens'],
        ['a_screens', 'def_spawn'],
      ],
    },
  },
};
