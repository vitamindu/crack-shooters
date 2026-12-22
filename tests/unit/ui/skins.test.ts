import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EQUIPPED_SKINS,
  equippedSkinFor,
  loadEquippedSkins,
  saveEquippedSkins,
  skinsForWeapon,
} from '../../../src/data/skins';
import { createLoadout } from '../../../src/game/weapons';
import { resolveViewModelPose } from '../../../src/render/viewmodel';
import { ADS_RETICLE_SVG } from '../../../src/ui/hud';
import { KILL_BANNER_SKINS } from '../../../src/ui/kill-banner';

describe('무기 스킨 시스템 & 바이퍼 네온 펑크·프라임 · 랜서 밀리콘', () => {
  it('바이퍼는 네온 펑크·프라임, 랜서는 밀리콘을 선택할 수 있고 다른 무기는 기본만 허용한다', () => {
    expect(skinsForWeapon('viper').map((s) => s.id)).toEqual(['default', 'neon_punk', 'prime']);
    expect(skinsForWeapon('lancer').map((s) => s.id)).toEqual(['default', 'milicon']);
    expect(skinsForWeapon('buzz').map((s) => s.id)).toEqual(['default']);
  });

  it('장착 스킨을 저장하고 복원하며 허용되지 않는 조합은 기본으로 폴백한다', () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    };
    saveEquippedSkins({ viper: 'prime', lancer: 'default' }, fakeStorage);
    expect(loadEquippedSkins(fakeStorage).viper).toBe('prime');
    expect(loadEquippedSkins(fakeStorage).lancer).toBe('default');

    // 허용되지 않는 전용 스킨 조합은 기본으로 폴백한다
    expect(equippedSkinFor({ lancer: 'neon_punk' }, 'lancer').id).toBe('default');
    expect(equippedSkinFor({ lancer: 'prime' }, 'lancer').id).toBe('default');
    expect(equippedSkinFor({ viper: 'milicon' }, 'viper').id).toBe('default');
    expect(equippedSkinFor(DEFAULT_EQUIPPED_SKINS, 'viper').id).toBe('neon_punk');
    expect(equippedSkinFor(DEFAULT_EQUIPPED_SKINS, 'lancer').id).toBe('milicon');
    // 전용 총성·처치음이 스킨에 연결돼 있다
    expect(equippedSkinFor({ viper: 'prime' }, 'viper')).toMatchObject({ soundPreset: 'prime', killSound: 'prime' });
    expect(equippedSkinFor(DEFAULT_EQUIPPED_SKINS, 'lancer')).toMatchObject({ soundPreset: 'milicon', killSound: 'milicon' });
  });

  it('네온 펑크·프라임·밀리콘 킬 배너의 겉면 이펙트 개수가 1~5킬과 1:1로 일치한다', () => {
    for (const id of ['neon_punk', 'prime', 'milicon'] as const) {
      const skin = KILL_BANNER_SKINS[id];
      for (let kills = 1; kills <= 5; kills++) {
        const svg = skin.renderSvg(kills, kills === 5);
        const count = (svg.match(/class="kb-fx"/g) ?? []).length;
        expect(count).toBe(kills);
        expect(svg).toContain(`data-skin="${id}"`);
      }
    }
  });

  it('스킨별 ADS 레티클 SVG가 구분되어 매핑된다', () => {
    expect(equippedSkinFor(DEFAULT_EQUIPPED_SKINS, 'viper').adsReticle).toBe('neon_punk');
    expect(equippedSkinFor({ viper: 'prime' }, 'viper').adsReticle).toBe('prime');
    expect(equippedSkinFor(DEFAULT_EQUIPPED_SKINS, 'lancer').adsReticle).toBe('milicon');
    expect(equippedSkinFor(DEFAULT_EQUIPPED_SKINS, 'buzz').adsReticle).toBe('default');
    expect(ADS_RETICLE_SVG.default).toContain('data-reticle="default"');
    expect(ADS_RETICLE_SVG.neon_punk).toContain('data-reticle="neon_punk"');
    expect(ADS_RETICLE_SVG.prime).toContain('data-reticle="prime"');
    expect(ADS_RETICLE_SVG.milicon).toContain('data-reticle="milicon"');
  });

  it('뷰모델 포즈는 장착한 바이퍼(네온 펑크/프라임)·랜서(밀리콘) 스킨을 적용한다', () => {
    const viperPose = resolveViewModelPose(
      { p: { alive: true, vx: 0, vz: 0, grounded: true }, loadout: createLoadout('viper', 'spark', false), plantingProgress: null },
      null,
      DEFAULT_EQUIPPED_SKINS,
    );
    expect(viperPose.skin).toBe('neon_punk');

    const primePose = resolveViewModelPose(
      { p: { alive: true, vx: 0, vz: 0, grounded: true }, loadout: createLoadout('viper', 'spark', false), plantingProgress: null },
      null,
      { viper: 'prime' },
    );
    expect(primePose.skin).toBe('prime');

    const lancerPose = resolveViewModelPose(
      { p: { alive: true, vx: 0, vz: 0, grounded: true }, loadout: createLoadout('lancer', 'spark', false), plantingProgress: null },
      null,
      DEFAULT_EQUIPPED_SKINS,
    );
    expect(lancerPose.skin).toBe('milicon');
  });
});

describe('어둠 카람빗(H1-8, v0.10.4)', () => {
  it('칼에만 낄 수 있고 칼에 기본 장착된다', async () => {
    const { canEquipSkin, loadEquippedSkins, equippedSkinFor } = await import('../../../src/data/skins');
    expect(canEquipSkin('void_karambit', 'knife')).toBe(true);
    expect(canEquipSkin('void_karambit', 'viper')).toBe(false);
    expect(equippedSkinFor(loadEquippedSkins(null), 'knife').id).toBe('void_karambit');
  });
});
