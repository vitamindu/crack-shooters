import { describe, expect, it } from 'vitest';
import { KILL_BANNER_SKINS, clampKillTier, partAngles } from '../../../src/ui/kill-banner';

describe('kill-banner (킬 배너 스킨 및 겉면 이펙트 개수)', () => {
  it('파츠가 킬 수만큼 둘레에 고르게 놓인다(위 → 위아래 → 삼각형 → 동서남북 → 오각형 → 육각형)', () => {
    expect(partAngles(1)).toEqual([0]);
    expect(partAngles(2)).toEqual([0, 180]);
    expect(partAngles(3)).toEqual([0, 120, 240]);
    expect(partAngles(4)).toEqual([0, 90, 180, 270]);
    expect(partAngles(5)).toEqual([0, 72, 144, 216, 288]);
    expect(partAngles(6)).toEqual([0, 60, 120, 180, 240, 300]);
  });

  it('모든 스킨에서 파츠 수 = 킬 수, 6킬(오버킬)부터는 6개로 고정', () => {
    expect(clampKillTier(9)).toBe(6);
    for (const skin of Object.values(KILL_BANNER_SKINS)) {
      for (let k = 1; k <= 9; k++) {
        const svg = skin.renderSvg(k, false);
        expect(svg).toContain(`data-fx-count="${Math.min(6, k)}"`);
        expect(svg.match(/class="kb-fx"/g)).toHaveLength(Math.min(6, k));
      }
    }
  });

  it('헤드샷 처치면 가운데 막대 네 개로 된 빨간 X가 겹친다', () => {
    for (const skin of Object.values(KILL_BANNER_SKINS)) {
      expect(skin.renderSvg(1, false)).not.toContain('kb-head-x');
      expect(skin.renderSvg(1, true).match(/kb-head-x/g)).toHaveLength(4);
    }
  });
});
