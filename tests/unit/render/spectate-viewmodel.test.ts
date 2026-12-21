import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../../../src/data/weapons';
import { createLoadout } from '../../../src/game/weapons';
import { resolveViewModelPose } from '../../../src/render/viewmodel';

describe('관전 시 1인칭 뷰모델 포즈 결정', () => {
  it('본인이 살아 있으면 본인 무기와 상태를 표시한다', () => {
    const selfLoadout = createLoadout('lancer', 'spark', false);
    const allyLoadout = createLoadout('viper', 'spark', false);
    const pose = resolveViewModelPose(
      { p: { alive: true, vx: 3, vz: 4, grounded: true }, loadout: selfLoadout, plantingProgress: null },
      { p: { alive: true, vx: 0, vz: 0, grounded: true }, loadout: allyLoadout, plantingProgress: 0.5 },
    );
    expect(pose.visible).toBe(true);
    expect(pose.weapon).toBe('lancer');
    expect(pose.speed).toBeCloseTo(5, 5);
    expect(pose.plantingProgress).toBeNull();
  });

  it('본인이 죽고 아군을 관전 중이면 아군의 총과 손을 표시한다', () => {
    const selfLoadout = createLoadout('lancer', 'spark', false);
    const allyLoadout = createLoadout('viper', 'spark', false);
    allyLoadout.primary!.reloading = true;
    const pose = resolveViewModelPose(
      { p: { alive: false, vx: 0, vz: 0, grounded: true }, loadout: selfLoadout, plantingProgress: null },
      { p: { alive: true, vx: 0, vz: 4.5, grounded: false }, loadout: allyLoadout, plantingProgress: 0.4 },
    );
    expect(pose.visible).toBe(true);
    expect(pose.weapon).toBe('viper');
    expect(pose.reloading).toBe(true);
    expect(pose.speed).toBeCloseTo(4.5, 5);
    expect(pose.grounded).toBe(false);
    expect(pose.plantingProgress).toBeCloseTo(0.4, 5);
  });

  it('본인이 죽고 관전할 아군이 없으면 뷰모델을 숨긴다', () => {
    const selfLoadout = createLoadout('lancer', 'spark', false);
    const pose = resolveViewModelPose(
      { p: { alive: false, vx: 0, vz: 0, grounded: true }, loadout: selfLoadout, plantingProgress: null },
      null,
    );
    expect(pose.visible).toBe(false);
    expect(pose.plantingProgress).toBeNull();
  });
});

describe('재장전 동작용 포즈(§H1-6)', () => {
  it('재장전 진행률·빈 탄창·한 발씩 여부를 넘긴다', () => {
    const lo = createLoadout('lancer', 'spark', false);
    const w = lo.primary!;
    w.reloading = true;
    w.mag = 0;
    w.reloadLeft = WEAPONS.lancer.reloadTime * 0.25;
    const pose = resolveViewModelPose({ p: { alive: true, vx: 0, vz: 0, grounded: true }, loadout: lo, plantingProgress: null }, null);
    expect(pose.reloadProgress).toBeCloseTo(0.75, 5);
    expect(pose.reloadEmpty).toBe(true);
    expect(pose.reloadPerShell).toBe(false);
  });

  it('재장전 중이 아니면 진행률은 0', () => {
    const lo = createLoadout('breacher', 'spark', false);
    const pose = resolveViewModelPose({ p: { alive: true, vx: 0, vz: 0, grounded: true }, loadout: lo, plantingProgress: null }, null);
    expect(pose.reloadProgress).toBe(0);
    expect(pose.reloadPerShell).toBe(true);
  });
});
