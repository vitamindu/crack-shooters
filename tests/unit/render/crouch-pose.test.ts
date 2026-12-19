import { describe, expect, it } from 'vitest';
import { HITBOX } from '../../../src/data/hitbox';
import { crouchLegPose } from '../../../src/render/bots-view';

describe('캐릭터 앉기 하체 굴곡 자세', () => {
  const legH = HITBOX.leg.max[1] - HITBOX.leg.min[1];

  it('서 있을 때는 골반 하강과 관절 각도가 모두 0이다', () => {
    const p = crouchLegPose(legH, 0);
    expect(p.drop).toBe(0);
    expect(p.hipRx).toBe(0);
    expect(p.kneeRx).toBe(0);
  });

  it('앉았을 때 허벅지는 앞으로(+X), 무릎은 뒤로(-X) 접히며 발바닥이 지면(y=0)에 닿는다', () => {
    const p = crouchLegPose(legH, 1);
    expect(p.drop).toBeGreaterThan(0.35);
    expect(p.hipRx).toBeGreaterThan(0.5);
    expect(p.kneeRx).toBeCloseTo(-2 * p.hipRx, 6);

    // 허벅지(legH/2)와 정강이(legH/2)가 굽혀진 뒤 발바닥 y 좌표가 0에 밀착되는지 검증
    const thigh = legH / 2;
    const shin = legH / 2;
    const hipY = legH - p.drop;
    const footY = hipY - thigh * Math.cos(p.hipRx) - shin * Math.cos(p.hipRx + p.kneeRx);
    expect(footY).toBeCloseTo(0, 6);
  });
});
