import { describe, expect, it, vi } from 'vitest';

// 나뭇결 텍스처는 캔버스가 필요하다(테스트 환경에는 없다)
vi.mock('../../../src/render/textures', () => ({ woodGrainTexture: () => null, neonPunkTexture: () => null, neonPunkMagTexture: () => null }));
import { WEAPONS, type WeaponId } from '../../../src/data/weapons';
import { buildViewModel, type GunRig } from '../../../src/render/models/weapons';

describe('1인칭 총 모델 부품(§H1-5, §H1-6)', () => {
  const guns: WeaponId[] = ['viper', 'lancer', 'buzz', 'longshot', 'breacher', 'spark', 'hammer'];
  for (const id of guns) {
    it(`${id}: 총구·배출구·노리쇠·탄창·왼팔이 있다`, () => {
      const g = buildViewModel(id, WEAPONS[id].cls);
      for (const name of ['muzzle', 'eject', 'bolt', 'leftArm']) expect(g.getObjectByName(name), name).toBeTruthy();
      const rig = g.userData.rig as GunRig;
      expect(rig.travel).toBeGreaterThan(0);
      if (id !== 'breacher') expect(g.getObjectByName('mag')).toBeTruthy();
    });
  }

  it('바이퍼 네온 펑크 스킨도 같은 부품을 가진다', () => {
    const g = buildViewModel('viper', 'rifle', 'neon_punk');
    for (const name of ['muzzle', 'eject', 'bolt', 'mag', 'leftArm']) expect(g.getObjectByName(name), name).toBeTruthy();
  });

  it('움직이는 방식: 볼트액션·펌프·권총 슬라이드·연사', () => {
    const cycle = (id: WeaponId) => (buildViewModel(id, WEAPONS[id].cls).userData.rig as GunRig).cycle;
    expect(cycle('longshot')).toBe('bolt');
    expect(cycle('breacher')).toBe('pump');
    expect(cycle('spark')).toBe('slide');
    expect(cycle('lancer')).toBe('auto');
    expect((buildViewModel('breacher', 'shotgun').userData.rig as GunRig).shell).toBe(true);
  });

  it('칼은 꺼낼 때 도는 칼날 부품이 있다', () => {
    const knife = (Object.keys(WEAPONS) as WeaponId[]).find((id) => WEAPONS[id].cls === 'knife')!;
    const g = buildViewModel(knife, 'knife');
    expect(g.getObjectByName('blade')).toBeTruthy();
    expect((g.userData.rig as GunRig).cycle).toBe('none');
  });
});
