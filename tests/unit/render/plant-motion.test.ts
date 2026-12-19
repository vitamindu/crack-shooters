import { describe, expect, it } from 'vitest';
import { plantPose } from '../../../src/render/viewmodel';

describe('plantPose (폭탄 설치 1인칭 모션)', () => {
  it('진행률 0→1 전 구간에서 유한한 포즈를 반환한다', () => {
    for (let i = 0; i <= 20; i++) {
      const p = plantPose(i / 20);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
      expect(Number.isFinite(p.rx)).toBe(true);
      expect(Number.isFinite(p.handX)).toBe(true);
      expect(Number.isFinite(p.handY)).toBe(true);
    }
  });

  it('초반에 아래에서 들어 올리고, 중반에 타이핑하며 LED가 점멸하고, 후반에 바닥으로 내려놓는다', () => {
    const start = plantPose(0);
    const raised = plantPose(0.14);
    expect(raised.y).toBeGreaterThan(start.y);

    // 중반 타이핑 구간에서 LED 켜짐과 꺼짐이 모두 나타난다
    let sawOn = false;
    let sawOff = false;
    for (let u = 0.15; u < 0.83; u += 0.01) {
      const p = plantPose(u);
      if (p.ledOn) sawOn = true;
      else sawOff = true;
    }
    expect(sawOn).toBe(true);
    expect(sawOff).toBe(true);

    // 후반(0.84~1.0)에는 아래·앞쪽으로 내려놓는다
    const end = plantPose(1);
    expect(end.y).toBeLessThan(-0.2);
    expect(end.z).toBeLessThan(-0.1);
    expect(end.ledOn).toBe(true);
  });
});
