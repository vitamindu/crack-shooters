/**
 * 큰 경기 맵 SUNSHRINE(선슈라인), 약 100×80m. 고대 사원 컨셉: 정글 속 계단식 사원과 기둥 회랑.
 * 폭파 지점 3개(A 서쪽 제단 마당, B 가운데 계단 사원 앞뜰, C 동쪽 연못 정원) + 팀 데스매치.
 * 공격 스폰은 남쪽(+Z), 수비 스폰은 북쪽(-Z, 큰 사원 뒤).
 *
 *   북(-Z) ─────────────────── [수비 스폰] ───────────────────
 *          [A 제단 마당]     [  계단 사원(3단)  ]     [C 연못 정원]
 *          ── 북쪽 회랑(지점 사이 회전 길) ── B 앞뜰(기둥) ── 북쪽 회랑 ──
 *          A 긴길 │ 서쪽 신전(지붕) │  가운데 참배길  │ 동쪽 신전 │ C 긴길
 *   남(+Z)              [무너진 문]   [공격 스폰]   [무너진 문]
 *
 * 좌표: 미터, y 위. 박스는 땅부터 쌓은 덩어리만 쓴다(낮은 천장이 생기지 않게).
 */
import { box, type MapBox, type MapData, type NavNode, type SiteId, type Spawn } from '../../game/map';

const WALL_H = 10;
const HALL_H = 8;
const TIER = 2.1;

/** 계단: 낮은 쪽 끝(start)에서 dir 방향으로 count단 올라간다. base는 첫 단 아래 높이 */
function stairs(
  axis: 'x' | 'z', start: number, dir: 1 | -1, across0: number, across1: number, count: number, rise: number, depth: number, base = 0,
): MapBox[] {
  const out: MapBox[] = [];
  for (let k = 1; k <= count; k++) {
    const a = start + dir * (k - 1) * depth;
    const b = start + dir * k * depth;
    out.push(axis === 'x'
      ? box(a, 0, across0, b, base + k * rise, across1, 'templeStone')
      : box(across0, 0, a, across1, base + k * rise, b, 'templeStone'));
  }
  return out;
}

/** 기둥(1.2m 각, 5m) */
function pillar(x: number, z: number, h = 5): MapBox {
  return box(x - 0.6, 0, z - 0.6, x + 0.6, h, z + 0.6, 'templeStone');
}

function n(id: string, x: number, y: number, z: number, area?: SiteId | 'mid', yaw = 0): NavNode {
  return area ? { id, pos: [x, y, z], hold: { area, yaw } } : { id, pos: [x, y, z] };
}

function row(xs: number[], z: number, yaw: number): Spawn[] {
  return xs.map((x) => ({ pos: [x, 0, z] as const, yaw }));
}

const ATTACK_SPAWNS = row([-4, -2, 0, 2, 4], 34, 0);
const DEFEND_SPAWNS = row([-4, -2, 0, 2, 4], -35, Math.PI);

export const SUNSHRINE_MAP: MapData = {
  id: 'sunshrine',
  name: 'SUNSHRINE',
  boxes: [
    // 바닥, 외벽
    box(-50, -0.5, -40, 50, 0, 40, 'templeGround'),
    box(-50.5, 0, -40.5, 50.5, WALL_H, -40, 'templeMoss'),
    box(-50.5, 0, 40, 50.5, WALL_H, 40.5, 'templeMoss'),
    box(-50.5, 0, -40, -50, WALL_H, 40, 'templeMoss'),
    box(50, 0, -40, 50.5, WALL_H, 40, 'templeMoss'),

    // ── 가운데 계단 사원(3단: 2.1 / 4.2 / 6.3m), 남쪽 계단
    box(-12, 0, -24, 12, TIER, -12, 'templeStone'),
    box(-8, 0, -22, 8, TIER * 2, -14, 'templeStone'),
    box(-4, 0, -20, 4, TIER * 3, -16, 'gold'),
    ...stairs('z', -9.9, -1, -2, 2, 7, 0.3, 0.3),
    ...stairs('z', -12, -1, -2, 2, 7, 0.3, 0.285, TIER),

    // ── B 앞뜰: 기둥 두 줄과 쓰러진 석상
    pillar(-9, -6), pillar(-9, 2), pillar(9, -6), pillar(9, 2),
    box(-3, 0, -2, 3, 1.2, 0, 'templeMoss'),

    // ── 남쪽 신전 두 채(지붕 없는 덩어리) + 가운데 참배길 무너진 문
    // 신전마다 가운데에 3m 통로(옆길 ↔ 참배길)
    box(-28, 0, -6, -18, HALL_H, 5, 'templeStone'),
    box(-28, 0, 8, -18, HALL_H, 20, 'templeStone'),
    box(18, 0, -6, 28, HALL_H, 5, 'templeStone'),
    box(18, 0, 8, 28, HALL_H, 20, 'templeStone'),
    // 옆길을 좁히는 바깥 사당(6m)과 무너진 담(3m)
    box(-50, 0, -4, -42, 6, 4, 'templeMoss'),
    box(42, 0, -4, 50, 6, 4, 'templeMoss'),
    box(-40, 0, 16, -34, 3, 17.2, 'templeStone'),
    box(34, 0, 16, 40, 3, 17.2, 'templeStone'),
    box(-10, 0, 14, -4, 6, 16, 'templeMoss'),
    box(4, 0, 14, 10, 6, 16, 'templeMoss'),

    // 남쪽 귀퉁이 벽
    box(-50, 0, 26, -34, HALL_H, 40, 'templeMoss'),
    box(34, 0, 26, 50, HALL_H, 40, 'templeMoss'),

    // ── A 제단 마당(서북): 2.4m 제단 + 동쪽 계단, 석상
    box(-46, 0, -34, -40, 2.4, -28, 'templeStone'),
    ...stairs('x', -37.6, -1, -33, -29, 8, 0.3, 0.3),
    box(-36, 0, -20, -33, 6, -17, 'gold'),
    pillar(-44, -14), pillar(-38, -12),
    box(-30, 0, -26, -28.6, 1.3, -24.6, 'crate'),
    // A 긴길 엄폐
    box(-44, 0, 8, -42, 2, 10, 'templeMoss'),
    box(-36, 0, -4, -34.6, 1.3, -2.6, 'crate'),

    // ── C 연못 정원(동북): 얕은 연못(장식), 가장자리 턱, 탑
    box(34, -0.5, -32, 44, 0.01, -22, 'water'),
    box(46, 0, -36, 50, 5, -30, 'templeStone'),
    box(33, 0, -20, 36, 6, -17, 'gold'),
    pillar(44, -14), pillar(38, -12),
    box(28.6, 0, -26, 30, 1.3, -24.6, 'crate'),
    // C 긴길 엄폐
    box(42, 0, 8, 44, 2, 10, 'templeMoss'),
    box(34.6, 0, -4, 36, 1.3, -2.6, 'crate'),

    // ── 북쪽 수비 스폰 뒤 담
    box(-20, 0, -40, -14, 4, -30, 'templeMoss'),
    box(14, 0, -40, 20, 4, -30, 'templeMoss'),

    // 가운데 참배길 엄폐
    box(-1, 0, 22, 1, 1.2, 23.4, 'crate'),
    box(-13, 0, 6, -11, 2, 8, 'templeMoss'),
    box(11, 0, 6, 13, 2, 8, 'templeMoss'),
  ],
  ladders: [],
  spawns: ATTACK_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: ATTACK_SPAWNS, defend: DEFEND_SPAWNS },
    barriers: {
      attack: [box(-34, 0, 28, 34, 4, 28.2, 'metal')],
      defend: [box(-14, 0, -30.2, 14, 4, -30, 'metal')],
    },
    sites: [
      { id: 'A', zone: { min: [-48, -0.5, -36], max: [-32, 3, -22] }, plant: [-38, 0, -26] },
      { id: 'B', zone: { min: [-8, -0.5, -9], max: [8, 2, 4] }, plant: [0, 0, -4] },
      { id: 'C', zone: { min: [32, -0.5, -36], max: [48, 2, -20] }, plant: [40, 0, -34] },
    ],
    lanes: {},
    mid: 'M',
    nav: {
      nodes: [n('M', 0, 0, 9)],
      links: [],
    },
  },
};
