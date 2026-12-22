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

describe('무기 스킨 시스템 & 바이퍼 네온 펑크', () => {
  it('바이퍼는 기본과 네온 펑크 스킨을 선택할 수 있고 다른 무기는 기본만 허용한다', () => {
    expect(skinsForWeapon('viper').map((s) => s.id)).toEqual(['default', 'neon_punk']);
    expect(skinsForWeapon('lancer').map((s) => s.id)).toEqual(['default']);
  });

  it('장착 스킨을 저장하고 복원하며 허용되지 않는 조합은 기본으로 폴백한다', () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    };
    saveEquippedSkins({ viper: 'default' }, fakeStorage);
    expect(loadEquippedSkins(fakeStorage).viper).toBe('default');

    // 바이퍼 전용 스킨을 랜서에 강제 주입해도 기본으로 폴백한다
    expect(equippedSkinFor({ lancer: 'neon_punk' }, 'lancer').id).toBe('default');
    expect(equippedSkinFor(DEFAULT_EQUIPPED_SKINS, 'viper').id).toBe('neon_punk');
  });

  it('네온 펑크 킬 배너의 겉면 이펙트 개수가 1~5킬과 1:1로 일치한다', () => {
    const skin = KILL_BANNER_SKINS.neon_punk;
    for (let kills = 1; kills <= 5; kills++) {
      const svg = skin.renderSvg(kills, kills === 5);
      const count = (svg.match(/class="kb-fx"/g) ?? []).length;
      expect(count).toBe(kills);
      expect(svg).toContain('data-skin="neon_punk"');
    }
  });

  it('스킨별 ADS 레티클 SVG가 구분되어 매핑된다', () => {
    expect(equippedSkinFor(DEFAULT_EQUIPPED_SKINS, 'viper').adsReticle).toBe('neon_punk');
    expect(equippedSkinFor(DEFAULT_EQUIPPED_SKINS, 'lancer').adsReticle).toBe('default');
    expect(ADS_RETICLE_SVG.default).toContain('data-reticle="default"');
    expect(ADS_RETICLE_SVG.neon_punk).toContain('data-reticle="neon_punk"');
  });

  it('뷰모델 포즈는 본인 바이퍼에 네온 펑크 스킨을 적용한다', () => {
    const selfLoadout = createLoadout('viper', 'spark', false);
    const pose = resolveViewModelPose(
      { p: { alive: true, vx: 0, vz: 0, grounded: true }, loadout: selfLoadout, plantingProgress: null },
      null,
      DEFAULT_EQUIPPED_SKINS,
    );
    expect(pose.skin).toBe('neon_punk');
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
