import { describe, expect, it } from 'vitest';
import { gyroToView } from '../../../src/ui/gyro';

/** 화면을 보고 있는 사람 기준으로 돌린 것(위로 젖힘·왼쪽으로 돌림)을 기기 축 회전으로 바꾼다 */
function device(up: number, left: number, angle: number): [number, number] {
  const a = (angle * Math.PI) / 180;
  // 기기가 시계 반대쪽으로 a만큼 돌아가 있으면 기기 x축은 화면의 (cos, sin), y축은 (-sin, cos)
  return [up * Math.cos(a) + left * Math.sin(a), -up * Math.sin(a) + left * Math.cos(a)];
}

describe('자이로 축(F2-5, O-16)', () => {
  it('기기를 어느 방향으로 들어도 화면 기준 위·왼쪽으로 움직인다', () => {
    for (const angle of [0, 90, 180, 270]) {
      const up = gyroToView(...device(30, 0, angle), angle);
      expect(up.pitch, `${angle} 위`).toBeCloseTo(30);
      expect(up.yaw, `${angle} 위`).toBeCloseTo(0);
      const left = gyroToView(...device(0, 30, angle), angle);
      expect(left.pitch, `${angle} 왼쪽`).toBeCloseTo(0);
      expect(left.yaw, `${angle} 왼쪽`).toBeCloseTo(30);
    }
  });

  it('가로(90도)로 든 태블릿: 기기 x축 회전이 좌우, y축 회전이 상하가 된다', () => {
    const v = gyroToView(10, 0, 90);
    expect(v.yaw).toBeCloseTo(10);
    expect(v.pitch).toBeCloseTo(0);
    expect(gyroToView(0, 10, 90).pitch).toBeCloseTo(-10);
  });
});
