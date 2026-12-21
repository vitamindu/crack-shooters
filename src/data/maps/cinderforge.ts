/**
 * 데스매치 맵 CINDERFORGE(신더포지), 약 68×52m. 불 컨셉: 용광로가 있는 제철소.
 * 팀 데스매치 전용(폭파 지점 없음). 남쪽(+Z)·북쪽(-Z) 스폰.
 * 용암은 난간(1.2m, 점프로 못 넘음)으로 막힌 수로 안에만 있는 장식이다(밟을 일이 없다).
 *
 *   북(-Z)  [북서 주조실]            [북쪽 스폰]            [북동 주조실]
 *   서쪽 고가 통로 │  ║용암║  쇳물통   [큰 용광로]   쇳물통  ║용암║  │ 동쪽 고가 통로
 *   (3m, 계단)     │  ═다리═            (가운데)             ═다리═  │ (3m, 계단)
 *   남(+Z)  [남서 주조실]            [남쪽 스폰]            [남동 주조실]
 *
 * 좌표: 미터, y 위. 박스는 땅부터 쌓은 덩어리만 쓴다(낮은 천장이 생기지 않게).
 */
import { box, type MapBox, type MapData, type Spawn } from '../../game/map';
import { pointMirrorNav } from './nav-mirror';

const WALL_H = 9;
const BLOCK_H = 6;
/** 고가 통로 높이(계단 10단 × 0.3m) */
const WALK_H = 3;
/** 용암 난간 높이(점프 1m로 못 넘는다) */
const RAIL_H = 1.2;

function stairs(
  axis: 'x' | 'z', start: number, dir: 1 | -1, across0: number, across1: number, count: number, rise: number, depth: number,
): MapBox[] {
  const out: MapBox[] = [];
  for (let k = 1; k <= count; k++) {
    const a = start + dir * (k - 1) * depth;
    const b = start + dir * k * depth;
    out.push(axis === 'x'
      ? box(a, 0, across0, b, k * rise, across1, 'iron')
      : box(across0, 0, a, across1, k * rise, b, 'iron'));
  }
  return out;
}

function row(xs: number[], z: number, yaw: number): Spawn[] {
  return xs.map((x) => ({ pos: [x, 0, z] as const, yaw }));
}

/**
 * 남북으로 긴 용암 수로(x0..x0+4, z -12..12): 난간으로 둘러싸고 가운데(z -1.5..1.5)에 다리.
 * 다리(0.6m)는 양옆 0.3m 턱으로 오른다.
 */
function lavaChannel(x0: number): MapBox[] {
  const x1 = x0 + 4;
  return [
    box(x0 + 0.6, -0.5, -11.4, x1 - 0.6, 0.01, 11.4, 'lava'),
    // 긴 난간(다리에서 끊긴다)
    box(x0, 0, -12, x0 + 0.6, RAIL_H, -1.5, 'iron'),
    box(x0, 0, 1.5, x0 + 0.6, RAIL_H, 12, 'iron'),
    box(x1 - 0.6, 0, -12, x1, RAIL_H, -1.5, 'iron'),
    box(x1 - 0.6, 0, 1.5, x1, RAIL_H, 12, 'iron'),
    // 끝 난간
    box(x0 + 0.6, 0, -12, x1 - 0.6, RAIL_H, -11.4, 'iron'),
    box(x0 + 0.6, 0, 11.4, x1 - 0.6, RAIL_H, 12, 'iron'),
    // 다리와 턱
    box(x0, 0, -1.5, x1, 0.6, 1.5, 'iron'),
    box(x0 - 1, 0, -1.5, x0, 0.3, 1.5, 'iron'),
    box(x1, 0, -1.5, x1 + 1, 0.3, 1.5, 'iron'),
  ];
}

/** 벽을 따라 남북으로 긴 고가 통로(3m) + 양 끝 계단. side = -1 서쪽, 1 동쪽 */
function catwalk(side: -1 | 1): MapBox[] {
  const outer = 34 * side;
  const inner = 30 * side;
  const sx0 = Math.min(outer, 31 * side);
  const sx1 = Math.max(outer, 31 * side);
  return [
    box(Math.min(outer, inner), 0, -8, Math.max(outer, inner), WALK_H, 8, 'forgeWall'),
    // 계단 아래 끝(z ±11.5)과 주조실(z ±14) 사이에 2.5m 빈 땅을 남겨 정면으로 오른다
    ...stairs('z', 11.5, -1, sx0, sx1, 10, 0.3, 0.35),
    ...stairs('z', -11.5, 1, sx0, sx1, 10, 0.3, 0.35),
  ];
}

const SOUTH_SPAWNS = row([-4, -2, 0, 2, 4], 22, 0);
const NORTH_SPAWNS = row([-4, -2, 0, 2, 4], -22, Math.PI);

export const CINDERFORGE_MAP: MapData = {
  id: 'cinderforge',
  name: 'CINDERFORGE',
  boxes: [
    // 바닥, 외벽
    box(-34, -0.5, -26, 34, 0, 26, 'forgeFloor'),
    box(-34.5, 0, -26.5, 34.5, WALL_H, -26, 'forgeWall'),
    box(-34.5, 0, 26, 34.5, WALL_H, 26.5, 'forgeWall'),
    box(-34.5, 0, -26, -34, WALL_H, 26, 'forgeWall'),
    box(34, 0, -26, 34.5, WALL_H, 26, 'forgeWall'),

    // 네 귀퉁이 주조실
    box(-34, 0, 14, -24, BLOCK_H, 26, 'forgeWall'),
    box(24, 0, 14, 34, BLOCK_H, 26, 'forgeWall'),
    box(-34, 0, -26, -24, BLOCK_H, -14, 'forgeWall'),
    box(24, 0, -26, 34, BLOCK_H, -14, 'forgeWall'),

    // 가운데 큰 용광로(7m) + 앞뒤 쇳물 받침(1.2m)
    box(-5, 0, -4, 5, 7, 4, 'forgeWall'),
    box(-2, 0, 4, 2, 1.2, 5.2, 'iron'),
    box(-2, 0, -5.2, 2, 1.2, -4, 'iron'),

    // 용암 수로 둘(x -14..-10, 10..14)
    ...lavaChannel(-14),
    ...lavaChannel(10),

    // 벽을 따라 고가 통로
    ...catwalk(-1),
    ...catwalk(1),

    // 스폰 앞 가림벽(용광로 쪽 시야를 끊는다)
    box(-9, 0, 14, -5, 3.5, 15, 'forgeWall'),
    box(5, 0, 14, 9, 3.5, 15, 'forgeWall'),
    box(5, 0, -15, 9, 3.5, -14, 'forgeWall'),
    box(-9, 0, -15, -5, 3.5, -14, 'forgeWall'),

    // 쇳물통(2m)·주괴 더미(1.1m)
    box(-8, 0, 7, -6, 2, 9, 'iron'),
    box(6, 0, -9, 8, 2, -7, 'iron'),
    box(-22, 0, 4, -20, 2, 6, 'iron'),
    box(20, 0, -6, 22, 2, -4, 'iron'),
    box(-21, 0, -9, -19.4, 1.1, -7.8, 'crate'),
    box(19.4, 0, 7.8, 21, 1.1, 9, 'crate'),
    box(17, 0, 18, 19, 1.1, 19.2, 'crate'),
    box(-19, 0, -19.2, -17, 1.1, -18, 'crate'),
    box(-1, 0, 10, 1, 1.1, 11.2, 'crate'),
    box(-1, 0, -11.2, 1, 1.1, -10, 'crate'),
  ],
  ladders: [],
  spawns: SOUTH_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: SOUTH_SPAWNS, defend: NORTH_SPAWNS },
    barriers: { attack: [], defend: [] },
    sites: [],
    lanes: {},
    mid: 'S_M',
    // 점대칭 맵: 남쪽 반(+ 서쪽 다리)만 적고 돌려서 북쪽 반을 만든다(nav-mirror)
    nav: pointMirrorNav(
      [
        ['C', 0, 0, 20], ['M', 3, 0, 8], ['LM', -7.5, 0, 3.5], ['RM', 7.5, 0, 3.5],
        ['BWE', -8, 0, 0], ['BW', -12, 0.6, 0], ['BWW', -16, 0, 0],
        ['SW', -12, 0, 17], ['WL', -18, 0, 8], ['FW', -32.5, 0, 13.3], ['TW', -32.5, WALK_H, 5],
        ['SE', 12, 0, 17], ['EL', 17, 0, 10], ['FE', 32.5, 0, 13.3], ['TE', 32.5, WALK_H, 5],
      ],
      [
        ['C', 'M'], ['M', 'LM'], ['M', 'RM'], ['LM', 'BWE'], ['BWE', '~RM'], ['BWE', 'BW'], ['BW', 'BWW'],
        ['C', 'SW'], ['SW', 'WL'], ['WL', 'BWW'], ['WL', 'FW'], ['FW', 'TW'], ['TW', '~TE'],
        ['C', 'SE'], ['SE', 'EL'], ['EL', '~BWW'], ['EL', 'FE'], ['FE', 'TE'],
      ],
    ),
  },
};
