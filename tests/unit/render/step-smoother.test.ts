import { describe, expect, it } from 'vitest';
import { TEST_BOX_MAP } from '../../../src/data/maps/test-box';
import { SIM } from '../../../src/data/movement';
import { worldFromMap } from '../../../src/game/map';
import { createPlayer, emptyInput, stepPlayer } from '../../../src/game/player';
import { StepSmoother } from '../../../src/render/step-smoother';

describe('계단 카메라 보정', () => {
  it('테스트 맵 계단을 뛰어 올라갈 때 카메라 높이가 한 프레임에 크게 튀지 않는다', () => {
    const world = worldFromMap(TEST_BOX_MAP);
    // 계단 아래(x 10, z 5)에서 -Z(계단 위쪽)로 달린다
    const s = createPlayer({ pos: [10, 0, 5], yaw: 0 });
    const smoother = new StepSmoother();
    const dt = 1 / SIM.tickRate;
    let lastFoot = s.y;
    let lastCam = s.y;
    let maxFootJump = 0;
    let maxCamJump = 0;
    for (let i = 0; i < 120; i++) {
      for (const e of stepPlayer(world, s, { ...emptyInput(), moveY: 1 }, dt)) {
        if (e.type === 'step') smoother.onStep(e.dy);
      }
      smoother.update(dt);
      const cam = s.y + smoother.offset;
      maxFootJump = Math.max(maxFootJump, Math.abs(s.y - lastFoot));
      maxCamJump = Math.max(maxCamJump, Math.abs(cam - lastCam));
      lastFoot = s.y;
      lastCam = cam;
    }
    expect(s.y).toBeCloseTo(3, 6); // 단상 위
    expect(maxFootJump).toBeGreaterThanOrEqual(0.29); // 판정은 한 칸씩 오른다
    expect(maxCamJump).toBeLessThan(0.1); // 카메라는 부드럽다
  });

  it('시간이 지나면 보정이 0으로 돌아온다', () => {
    const sm = new StepSmoother();
    sm.onStep(0.3);
    sm.update(1);
    expect(Math.abs(sm.offset)).toBeLessThan(1e-3);
  });
});
