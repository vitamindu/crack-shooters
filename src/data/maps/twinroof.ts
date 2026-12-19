/**
 * 첫 경기 맵 TWINROOF(트윈루프), 약 68×52m. docs/00-spec.md G4·§D-2.
 * 도시 옥상·골목풍. 공격 스폰은 남쪽(+Z), 수비 스폰은 북쪽(-Z).
 *
 *        북(-Z)  [A 높은 지대]   [수비 스폰]   [B 뒷방]  [B 탑]
 *                 A 지점        [중앙 건물]      B 지점
 *                 ─ A 연결문 ── 중앙 출구 ── B 연결문 ─
 *        A 메인 │ 서쪽 블록 │ 중앙(옥상·탑) │ 동쪽 블록 │ B 메인
 *        남(+Z)              [공격 스폰]
 *
 * 좌표: 미터, y 위. 박스는 땅부터 쌓은 덩어리만 쓴다(낮은 천장이 생기지 않게).
 */
import { box, type MapBox, type MapData, type NavNode, type SiteId, type Spawn } from '../../game/map';

const WALL_H = 8;
const BLOCK_H = 7;

/** 계단: 낮은 쪽 끝(x0 또는 z0)에서 dir 방향으로 count단 올라간다. 단마다 땅부터 채운 박스 */
function stairs(
  axis: 'x' | 'z', start: number, dir: 1 | -1, across0: number, across1: number, count: number, rise: number, depth: number,
): MapBox[] {
  const out: MapBox[] = [];
  for (let n = 1; n <= count; n++) {
    const a = start + dir * (n - 1) * depth;
    const b = start + dir * n * depth;
    out.push(axis === 'x'
      ? box(a, 0, across0, b, n * rise, across1, 'trim')
      : box(across0, 0, a, across1, n * rise, b, 'trim'));
  }
  return out;
}

/** 웨이포인트. area가 있으면 수비가 지키는 자리이고 yaw 방향을 본다 */
function n(id: string, x: number, y: number, z: number, area?: SiteId | 'mid', yaw = 0): NavNode {
  return area ? { id, pos: [x, y, z], hold: { area, yaw } } : { id, pos: [x, y, z] };
}

/** (x0, z0)에서 (x1, z1)을 보는 yaw */
function face(x0: number, z0: number, x1: number, z1: number): number {
  return Math.atan2(-(x1 - x0), -(z1 - z0));
}

function row(xs: number[], z: number, yaw: (x: number) => number): Spawn[] {
  return xs.map((x) => ({ pos: [x, 0, z] as const, yaw: yaw(x) }));
}

const ATTACK_SPAWNS = row([-4, -2, 0, 2, 4], 22, () => 0);
// 수비 스폰 앞은 중앙 건물 벽이라, 서쪽 절반은 A(서), 동쪽 절반은 B(동)를 본다
const DEFEND_SPAWNS = row([-4, -2, 0, 2, 4], -22, (x) => (x <= 0 ? Math.PI / 2 : -Math.PI / 2));

export const TWINROOF_MAP: MapData = {
  id: 'twinroof',
  name: 'TWINROOF',
  boxes: [
    // 바닥과 외벽
    box(-34, -0.5, -26, 34, 0, 26, 'asphalt'),
    box(-34.5, 0, -26.5, 34.5, WALL_H, -26, 'brick'),
    box(-34.5, 0, 26, 34.5, WALL_H, 26.5, 'brick'),
    box(-34.5, 0, -26, -34, WALL_H, 26, 'brick'),
    box(34, 0, -26, 34.5, WALL_H, 26, 'brick'),

    // 길을 나누는 건물(서쪽·동쪽 블록, A·B 메인 바깥 블록, 북쪽 중앙 건물)
    box(-16, 0, -4, -8, BLOCK_H, 16, 'brick'),
    box(8, 0, -4, 16, BLOCK_H, 16, 'brick'),
    box(-34, 0, 2, -26, BLOCK_H, 16, 'concrete'),
    box(26, 0, 2, 34, BLOCK_H, 16, 'concrete'),
    box(-12, 0, -16, 12, BLOCK_H, -8, 'concrete'),

    // 연결문 벽(문 폭 1.5m)
    box(-13, 0, -8, -12, 3.5, -5.5, 'concrete'),
    box(12, 0, -8, 13, 3.5, -5.5, 'concrete'),

    // ── 중앙: 3m 옥상(남쪽 계단) + 4m 탑(남쪽 사다리)
    box(-8, 0, 2, -3, 3, 12, 'roof'),
    ...stairs('z', 15.5, -1, -8, -5, 10, 0.3, 0.35),
    box(4, 0, -2, 8, 4, 2, 'concrete'),
    box(-1, 0, 6, 0.4, 1.3, 7.4, 'crate'),
    box(1, 0, -1, 2, 0.9, 0, 'crate'),

    // ── A 메인: 상자, 1.2m 턱(옆 0.6m 상자로 오른다)
    box(-22, 0, 8, -20.6, 1.3, 9.4, 'crate'),
    box(-34, 0, -4, -29, 1.2, 2, 'concrete'),
    box(-29, 0, -1, -28, 0.6, 0, 'crate'),
    box(-22, 0, -6, -18, 3, -5.5, 'concrete'),

    // ── A 지점: 상자, 얇은 나무 벽, 북쪽 3m 높은 지대 + 동쪽 계단
    box(-28, 0, -15, -26.6, 1.3, -13.6, 'crate'),
    box(-24, 0, -11, -23, 0.9, -10, 'crate'),
    box(-30, 0, -12, -29, 0.9, -11, 'crate'),
    box(-20, 0, -19, -19.9, 2.5, -15, 'plank', true),
    box(-34, 0, -26, -25, 3, -22, 'roof'),
    ...stairs('x', -21.5, -1, -26, -23.5, 10, 0.3, 0.35),

    // ── B 메인: 상자
    box(19, 0, 9, 20.4, 1.3, 10.4, 'crate'),
    box(16.5, 0, -14, 16.6, 2.5, -10, 'plank', true),

    // ── B 지점: 상자, 뒷방, 4m 탑(서쪽 사다리)
    box(24, 0, -14, 25.4, 1.3, -12.6, 'crate'),
    box(20, 0, -18, 21, 0.9, -17, 'crate'),
    box(27, 0, -9, 28, 0.9, -8, 'crate'),
    box(18, 0, -26, 24, 3.5, -21, 'brick'),
    box(30, 0, -20, 34, 4, -16, 'concrete'),
  ],
  ladders: [
    { min: [5.5, 0, 2], max: [6.5, 4.05, 2.3], normal: [0, 1] },
    { min: [29.7, 0, -18.5], max: [30, 4.05, -17.5], normal: [-1, 0] },
  ],
  spawns: ATTACK_SPAWNS,
  dummies: [],
  match: {
    spawns: { attack: ATTACK_SPAWNS, defend: DEFEND_SPAWNS },
    barriers: {
      attack: [box(-34, 0, 18, 34, 4, 18.2, 'metal')],
      defend: [box(-8.2, 0, -26, -8, 4, -16, 'metal'), box(8, 0, -26, 8.2, 4, -16, 'metal')],
    },
    sites: [
      { id: 'A', zone: { min: [-32, -0.5, -20], max: [-20, 2, -8] }, plant: [-26, 0, -11] },
      { id: 'B', zone: { min: [20, -0.5, -20], max: [30, 2, -8] }, plant: [25, 0, -10] },
    ],
    lanes: { A: 'AM2', B: 'BM2' },
    mid: 'MC',
    nav: {
      // 좌표는 탑뷰(docs/maps/twinroof-top.png) 기준. 연결선은 지름 0.6m 몸이 벽에 닿지 않게 잡았다(map-rules 테스트가 검사)
      nodes: [
        // 공격 스폰(남쪽)
        n('S_C', 0, 0, 21), n('S_W', -21, 0, 20), n('S_E', 21, 0, 20), n('S_M', 0, 0, 17),
        // A 메인 → A 연결문
        n('AM1', -18.5, 0, 13), n('AM2', -18.5, 0, 4), n('AM3', -23, 0, -1), n('AJ', -17, 0, -4.6),
        n('AD_W', -14.5, 0, -4.75), n('AD_E', -10.5, 0, -4.75),
        // A 지점
        n('AS1', -24, 0, -8), n('AS_E', -16, 0, -9.5),
        n('AP', -26, 0, -11, 'A', face(-26, -11, -21, -2)),
        n('AS_B', -23, 0, -18, 'A', face(-23, -18, -14, -5)),
        n('AN', -17, 0, -21.5), n('A_ST_B', -20.6, 0, -24.75), n('A_ST_T', -26.5, 3, -24.75),
        n('A_HG', -29, 3, -23, 'A', face(-29, -23, -22, -2)),
        // 수비 스폰(북쪽)
        n('D_C', 0, 0, -21), n('D_W', -10, 0, -20), n('D_E', 10, 0, -20),
        // 중앙
        n('M1', 0, 0, 12), n('M2', 2, 0, 5), n('M3', -1, 0, -1),
        n('MC', 0, 0, -6, 'mid', face(0, -6, 0, 10)),
        n('MR_B', -6.5, 0, 16.2), n('MR_T', -6.5, 3, 11), n('MR_H', -4, 3, 4),
        // B 연결문 → B 메인
        n('BD_I', 10.5, 0, -4.75), n('BD_O', 14.5, 0, -4.75),
        n('BM1', 17.8, 0, 13), n('BM2', 17.8, 0, 4), n('BM3', 21, 0, -1), n('BJ', 17, 0, -4.6),
        // B 지점
        n('BS1', 22, 0, -8), n('BS_W', 18, 0, -9),
        n('BP', 25, 0, -10, 'B', face(25, -10, 21, -1)),
        n('BS_H', 28, 0, -12, 'B', face(28, -12, 18, -6)),
        n('BS_B', 21.5, 0, -15, 'B', face(21.5, -15, 14.5, -4.75)),
        n('BN', 16, 0, -21.5),
      ],
      links: [
        ['S_C', 'S_W'], ['S_C', 'S_E'], ['S_C', 'S_M'], ['S_W', 'AM1'], ['S_E', 'BM1'],
        ['AM1', 'AM2'], ['AM2', 'AM3'], ['AM2', 'AJ'], ['AM3', 'AJ'], ['AJ', 'AD_W'], ['AD_W', 'AD_E'],
        ['AM3', 'AS1'], ['AD_W', 'AS_E'], ['AS1', 'AS_E'], ['AS1', 'AP'], ['AP', 'AS_B'], ['AS_E', 'AS_B'],
        ['AS_B', 'AN'], ['AS_E', 'AN'], ['AN', 'A_ST_B'], ['A_ST_B', 'A_ST_T'], ['A_ST_T', 'A_HG'],
        ['AN', 'D_W'], ['D_W', 'D_C'], ['D_C', 'D_E'], ['D_E', 'BN'],
        ['S_M', 'M1'], ['M1', 'M2'], ['M2', 'M3'], ['M3', 'MC'], ['MC', 'AD_E'], ['MC', 'BD_I'],
        ['S_M', 'MR_B'], ['MR_B', 'MR_T'], ['MR_T', 'MR_H'],
        ['BD_I', 'BD_O'], ['BD_O', 'BJ'], ['BJ', 'BM2'], ['BJ', 'BM3'], ['BM1', 'BM2'], ['BM2', 'BM3'],
        ['BM3', 'BS1'], ['BD_O', 'BS_W'], ['BS1', 'BS_W'], ['BS1', 'BP'], ['BP', 'BS_H'], ['BP', 'BS_B'],
        ['BS_W', 'BS_B'], ['BS_B', 'BN'], ['BS_W', 'BN'],
      ],
    },
  },
};
