import { describe, expect, it } from 'vitest';
import { BOT } from '../../../src/data/bots';
import { FALL_DAMAGE, MOVEMENT, PLAYER_SHAPE, fallDamage } from '../../../src/data/movement';
import { box } from '../../../src/game/map';
import { DT, player, run, world } from './helpers';

const speedOf = (s: { vx: number; vz: number }) => Math.hypot(s.vx, s.vz);

describe('속도 단계 (F1-2, F1-3)', () => {
  it('조이스틱 끝까지: 달리기 속도에 약 0.1초 안에 도달', () => {
    const w = world([]);
    const s = player();
    run(w, s, 0.1, { moveY: 1 });
    expect(speedOf(s)).toBeCloseTo(MOVEMENT.runSpeed, 1);
    expect(s.gait).toBe('run');
  });

  it('30%를 넘게만 밀면 달리기(뛰기가 기본)', () => {
    const w = world([]);
    const s = player();
    run(w, s, 0.5, { moveY: 0.35 });
    expect(speedOf(s)).toBeCloseTo(MOVEMENT.runSpeed, 5);
    expect(s.gait).toBe('run');
  });

  it('봇이 걸을 때 미는 정도는 걷기 범위 안이다', () => {
    expect(BOT.walkStick).toBeGreaterThan(MOVEMENT.stickDeadzone);
    expect(BOT.walkStick).toBeLessThanOrEqual(MOVEMENT.walkThreshold);
  });

  it('30% 이하로 밀면 걷기', () => {
    const w = world([]);
    const s = player();
    run(w, s, 0.5, { moveY: 0.25 });
    expect(speedOf(s)).toBeCloseTo(MOVEMENT.walkSpeed, 5);
    expect(s.gait).toBe('walk');
  });

  it('앉으면 앉아 이동 속도', () => {
    const w = world([]);
    const s = player();
    run(w, s, 0.5, { moveY: 1, crouch: true });
    expect(speedOf(s)).toBeCloseTo(MOVEMENT.crouchSpeed, 5);
    expect(s.gait).toBe('crouch');
  });

  it('yaw 0에서 앞으로 밀면 -Z로 간다', () => {
    const w = world([]);
    const s = player();
    run(w, s, 1, { moveY: 1 });
    expect(s.z).toBeLessThan(-4);
    expect(Math.abs(s.x)).toBeLessThan(1e-9);
  });

  it('손을 떼면 멈춘다', () => {
    const w = world([]);
    const s = player();
    run(w, s, 0.5, { moveY: 1 });
    run(w, s, 0.2);
    expect(speedOf(s)).toBe(0);
  });
});

describe('벽과 틈', () => {
  it('3초 동안 벽으로 달려도 통과하지 않는다', () => {
    const w = world([box(-5, 0, -3, 5, 3, -2.8, 'wall')]);
    const s = player();
    run(w, s, 3, { moveY: 1 });
    expect(s.z).toBeGreaterThanOrEqual(-2.8 + PLAYER_SHAPE.radius - 1e-6);
  });

  it('폭 1.0m 틈은 지나갈 수 있다', () => {
    const w = world([box(-1.5, 0, -10, -0.5, 3, -2, 'wall'), box(0.5, 0, -10, 1.5, 3, -2, 'wall')]);
    const s = player();
    run(w, s, 3, { moveY: 1 });
    expect(s.z).toBeLessThan(-10);
  });
});

describe('점프와 앉기 (F1-5, F1-6)', () => {
  it('평지 점프 최고 높이는 약 1.0m', () => {
    const w = world([]);
    const s = player();
    let peak = 0;
    run(w, s, DT, { jump: true });
    for (let i = 0; i < 60; i++) {
      run(w, s, DT);
      peak = Math.max(peak, s.y);
    }
    expect(peak).toBeGreaterThan(0.98);
    expect(peak).toBeLessThanOrEqual(MOVEMENT.jumpHeight + 1e-9);
    expect(s.grounded).toBe(true);
  });

  it('0.9m 상자는 점프로 오른다', () => {
    const w = world([box(-1, 0, -8, 1, 0.9, -1.5, 'crate')]);
    const s = player();
    run(w, s, 0.15, { moveY: 1 });
    run(w, s, 1, { moveY: 1, jump: true });
    run(w, s, 0.05);
    expect(s.y).toBeCloseTo(0.9, 6);
  });

  it('1.3m 상자는 그냥 점프로 못 오르고 앉아 점프로 오른다', () => {
    const crate = box(-1, 0, -8, 1, 1.3, -1.5, 'crate');
    const a = player();
    run(world([crate]), a, 0.15, { moveY: 1 });
    run(world([crate]), a, 1, { moveY: 1, jump: true });
    expect(a.y).toBeLessThan(0.01);

    const b = player();
    const w = world([crate]);
    run(w, b, 0.15, { moveY: 1 });
    run(w, b, 0.1, { moveY: 1, jump: true });
    run(w, b, 0.9, { moveY: 1, crouch: true });
    expect(b.y).toBeCloseTo(1.3, 6);
  });

  it('머리 위가 막혔으면 일어서지 않는다', () => {
    const w = world([box(-2, 1.5, -2, 2, 2, 2, 'trim')]);
    const s = player();
    run(w, s, 0.1, { crouch: true });
    expect(s.crouched).toBe(true);
    run(w, s, 0.1, { crouch: false });
    expect(s.crouched).toBe(true);
  });
});

describe('계단 (F1-7)', () => {
  it('0.3m 계단은 자동으로 올라간다', () => {
    const steps = Array.from({ length: 5 }, (_, i) => box(-1, 0, -2 - i * 0.4, 1, (i + 1) * 0.3, -2 - (i + 1) * 0.4, 'trim'));
    const w = world([...steps, box(-1, 0, -4, 1, 1.5, -12, 'trim')]);
    const s = player();
    run(w, s, 2, { moveY: 1 });
    expect(s.y).toBeCloseTo(1.5, 6);
    expect(s.z).toBeLessThan(-4);
  });

  it('계단을 오를 때 step 이벤트를 낸다(화면 보정용)', () => {
    const w = world([box(-1, 0, -3, 1, 0.3, -2, 'trim'), box(-1, 0, -3, 1, 0.3, -8, 'trim')]);
    const s = player();
    const events = run(w, s, 1, { moveY: 1 });
    const steps = events.filter((e) => e.type === 'step');
    expect(steps.length).toBe(1);
    expect(steps[0]).toMatchObject({ dy: 0.3 });
  });

  it('0.5m 턱은 자동으로 못 오른다', () => {
    const w = world([box(-1, 0, -3, 1, 0.5, -2, 'crate')]);
    const s = player();
    run(w, s, 1, { moveY: 1 });
    expect(s.y).toBe(0);
    expect(s.z).toBeCloseTo(-2 + PLAYER_SHAPE.radius, 5);
  });

  it('계단을 내려갈 때 바닥에 붙어 있다(낙하 피해 없음)', () => {
    const steps = Array.from({ length: 5 }, (_, i) => box(-1, 0, -2 - i * 0.4, 1, (5 - i) * 0.3, -2 - (i + 1) * 0.4, 'trim'));
    const w = world([box(-1, 0, 0, 1, 1.5, -2, 'trim'), ...steps]);
    const s = player(0, 1.5, -1);
    const events = run(w, s, 2, { moveY: 1 });
    expect(s.y).toBe(0);
    expect(events.filter((e) => e.type === 'land' && e.damage > 0)).toEqual([]);
  });
});

describe('사다리 (F1-7)', () => {
  const tower = box(-1, 0, -12, 1, 8, -4, 'concrete');
  const ladder = { min: [-0.4, 0, -4] as const, max: [0.4, 8.05, -3.7] as const, normal: [0, 1] as const };

  it('조이스틱 위로 끝까지 오른다', () => {
    const w = world([tower], [ladder]);
    const s = player(0, 0, -3.2);
    run(w, s, 3.2, { moveY: 1 });
    expect(s.y).toBeCloseTo(8, 6);
    expect(s.z).toBeLessThan(-4);
  });

  it('중간에서 손을 떼면 매달려 있다', () => {
    const w = world([tower], [ladder]);
    const s = player(0, 0, -3.2);
    run(w, s, 1, { moveY: 1 });
    const y = s.y;
    run(w, s, 1);
    expect(s.onLadder).toBe(true);
    expect(s.y).toBeCloseTo(y, 9);
  });

  it('점프하면 바깥으로 떨어진다', () => {
    const w = world([tower], [ladder]);
    const s = player(0, 0, -3.2);
    run(w, s, 1, { moveY: 1 });
    run(w, s, 2, { jump: true });
    expect(s.onLadder).toBe(false);
    expect(s.grounded).toBe(true);
    expect(s.z).toBeGreaterThan(-3);
  });
});

describe('낙하 피해 (F1-8)', () => {
  it('공식: 3.5m까지 0, 넘는 1m당 12', () => {
    expect(fallDamage(FALL_DAMAGE.safeHeight)).toBe(0);
    expect(fallDamage(8)).toBe(54);
    expect(fallDamage(12)).toBe(102);
  });

  it('3m 단상에서 떨어지면 피해 없음', () => {
    const w = world([box(-2, 0, -2, 2, 3, 2, 'concrete')]);
    const s = player(0, 3, 0);
    run(w, s, 2, { moveY: 1 });
    expect(s.y).toBe(0);
    expect(s.health).toBe(100);
  });

  it('8m에서 떨어지면 54 피해', () => {
    const w = world([box(-2, 0, -2, 2, 8, 2, 'concrete')]);
    const s = player(0, 8, 0);
    const events = run(w, s, 3, { moveY: 1 });
    expect(events.find((e) => e.type === 'land')).toMatchObject({ damage: 54 });
    expect(s.health).toBe(46);
  });

  it('13m에서 떨어지면 죽는다', () => {
    const w = world([box(-2, 0, -2, 2, 13, 2, 'concrete')]);
    const s = player(0, 13, 0);
    const events = run(w, s, 3, { moveY: 1 });
    expect(s.alive).toBe(false);
    expect(s.health).toBe(0);
    expect(events.some((e) => e.type === 'death')).toBe(true);
  });
});

describe('결정성', () => {
  it('같은 입력이면 같은 결과', async () => {
    const { TEST_BOX_MAP } = await import('../../../src/data/maps/test-box');
    const { worldFromMap } = await import('../../../src/game/map');
    const { createRng } = await import('../../../src/game/rng');
    const sim = () => {
      const w = worldFromMap(TEST_BOX_MAP);
      const s = player(0, 0, 15);
      const rng = createRng(123);
      for (let i = 0; i < 1200; i++) {
        if (i % 30 === 0) s.yaw = rng.range(-Math.PI, Math.PI);
        run(w, s, DT, { moveX: rng.range(-1, 1), moveY: rng.range(0, 1), jump: rng.next() < 0.03, crouch: rng.next() < 0.1 });
      }
      return [s.x, s.y, s.z, s.health];
    };
    expect(sim()).toEqual(sim());
  });
});

describe('든 무기에 따른 이동 속도(F1-15, v0.10.3)', () => {
  it('칼만 원래 달리기 속도, 무거운 총일수록 느리다', async () => {
    const { MOVE_SPEED } = await import('../../../src/data/weapons');
    expect(MOVE_SPEED.knife).toBe(1);
    expect(MOVE_SPEED.spark).toBeLessThan(1);
    expect(MOVE_SPEED.buzz).toBeLessThan(MOVE_SPEED.spark);
    expect(MOVE_SPEED.lancer).toBeLessThan(MOVE_SPEED.buzz);
    expect(MOVE_SPEED.longshot).toBeLessThan(MOVE_SPEED.lancer);
    for (const v of Object.values(MOVE_SPEED)) expect(v).toBeGreaterThan(0.8);
  });

  it('stepPlayer는 배율만큼 느리게 달리고, 걸음 모양은 그대로 달리기다', async () => {
    const { createPlayer, emptyInput, stepPlayer } = await import('../../../src/game/player');
    const { MOVEMENT } = await import('../../../src/data/movement');
    const world = { boxes: [{ min: [-50, -1, -50] as const, max: [50, 0, 50] as const }], ladders: [] };
    const top = (mul: number) => {
      const p = createPlayer({ pos: [0, 0, 0], yaw: 0 });
      for (let i = 0; i < 60; i++) stepPlayer(world, p, { ...emptyInput(), moveY: 1 }, 1 / 60, mul);
      return { v: Math.hypot(p.vx, p.vz), gait: p.gait };
    };
    expect(top(1).v).toBeCloseTo(MOVEMENT.runSpeed, 2);
    expect(top(0.88).v).toBeCloseTo(MOVEMENT.runSpeed * 0.88, 2);
    expect(top(0.88).gait).toBe('run');
  });
});
