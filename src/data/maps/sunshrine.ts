/**
 * 큰 경기 맵 SUNSHRINE(선슈라인), 약 88×66m(외벽 100×66m). 고대 사원 컨셉(사용자가 준 탑뷰 그림을 모티브로).
 * 폭파 지점 2개(A 서쪽 구덩이 마당, B 동쪽 원형 문양 마당) + 팀 데스매치.
 * 공격 스폰은 남쪽 입구 통로(+Z), 수비 스폰은 북쪽 높은 전당(1.5m, -Z).
 *
 *   북(-Z)        [북서 방들]   [높은 전당·수비 스폰]   [북동 방들]
 *          ─── 북쪽 회랑 ───── 옆 계단 ┘ 계단 └ 옆 계단 ───── 북쪽 회랑 ───
 *     [A 구덩이 마당]  서쪽 통로 │  [가운데 광장 + 제단]  │ 동쪽 통로  [B 원형 문양 마당]
 *          [남서 정원]   [남서 건물]   └ 문턱 계단 ┘   [남동 건물]   [남동 정원]
 *   남(+Z)                      [남쪽 마당 → 입구 통로·공격 스폰]
 *
 * 좌표: 미터, y 위. 박스는 땅부터 쌓은 덩어리만 쓴다(낮은 천장이 생기지 않게).
 */
import { box, type MapBox, type MapData, type NavNode, type SiteId, type Spawn } from '../../game/map';

const WALL_H = 10;
const BLOCK_H = 8;
/** 북쪽 전당 높이(계단 5단 × 0.3m) */
const HALL_H = 1.5;

/** 계단: 낮은 쪽 끝(start)에서 dir 방향으로 count단 올라간다. 단마다 땅부터 채운 박스 */
function stairs(
  axis: 'x' | 'z', start: number, dir: 1 | -1, across0: number, across1: number, count: number, rise: number, depth: number,
): MapBox[] {
  const out: MapBox[] = [];
  for (let k = 1; k <= count; k++) {
    const a = start + dir * (k - 1) * depth;
    const b = start + dir * k * depth;
    out.push(axis === 'x'
      ? box(a, 0, across0, b, k * rise, across1, 'templeStone')
      : box(across0, 0, a, across1, k * rise, b, 'templeStone'));
  }
  return out;
}

function n(id: string, x: number, y: number, z: number, area?: SiteId | 'mid', yaw = 0): NavNode {
  return area ? { id, pos: [x, y, z], hold: { area, yaw } } : { id, pos: [x, y, z] };
}

function face(x0: number, z0: number, x1: number, z1: number): number {
  return Math.atan2(-(x1 - x0), -(z1 - z0));
}

function row(xs: number[], y: number, z: number, yaw: number): Spawn[] {
  return xs.map((x) => ({ pos: [x, y, z] as const, yaw }));
}

const ATTACK_SPAWNS = row([-3, -1.5, 0, 1.5, 3], 0, 29, 0);
const DEFEND_SPAWNS = row([-4, -2, 0, 2, 4], HALL_H, -27, Math.PI);

export const SUNSHRINE_MAP: MapData = {
  id: 'sunshrine',
  name: 'SUNSHRINE',
  boxes: [
    // 바닥, 외벽
    box(-50, -0.5, -33, 50, 0, 33, 'templeGround'),
    box(-50.5, 0, -33.5, 50.5, WALL_H, -33, 'templeMoss'),
    box(-50.5, 0, 33, 50.5, WALL_H, 33.5, 'templeMoss'),
    box(-50.5, 0, -33, -50, WALL_H, 33, 'templeMoss'),
    box(50, 0, -33, 50.5, WALL_H, 33, 'templeMoss'),

    // ── 바깥 덩어리(맵 모양): 북쪽 띠, 서·동 띠, 남쪽 띠(가운데 입구 통로만 비움), 남서·남동 덩어리
    box(-50, 0, -33, -19, BLOCK_H, -20, 'templeMoss'),
    box(19, 0, -33, 50, BLOCK_H, -20, 'templeMoss'),
    box(-19, 0, -33, -7, 6, -19, 'templeStone'),
    box(7, 0, -33, 19, 6, -19, 'templeStone'),
    box(-50, 0, -20, -44, BLOCK_H, 22, 'templeMoss'),
    box(44, 0, -20, 50, BLOCK_H, 22, 'templeMoss'),
    box(-50, 0, 22, -5, BLOCK_H, 33, 'templeMoss'),
    box(5, 0, 22, 50, BLOCK_H, 33, 'templeMoss'),
    box(-44, 0, 16, -21, BLOCK_H, 22, 'templeMoss'),
    box(21, 0, 16, 44, BLOCK_H, 22, 'templeMoss'),

    // ── 북쪽 높은 전당(수비 스폰) + 남쪽 큰 계단 + 회랑으로 내려가는 옆 계단
    box(-7, 0, -33, 7, HALL_H, -16.7, 'templeStone'),
    ...stairs('z', -11.2, -1, -3, 3, 5, 0.3, 1.1),
    ...stairs('x', -10.5, 1, -19, -16.7, 5, 0.3, 0.7),
    ...stairs('x', 10.5, -1, -19, -16.7, 5, 0.3, 0.7),

    // ── 가운데 광장: 북·서·동·남 벽(서·동은 남쪽 절반이 열려 있다), 가운데 제단
    box(-13, 0, -13, -3, 5, -11.5, 'templeStone'),
    box(3, 0, -13, 13, 5, -11.5, 'templeStone'),
    box(-13, 0, -11.5, -11, 5, -1, 'templeStone'),
    box(11, 0, -11.5, 13, 5, -1, 'templeStone'),
    box(-13, 0, 8.5, -3, 5, 10, 'templeStone'),
    box(3, 0, 8.5, 13, 5, 10, 'templeStone'),
    // 남쪽 문턱 계단(0.3 → 0.6 → 0.3)
    box(-3, 0, 8.5, 3, 0.3, 12, 'templeStone'),
    box(-3, 0, 9.4, 3, 0.6, 11.1, 'templeStone'),
    // 제단: 0.3m 테두리 → 0.6m 단 → 2.5m 사당, 양옆 1.4m 석대
    box(-5.6, 0, -6.6, 5.6, 0.3, 3.1, 'templeStone'),
    box(-5, 0, -6, 5, 0.6, 2.5, 'templeStone'),
    box(-1.5, 0, -3.5, 1.5, 2.5, -0.5, 'gold'),
    box(-4.4, 0, -4.4, -3, 1.4, 0.2, 'templeMoss'),
    box(3, 0, -4.4, 4.4, 1.4, 0.2, 'templeMoss'),
    // 광장 엄폐(1.6m 석대)
    box(-7.3, 0, -10.3, -4.3, 1.6, -8.6, 'templeMoss'),
    box(4.3, 0, -10.3, 7.3, 1.6, -8.6, 'templeMoss'),
    box(-7, 0, 5.5, -4, 1.6, 7, 'templeMoss'),
    box(4, 0, 5.5, 7, 1.6, 7, 'templeMoss'),

    // ── 남쪽 마당 벽(입구 통로 양옆)
    box(-9, 0, 16, -5, 6, 22, 'templeStone'),
    box(5, 0, 16, 9, 6, 22, 'templeStone'),

    // ── 서쪽: 통로 건물, 남서 건물, 남서 정원(2m 화단)
    box(-20, 0, -2.7, -16, 4, 5.7, 'templeStone'),
    box(-25, 0, 6, -21.5, 5, 13, 'templeStone'),
    box(-39, 0, 7, -31, 2, 13.5, 'templeMoss'),

    // ── A 구덩이 마당: 2.4m 담으로 둘러싼 방(동·서 3m 입구), 긴 회랑 건물, 상자
    box(-33, 0, -12.5, -24.5, 2.4, -11.5, 'templeStone'),
    box(-33, 0, -0.5, -24.5, 2.4, 0.5, 'templeStone'),
    box(-33, 0, -11.5, -32, 2.4, -7.5, 'templeStone'),
    box(-33, 0, -4.5, -32, 2.4, -0.5, 'templeStone'),
    box(-25.5, 0, -11.5, -24.5, 2.4, -7.5, 'templeStone'),
    box(-25.5, 0, -4.5, -24.5, 2.4, -0.5, 'templeStone'),
    box(-30, 0, -9.5, -28.6, 1.3, -8.1, 'crate'),
    box(-40, 0, -16, -36.5, 4, -2, 'templeStone'),
    box(-23, 0, -17, -21.6, 1.3, -15.6, 'crate'),
    box(-42, 0, 2, -40.6, 1.3, 3.4, 'crate'),

    // ── 동쪽: 통로 건물, 남동 건물, 남동 정원, 상자 더미
    box(16, 0, -1, 20, 4, 4.5, 'templeStone'),
    box(21.5, 0, 6, 25, 5, 13, 'templeStone'),
    box(31, 0, 7, 39, 2, 13.5, 'templeMoss'),
    box(17, 0, 11, 19, 2, 13, 'crate'),

    // ── B 원형 문양 마당: 바닥 문양(장식), 긴 회랑 건물, 북쪽 건물, 상자
    box(27, -0.5, -5.5, 31, 0.01, -1.5, 'gold'),
    box(35.5, 0, -10.5, 41, 4, 1.2, 'templeStone'),
    box(20, 0, -20, 27, 5, -15.5, 'templeStone'),
    box(21, 0, -6, 22.4, 1.3, -4.6, 'crate'),
    box(32, 0, 4, 33.4, 1.3, 5.4, 'crate'),
    box(38, 0, -17, 39.4, 1.3, -15.6, 'crate'),
  ],
  ladders: [],
  spawns: ATTACK_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: ATTACK_SPAWNS, defend: DEFEND_SPAWNS },
    barriers: {
      attack: [box(-5, 0, 24, 5, 4, 24.2, 'metal')],
      defend: [
        box(-7, 0, -16.9, 7, 4, -16.7, 'metal'),
        box(-7.2, 0, -19, -7, 4, -16.7, 'metal'),
        box(7, 0, -19, 7.2, 4, -16.7, 'metal'),
      ],
    },
    sites: [
      { id: 'A', zone: { min: [-44, -0.5, -19], max: [-20, 3, 5] }, plant: [-28.75, 0, -6] },
      { id: 'B', zone: { min: [20, -0.5, -15], max: [44, 2, 6] }, plant: [29, 0.01, -3.5] },
    ],
    lanes: { A: 'W2', B: 'E2' },
    mid: 'PS',
    nav: {
      // 좌표는 탑뷰(docs/maps/sunshrine-top.png) 기준. 연결선은 지름 0.6m 몸이 벽에 닿지 않게 잡았다
      nodes: [
        // 공격 스폰(남쪽 입구 통로) → 남쪽 마당
        n('AS', 0, 0, 28), n('AS2', 0, 0, 20), n('SC', 0, 0, 14), n('SCW', -14, 0, 13.5), n('SCE', 14, 0, 13.5),
        // 가운데 광장(문턱 계단 → 제단 둘레 → 전당 계단 아래)
        n('PS', 0, 0, 6.5, 'mid', face(0, 6.5, 0, 14)), n('PW', -8.5, 0, 1), n('PE', 8.5, 0, 1),
        n('PNW', -8.5, 0, -5.5), n('PNE', 8.5, 0, -5.5), n('PN', 0, 0, -9.5),
        // 수비 스폰(높은 전당)과 옆 계단 → 북쪽 회랑
        n('DS', 0, HALL_H, -26), n('DH', 0, HALL_H, -18), n('DHW', -5.5, HALL_H, -17.8), n('DHE', 5.5, HALL_H, -17.8),
        n('NSW', -11.5, 0, -17.8), n('NSE', 11.5, 0, -17.8), n('NW1', -16, 0, -16), n('NE1', 16, 0, -16),
        // 서쪽 통로 → A
        n('WM1', -14.5, 0, 7), n('WM2', -14.5, 0, -5), n('W1', -23, 0, 14.5), n('W2', -28, 0, 14.5),
        n('AS1', -28, 0, 3), n('ASE', -22.5, 0, 2.5), n('ASW', -34.75, 0, 3), n('ASWW', -41.5, 0, 0),
        n('AE', -22.5, 0, -6), n('AW', -34.75, 0, -6), n('ANE', -22.5, 0, -13.5), n('AWN', -34.75, 0, -17.5),
        n('AP', -28.75, 0, -6, 'A', face(-28.75, -6, -22.5, -6)),
        n('AN', -28.75, 0, -15.5, 'A', face(-28.75, -15.5, -22.5, -6)),
        n('A_H1', -42, 0, -9, 'A', face(-42, -9, -34.75, 3)),
        n('A_H2', -42, 0, -18),
        // 동쪽 통로 → B
        n('EM1', 14.5, 0, 7), n('EM2', 14.5, 0, -5), n('E1', 23, 0, 14.5), n('E2', 28, 0, 14.5),
        n('BS1', 28, 0, 3), n('BS2', 36, 0, 3.5), n('BW', 24, 0, -1),
        n('BP', 29, 0.01, -3.5, 'B', face(29, -3.5, 24, -1)),
        n('BE', 33.5, 0, -3, 'B', face(33.5, -3, 28, 3)),
        n('BN', 27, 0, -12, 'B', face(27, -12, 24, -1)),
        n('BNE', 42.5, 0, -13), n('BEE', 42.5, 0, -2), n('BSE', 42.5, 0, 4),
      ],
      links: [
        ['AS', 'AS2'], ['AS2', 'SC'], ['SC', 'SCW'], ['SC', 'SCE'], ['SC', 'PS'],
        ['PS', 'PW'], ['PS', 'PE'], ['PW', 'PNW'], ['PE', 'PNE'], ['PNW', 'PN'], ['PNE', 'PN'],
        ['PN', 'DH'], ['DH', 'DS'], ['DH', 'DHW'], ['DH', 'DHE'], ['DHW', 'NSW'], ['DHE', 'NSE'],
        ['NSW', 'NW1'], ['NSE', 'NE1'],
        // 서쪽
        ['SCW', 'WM1'], ['WM1', 'PW'], ['WM1', 'WM2'], ['WM2', 'NW1'], ['WM2', 'AE'],
        ['SCW', 'W1'], ['W1', 'W2'], ['W2', 'AS1'], ['AS1', 'ASE'], ['AS1', 'ASW'], ['ASE', 'AE'], ['ASW', 'AW'],
        ['AE', 'AP'], ['AP', 'AW'], ['AE', 'ANE'], ['ANE', 'AN'], ['ANE', 'NW1'], ['AN', 'AWN'], ['AW', 'AWN'],
        ['AWN', 'A_H2'], ['A_H2', 'A_H1'], ['A_H1', 'ASWW'], ['ASWW', 'ASW'],
        // 동쪽
        ['SCE', 'EM1'], ['EM1', 'PE'], ['EM1', 'EM2'], ['EM2', 'NE1'], ['EM2', 'BW'],
        ['SCE', 'E1'], ['E1', 'E2'], ['E2', 'BS1'], ['BS1', 'BW'], ['BS1', 'BP'], ['BS1', 'BS2'], ['BW', 'BP'],
        ['BP', 'BE'], ['BS2', 'BE'], ['BP', 'BN'], ['BN', 'BW'], ['BN', 'NE1'], ['BN', 'BNE'],
        ['BNE', 'BEE'], ['BEE', 'BSE'], ['BSE', 'BS2'],
      ],
    },
  },
};
