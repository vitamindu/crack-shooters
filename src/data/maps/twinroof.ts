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
import { box, type MapBox, type MapData, type Spawn } from '../../game/map';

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
    enemies: {
      // 내가 공격일 때 적(수비): 지점과 중앙 출구를 지킨다(남쪽을 본다)
      defend: [
        { pos: [-27, 0, -17], yaw: Math.PI, crouched: true },
        { pos: [-30, 3, -24], yaw: Math.PI },
        { pos: [0, 0, -6], yaw: Math.PI, move: { axis: 'x', min: -5, max: 5 } },
        { pos: [26, 0, -15], yaw: Math.PI },
        { pos: [32, 4, -18], yaw: (Math.PI * 3) / 4 },
      ],
      // 내가 수비일 때 적(공격): 세 길에서 북쪽을 본다
      attack: [
        { pos: [-21, 0, 5], yaw: 0 },
        { pos: [-31, 1.2, -1], yaw: 0 },
        { pos: [-5.5, 3, 5], yaw: 0 },
        { pos: [2, 0, 10], yaw: 0, move: { axis: 'z', min: 4, max: 13 } },
        { pos: [21, 0, 4], yaw: 0, move: { axis: 'x', min: 18, max: 24 } },
      ],
    },
  },
};
