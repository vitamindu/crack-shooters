import { describe, expect, it } from 'vitest';
import { TEST_BOX_MAP } from '../../../src/data/maps/test-box';
import { PLAYER_SHAPE, SIM } from '../../../src/data/movement';
import { worldFromMap } from '../../../src/game/map';
import { createPlayer, emptyInput, eyeHeight, stepPlayer, type PlayerInput } from '../../../src/game/player';

const DT = 1 / SIM.tickRate;
const world = worldFromMap(TEST_BOX_MAP);

/** 카메라와 총알이 같이 쓰는 눈(발 + eyeHeight)이 틱마다 얼마나 움직이는지 */
function run(ticks: number, input: (i: number) => Partial<PlayerInput>) {
  // 계단 아래(x 10, z 5)에서 -Z(계단 위쪽)를 본다
  const s = createPlayer({ pos: [10, 0, 5], yaw: 0 });
  let foot = s.y;
  let eye = s.y + eyeHeight(s);
  let maxFoot = 0;
  let maxEye = 0;
  for (let i = 0; i < ticks; i++) {
    stepPlayer(world, s, { ...emptyInput(), ...input(i) }, DT);
    maxFoot = Math.max(maxFoot, Math.abs(s.y - foot));
    maxEye = Math.max(maxEye, Math.abs(s.y + eyeHeight(s) - eye));
    foot = s.y;
    eye = s.y + eyeHeight(s);
  }
  return { s, maxFoot, maxEye };
}

describe('눈높이: 화면과 총알이 같은 값을 쓴다 (E1-6, F1-13)', () => {
  it('계단을 뛰어 오를 때 발은 한 칸씩, 눈은 부드럽게 오른다', () => {
    const r = run(120, () => ({ moveY: 1 }));
    expect(r.s.y).toBeCloseTo(3, 6); // 단상 위
    expect(r.maxFoot).toBeGreaterThanOrEqual(0.29);
    expect(r.maxEye).toBeLessThan(0.1);
  });

  it('앉고 일어설 때도 눈이 순간 이동하지 않고, 곧 제 높이가 된다', () => {
    const r = run(120, (i) => ({ crouch: i < 60 }));
    expect(r.maxEye).toBeLessThan(0.13);
    expect(eyeHeight(r.s)).toBeCloseTo(PLAYER_SHAPE.standEyeHeight, 3);
  });

  it('공중에서 앉으면 발만 올라가고 눈은 그대로다', () => {
    const r = run(12, (i) => ({ jump: i === 0, crouch: i >= 5 }));
    expect(r.s.crouched).toBe(true);
    expect(r.maxFoot).toBeGreaterThan(0.3);
    expect(r.maxEye).toBeLessThan(0.15);
  });
});
