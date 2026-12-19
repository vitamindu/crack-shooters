/**
 * 1단계 테스트용 박스 맵(40×40m). 이동·충돌·계단·사다리·낙하 피해 확인용.
 * 좌표: 미터, y 위. 스폰은 남쪽(+Z)에서 북쪽(-Z)을 본다.
 */
import { box, type MapData } from '../../game/map';

const WALL_H = 4;

export const TEST_BOX_MAP: MapData = {
  id: 'test-box',
  name: '테스트 박스',
  boxes: [
    // 바닥과 외벽
    box(-20, -0.5, -20, 20, 0, 20, 'floor'),
    box(-20.5, 0, -20.5, 20.5, WALL_H, -20, 'wall'),
    box(-20.5, 0, 20, 20.5, WALL_H, 20.5, 'wall'),
    box(-20.5, 0, -20, -20, WALL_H, 20, 'wall'),
    box(20, 0, -20, 20.5, WALL_H, 20, 'wall'),

    // 상자: 0.9m(점프로 오름), 1.3m(앉아 점프로 오름)
    box(-3, 0, 8, -2, 0.9, 9, 'crate'),
    box(2, 0, 8, 3.2, 1.3, 9.2, 'crate'),

    // 문이 있는 벽(문 폭 2m, 높이 2.4m)
    box(-8, 0, -2.5, -2, 3.2, -2, 'concrete'),
    box(0, 0, -2.5, 4, 3.2, -2, 'concrete'),
    box(-2, 2.4, -2.5, 0, 3.2, -2, 'trim'),

    // 높이 3m 단상 + 계단 10단(단 높이 0.3m, 깊이 0.4m)
    box(8, 0, -6, 14, 3, 0, 'concrete'),
    ...Array.from({ length: 10 }, (_, i) => {
      const n = i + 1;
      return box(9, 0, (10 - n) * 0.4, 11, n * 0.3, (11 - n) * 0.4, 'trim');
    }),

    // 1.0m 틈(통과 가능한 최소 폭)
    box(12, 0, 6, 13, 3, 14, 'wall'),
    box(14, 0, 6, 15, 3, 14, 'wall'),

    // 높이 8m 탑(사다리로 오름, 뛰어내리면 낙하 피해)
    box(-14, 0, -14, -9, 8, -9, 'concrete'),

    // 얇은 나무 벽(총알 관통, E1-14) — 뒤에 허수아비가 있다
    box(-11, 0, 15.5, -10.9, 2.5, 19, 'plank', true),
  ],
  ladders: [{ min: [-12, 0, -9], max: [-11.2, 8.05, -8.7], normal: [0, 1] }],
  spawns: [
    { pos: [0, 0, 15], yaw: 0 },
    { pos: [-6, 0, 15], yaw: 0 },
  ],
  // 사격장: 스폰에서 서쪽(-X)을 보면 거리별 허수아비. yaw -90°면 +X(스폰 쪽)를 본다
  dummies: [
    { pos: [-8, 0, 12], yaw: -Math.PI / 2 },
    { pos: [-13, 0, 17], yaw: -Math.PI / 2 },
    { pos: [-15, 0, 6], yaw: -Math.PI / 2, crouched: true },
    { pos: [-17, 0, 11], yaw: -Math.PI / 2, move: { axis: 'z', min: 8, max: 14 } },
    { pos: [12, 3, -3], yaw: Math.PI },
  ],
};
