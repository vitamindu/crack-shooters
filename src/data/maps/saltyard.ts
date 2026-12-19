/**
 * 두 번째 경기 맵 SALTYARD(솔트야드), 약 92×72m. docs/00-spec.md §G-1-2.
 * 항구 컨테이너 야드풍. 폭파 지점 3개(A 서쪽, B 가운데, C 동쪽), 평지 위주로 긴 시야선.
 * 공격 스폰은 남쪽(+Z), 수비 스폰은 북쪽 가운데(-Z).
 *
 *   북(-Z) ───────────── 뒤쪽 회전 통로(수비 스폰) ─────────────
 *          [A 지점·발판]  [북서 창고]  [B 지점·발판]  [북동 창고]  [C 지점·발판]
 *          ── A 연결 통로 ───── 중앙 갈림 ───── C 연결 통로 ──
 *          A 긴길     │ 서쪽 창고 │   중앙(문)   │ 동쪽 창고 │     C 긴길
 *   남(+Z)                      [공격 스폰]
 *
 * 좌표: 미터, y 위. 박스는 땅부터 쌓은 덩어리만 쓴다(낮은 천장이 생기지 않게).
 */
import { box, type MapBox, type MapData, type NavNode, type SiteId, type Spawn } from '../../game/map';

const WALL_H = 9;
const BLOCK_H = 7;
const CONTAINER_H = 2.6;
/** 지점 발판 높이(계단 7단 × 0.3m) */
const DECK_H = 2.1;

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

const CARGO = ['cargoRed', 'cargoTeal', 'cargoOchre'] as const;

/** 컨테이너(6 × 2.4m, 높이 2.6m). along은 긴 쪽 방향. 색은 자리로 정한다 */
function container(x: number, z: number, along: 'x' | 'z'): MapBox {
  const hx = along === 'x' ? 3 : 1.2;
  const hz = along === 'x' ? 1.2 : 3;
  const mat = CARGO[Math.abs(Math.round(x * 3 + z * 7)) % CARGO.length]!;
  return box(x - hx, 0, z - hz, x + hx, CONTAINER_H, z + hz, mat);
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

const ATTACK_SPAWNS = row([-4, -2, 0, 2, 4], 31, 0);
const DEFEND_SPAWNS = row([-4, -2, 0, 2, 4], -32, Math.PI);

export const SALTYARD_MAP: MapData = {
  id: 'saltyard',
  name: 'SALTYARD',
  boxes: [
    // 바닥과 외벽
    box(-46, -0.5, -36, 46, 0, 36, 'asphalt'),
    box(-46.5, 0, -36.5, 46.5, WALL_H, -36, 'brick'),
    box(-46.5, 0, 36, 46.5, WALL_H, 36.5, 'brick'),
    box(-46.5, 0, -36, -46, WALL_H, 36, 'brick'),
    box(46, 0, -36, 46.5, WALL_H, 36, 'brick'),

    // 길을 나누는 창고(서·동, 북서·북동)
    box(-26, 0, -8, -12, BLOCK_H, 22, 'brick'),
    box(12, 0, -8, 26, BLOCK_H, 22, 'brick'),
    box(-24, 0, -27, -10, BLOCK_H, -12, 'concrete'),
    box(10, 0, -27, 24, BLOCK_H, -12, 'concrete'),

    // ── 중앙: 문(가운데 6m 열림), 컨테이너, 상자
    box(-12, 0, -4, -3, 3.5, -3, 'concrete'),
    box(3, 0, -4, 12, 3.5, -3, 'concrete'),
    container(-6, 18, 'z'),
    container(5, 8, 'z'),
    crate(-4, 2),

    // ── A 긴길: 컨테이너 셋과 상자
    container(-38, 14, 'z'),
    container(-29, 4, 'z'),
    container(-40, -6, 'x'),
    crate(-30, 20),

    // ── A 지점: 컨테이너, 상자, 북서 구석 2.1m 발판 + 동쪽 계단
    container(-38, -17, 'z'),
    crate(-44, -15),
    crate(-31, -21),
    box(-46, 0, -27, -41, DECK_H, -22, 'roof'),
    ...stairs('x', -38.55, -1, -25, -23, 7, 0.3, 0.35),

    // ── B 지점: 가운데 컨테이너, 동쪽 발판 + 서쪽 계단
    container(0, -18, 'x'),
    crate(-8.5, -21),
    box(6, 0, -27, 10, DECK_H, -23, 'roof'),
    ...stairs('x', 3.55, 1, -27, -25, 7, 0.3, 0.35),

    // ── C 긴길(A와 좌우 대칭)
    container(38, 14, 'z'),
    container(29, 4, 'z'),
    container(40, -6, 'x'),
    crate(28.6, 20),

    // ── C 지점: 컨테이너, 상자, 북동 구석 발판 + 서쪽 계단
    container(38, -17, 'z'),
    crate(42.6, -15),
    crate(29.6, -21),
    box(41, 0, -27, 46, DECK_H, -22, 'roof'),
    ...stairs('x', 38.55, 1, -25, -23, 7, 0.3, 0.35),
  ],
  ladders: [],
  spawns: ATTACK_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: ATTACK_SPAWNS, defend: DEFEND_SPAWNS },
    barriers: {
      attack: [box(-46, 0, 27, 46, 4, 27.2, 'metal')],
      defend: [
        box(-10, 0, -27.2, 10, 4, -27, 'metal'),
        box(-10.2, 0, -36, -10, 4, -27.2, 'metal'),
        box(10, 0, -36, 10.2, 4, -27.2, 'metal'),
      ],
    },
    sites: [
      { id: 'A', zone: { min: [-44, -0.5, -27], max: [-28, 2, -13] }, plant: [-36, 0, -23] },
      { id: 'B', zone: { min: [-9, -0.5, -26], max: [9, 2, -13] }, plant: [-4.5, 0, -22] },
      { id: 'C', zone: { min: [28, -0.5, -27], max: [44, 2, -13] }, plant: [36, 0, -23] },
    ],
    lanes: { A: 'AL2', B: 'M2', C: 'CL2' },
    mid: 'MC',
    nav: {
      // 연결선은 지름 0.6m 몸이 벽에 닿지 않게 잡았다(nav 테스트가 걸어서 검사)
      nodes: [
        // 공격 스폰(남쪽)
        n('S_C', 0, 0, 31), n('S_W', -20, 0, 31), n('S_E', 20, 0, 31),
        // A 긴길 → A 지점
        n('AL1', -33, 0, 24), n('AL2', -33, 0, 4), n('AL3', -33, 0, -10),
        n('AS1', -34, 0, -16),
        n('AP', -36, 0, -23, 'A', face(-36, -23, -33, -8)),
        n('AS_E', -27, 0, -18, 'A', face(-27, -18, -18, -10)),
        n('A_ST_B', -37.5, 0, -24), n('A_ST_T', -42, DECK_H, -24),
        n('A_HG', -44, DECK_H, -25.5, 'A', face(-44, -25.5, -33, -8)),
        n('AN', -33, 0, -31),
        // A 연결 통로 → 중앙 갈림
        n('AC', -18, 0, -10), n('MJ', -9, 0, -10),
        // 중앙
        n('M1', 0, 0, 22), n('M2', 0, 0, 6),
        n('MC', 0, 0, -6, 'mid', face(0, -6, 0, 10)),
        n('MJE', 9, 0, -10),
        // B 지점
        n('B1', 0, 0, -12), n('BW', -6, 0, -16), n('BE', 6, 0, -16),
        n('BP', -4.5, 0, -22, 'B', face(-4.5, -22, 0, -10)),
        n('B_ST_B', 2.5, 0, -26), n('B_ST_T', 7, DECK_H, -26),
        n('BH', 8.5, DECK_H, -24.5, 'B', face(8.5, -24.5, -2, -12)),
        // 수비 스폰과 뒤쪽 통로
        n('D_C', 0, 0, -32), n('D_W', -14, 0, -31), n('D_E', 14, 0, -31),
        // C 연결 통로
        n('CC', 18, 0, -10),
        // C 긴길 → C 지점
        n('CL1', 33, 0, 24), n('CL2', 33, 0, 4), n('CL3', 33, 0, -10),
        n('CS1', 34, 0, -16),
        n('CP', 36, 0, -23, 'C', face(36, -23, 33, -8)),
        n('CS_W', 27, 0, -18, 'C', face(27, -18, 18, -10)),
        n('C_ST_B', 37.5, 0, -24), n('C_ST_T', 42, DECK_H, -24),
        n('C_HG', 44, DECK_H, -25.5, 'C', face(44, -25.5, 33, -8)),
        n('CN', 33, 0, -31),
      ],
      links: [
        ['S_C', 'S_W'], ['S_C', 'S_E'], ['S_C', 'M1'], ['S_W', 'AL1'], ['S_E', 'CL1'],
        // A
        ['AL1', 'AL2'], ['AL2', 'AL3'], ['AL3', 'AS1'], ['AS1', 'AP'], ['AS1', 'AS_E'], ['AL3', 'AS_E'],
        ['AP', 'A_ST_B'], ['A_ST_B', 'A_ST_T'], ['A_ST_T', 'A_HG'], ['AP', 'AN'], ['AS_E', 'AN'],
        ['AL3', 'AC'], ['AC', 'MJ'],
        // 중앙·B
        ['M1', 'M2'], ['M2', 'MC'], ['MC', 'MJ'], ['MC', 'MJE'], ['MC', 'B1'], ['MJ', 'B1'], ['MJE', 'B1'],
        ['B1', 'BW'], ['B1', 'BE'], ['BW', 'BP'], ['BE', 'B_ST_B'], ['B_ST_B', 'B_ST_T'], ['B_ST_T', 'BH'],
        ['BP', 'D_C'], ['B_ST_B', 'D_C'], ['BP', 'B_ST_B'],
        // 뒤쪽 통로
        ['D_C', 'D_W'], ['D_C', 'D_E'], ['D_W', 'AN'], ['D_E', 'CN'],
        // C
        ['MJE', 'CC'], ['CC', 'CL3'],
        ['CL1', 'CL2'], ['CL2', 'CL3'], ['CL3', 'CS1'], ['CS1', 'CP'], ['CS1', 'CS_W'], ['CL3', 'CS_W'],
        ['CP', 'C_ST_B'], ['C_ST_B', 'C_ST_T'], ['C_ST_T', 'C_HG'], ['CP', 'CN'], ['CS_W', 'CN'],
      ],
    },
  },
};
