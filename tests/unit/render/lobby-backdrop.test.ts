import { describe, expect, it } from 'vitest';
import { lobbyCameraPose } from '../../../src/render/lobby-backdrop';

describe('lobbyCameraPose', () => {
  it('시간에 따라 유한한 좌표와 하향 시선 각도를 반환한다', () => {
    for (let t = 0; t <= 80; t += 4) {
      const { pose, fov } = lobbyCameraPose(t);
      expect(Number.isFinite(pose.x)).toBe(true);
      expect(Number.isFinite(pose.y)).toBe(true);
      expect(Number.isFinite(pose.z)).toBe(true);
      expect(Number.isFinite(pose.yaw)).toBe(true);
      expect(Number.isFinite(pose.pitch)).toBe(true);
      expect(pose.y).toBeGreaterThan(10);
      expect(pose.pitch).toBeLessThan(0);
      expect(fov).toBeGreaterThan(40);
      expect(fov).toBeLessThan(80);
    }
  });

  it('시간이 흐르면 카메라가 궤도를 따라 이동한다', () => {
    const a = lobbyCameraPose(0).pose;
    const b = lobbyCameraPose(10).pose;
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(5);
  });
});
