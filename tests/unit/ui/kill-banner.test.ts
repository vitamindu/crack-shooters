import { describe, expect, it } from 'vitest';
import { KILL_BANNER_SKINS, clampKillTier, outerEffectCount } from '../../../src/ui/kill-banner';

describe('kill-banner (킬 배너 스킨 및 겉면 이펙트 개수)', () => {
  it('킬 수 1~5에 대해 겉면 이펙트 개수가 정확히 1~5개로 일치한다', () => {
    for (let k = 1; k <= 5; k++) {
      expect(outerEffectCount(k)).toBe(k);
      const svg = KILL_BANNER_SKINS.default.renderSvg(k, false);
      expect(svg).toContain(`data-fx-count="${k}"`);
      const matches = svg.match(/class="kb-fx"/g) ?? [];
      expect(matches).toHaveLength(k);
    }
  });

  it('5킬을 넘겨도 최대 5단계(5개)로 유지된다', () => {
    expect(clampKillTier(8)).toBe(5);
    expect(outerEffectCount(8)).toBe(5);
  });

  it('헤드샷 여부에 따라 포인트 색상이 달라진다', () => {
    const bodySvg = KILL_BANNER_SKINS.default.renderSvg(1, false);
    const headSvg = KILL_BANNER_SKINS.default.renderSvg(1, true);
    expect(bodySvg).toContain('#ff4655');
    expect(headSvg).toContain('#fbbf24');
  });
});
