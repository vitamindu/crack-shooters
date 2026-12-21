/**
 * 데스매치 맵 TIDEWORKS(타이드웍스), 약 68×52m. 물 컨셉: 수문·저수조가 있는 물 처리 시설.
 * 팀 데스매치 전용(폭파 지점 없음). 남쪽(+Z)·북쪽(-Z) 스폰, 가운데를 동서로 가로지르는 얕은 수로.
 * 물은 바닥 장식이라 걸어서 건널 수 있고 효과가 없다.
 *
 *   북(-Z)  [북서 기계실]        [북쪽 스폰]        [북동 기계실]
 *           서쪽 길 │ 서쪽 벽 │ 물탱크   중앙   물탱크 │ 동쪽 벽 │ 동쪽 길
 *   ~~~~ 서쪽 다리 ~~~ 수문 ~~~~~ [펌프장(옥상)] ~~~~~ 수문 ~~~ 동쪽 다리 ~~~~
 *           서쪽 길 │ 서쪽 벽 │ 물탱크   중앙   물탱크 │ 동쪽 벽 │ 동쪽 길
 *   남(+Z)  [남서 기계실]        [남쪽 스폰]        [남동 기계실]
 *
 * 좌표: 미터, y 위. 박스는 땅부터 쌓은 덩어리만 쓴다(낮은 천장이 생기지 않게).
 */
import { box, type MapBox, type MapData, type Spawn } from '../../game/map';
import { pointMirrorNav } from './nav-mirror';

const WALL_H = 8;
const BLOCK_H = 6;
/** 다리 높이(계단 5단 × 0.3m) */
const BRIDGE_H = 1.5;

/** 계단: 낮은 쪽 끝(start)에서 dir 방향으로 count단 올라간다. 단마다 땅부터 채운 박스 */
function stairs(
  axis: 'x' | 'z', start: number, dir: 1 | -1, across0: number, across1: number, count: number, rise: number, depth: number,
): MapBox[] {
  const out: MapBox[] = [];
  for (let k = 1; k <= count; k++) {
    const a = start + dir * (k - 1) * depth;
    const b = start + dir * k * depth;
    out.push(axis === 'x'
      ? box(a, 0, across0, b, k * rise, across1, 'metal')
      : box(across0, 0, a, across1, k * rise, b, 'metal'));
  }
  return out;
}

function row(xs: number[], z: number, yaw: number): Spawn[] {
  return xs.map((x) => ({ pos: [x, 0, z] as const, yaw }));
}

/** 다리 하나(가운데 x, 수로를 남북으로 건넌다): 발판 + 양쪽 계단 */
function bridge(cx: number): MapBox[] {
  const x0 = cx - 3;
  const x1 = cx + 3;
  return [
    box(x0, 0, -6, x1, BRIDGE_H, 6, 'metal'),
    ...stairs('z', 8, -1, x0, x1, 5, 0.3, 0.4),
    ...stairs('z', -8, 1, x0, x1, 5, 0.3, 0.4),
  ];
}

const SOUTH_SPAWNS = row([-4, -2, 0, 2, 4], 22, 0);
const NORTH_SPAWNS = row([-4, -2, 0, 2, 4], -22, Math.PI);

export const TIDEWORKS_MAP: MapData = {
  id: 'tideworks',
  name: 'TIDEWORKS',
  boxes: [
    // 바닥, 수로(얕은 물, 장식), 외벽
    box(-34, -0.5, -26, 34, 0, 26, 'tideFloor'),
    box(-34, -0.5, -4, 34, 0.01, 4, 'water'),
    box(-34.5, 0, -26.5, 34.5, WALL_H, -26, 'tideWall'),
    box(-34.5, 0, 26, 34.5, WALL_H, 26.5, 'tideWall'),
    box(-34.5, 0, -26, -34, WALL_H, 26, 'tideWall'),
    box(34, 0, -26, 34.5, WALL_H, 26, 'tideWall'),

    // 네 귀퉁이 기계실
    box(-34, 0, 14, -25, BLOCK_H, 26, 'tideWall'),
    box(25, 0, 14, 34, BLOCK_H, 26, 'tideWall'),
    box(-34, 0, -26, -25, BLOCK_H, -14, 'tideWall'),
    box(25, 0, -26, 34, BLOCK_H, -14, 'tideWall'),

    // 길을 나누는 벽 건물(남·북 각 둘)
    box(-18, 0, 8, -12, BLOCK_H, 17, 'tideWall'),
    box(12, 0, 8, 18, BLOCK_H, 17, 'tideWall'),
    box(-18, 0, -17, -12, BLOCK_H, -8, 'tideWall'),
    box(12, 0, -17, 18, BLOCK_H, -8, 'tideWall'),

    // 가운데 펌프장(5m, 남쪽 사다리로 옥상)
    box(-5, 0, -3, 5, 5, 3, 'tank'),

    // 서쪽·동쪽 다리(1.5m)
    ...bridge(-26),
    ...bridge(26),

    // 수문(얇은 철판, 총알 관통)
    box(-16, 0, -3, -15.8, 2.2, 3, 'metal', true),
    box(15.8, 0, -3, 16, 2.2, 3, 'metal', true),

    // 물탱크(4m)
    box(-10, 0, 11, -7, 4, 14, 'tank'),
    box(7, 0, -14, 10, 4, -11, 'tank'),
    box(7, 0, 18, 9.5, 4, 20.5, 'tank'),
    box(-9.5, 0, -20.5, -7, 4, -18, 'tank'),

    // 엄폐 상자
    box(-1, 0, 6, 1, 1.1, 7.2, 'crate'),
    box(-1, 0, -7.2, 1, 1.1, -6, 'crate'),
    box(6, 0, 10, 7.4, 1.3, 11.4, 'crate'),
    box(-7.4, 0, -11.4, -6, 1.3, -10, 'crate'),
    box(-30, 0, 10, -28.6, 1.3, 11.4, 'crate'),
    box(28.6, 0, -11.4, 30, 1.3, -10, 'crate'),
    box(-22, 0, -12, -20.6, 1.3, -10.6, 'crate'),
    box(20.6, 0, 10.6, 22, 1.3, 12, 'crate'),
    box(-22, 0, 19, -19.6, 1.1, 20.2, 'crate'),
    box(19.6, 0, -20.2, 22, 1.1, -19, 'crate'),
  ],
  ladders: [
    { min: [-0.5, 0, 3], max: [0.5, 5.05, 3.3], normal: [0, 1] },
    { min: [-0.5, 0, -3.3], max: [0.5, 5.05, -3], normal: [0, -1] },
  ],
  spawns: SOUTH_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: SOUTH_SPAWNS, defend: NORTH_SPAWNS },
    barriers: { attack: [], defend: [] },
    sites: [],
    lanes: {},
    mid: 'S_M',
    // 맵이 점대칭이라 남쪽 반(+ 서쪽 물길·서쪽 다리)만 적고 돌려서 북쪽 반을 만든다(nav-mirror)
    nav: pointMirrorNav(
      [
        ['C', 0, 0, 20], ['M', 0, 0, 10], ['L', -8, 0, 6], ['R', 8, 0, 6],
        ['LB', -10, 0, 18], ['RB', 11, 0, 22],
        ['LW', -23, 0, 12], ['LWS', -23.5, 0, 22], ['RW', 23.5, 0, 12.5], ['RWS', 23.5, 0, 22],
        ['BL', -26, 0, 9.5], ['BR', 26, 0, 9.5], ['BW', -26, BRIDGE_H, 0],
        ['W1', -20, 0.01, 0], ['WL', -9, 0.01, 0], ['GL', -16, 0, 5.5], ['GR', 16, 0, 5.5],
      ],
      [
        ['C', 'M'], ['C', 'LB'], ['C', 'RB'], ['M', 'L'], ['M', 'R'],
        ['LB', 'LWS'], ['LWS', 'LW'], ['LW', 'BL'], ['LW', 'W1'], ['BL', 'BW'], ['BW', '~BR'],
        ['RB', 'RWS'], ['RWS', 'RW'], ['RW', 'BR'],
        ['W1', 'GL'], ['GL', 'WL'], ['GL', 'L'], ['L', 'WL'], ['WL', '~R'], ['WL', '~GR'], ['W1', '~GR'],
        ['R', 'GR'], ['RB', 'R'],
      ],
    ),
  },
};
