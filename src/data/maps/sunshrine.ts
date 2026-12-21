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
    lanes: {},
    mid: 'M',
    nav: {
      nodes: [n('M', 0, 0, 14)],
      links: [],
    },
  },
};
