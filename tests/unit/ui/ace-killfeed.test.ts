import { describe, expect, it } from 'vitest';
import { AceTracker, killFeedPolarity } from '../../../src/ui/match-hud';

describe('에이스 판정(AceTracker) 및 킬로그 색상 방향', () => {
  it('폭파 모드: 한 라운드에서 5킬 달성 시 정확히 5번째 킬에서 에이스가 발동한다', () => {
    const t = new AceTracker();
    for (let i = 1; i <= 4; i++) {
      expect(t.record({ killer: '나', killerTeam: 'us', victim: `적 ${i}` }, 'bomb')).toBe(false);
    }
    expect(t.record({ killer: '나', killerTeam: 'us', victim: '적 5' }, 'bomb')).toBe(true);
    // 라운드 리셋 후 다시 1킬부터 시작
    t.reset();
    expect(t.record({ killer: '나', killerTeam: 'us', victim: '적 1' }, 'bomb')).toBe(false);
  });

  it('팀 데스매치: 사망 전 연속 5킬 시 에이스가 발동하고 사망하면 연속 카운트가 초기화된다', () => {
    const t = new AceTracker();
    for (let i = 1; i <= 3; i++) {
      expect(t.record({ killer: '나', killerTeam: 'us', victim: `적 ${i}` }, 'tdm')).toBe(false);
    }
    // 중간에 내가 사망하면 리셋
    expect(t.record({ killer: '적 1', killerTeam: 'them', victim: '나' }, 'tdm')).toBe(false);
    for (let i = 1; i <= 4; i++) {
      expect(t.record({ killer: '나', killerTeam: 'us', victim: `적 ${i}` }, 'tdm')).toBe(false);
    }
    expect(t.record({ killer: '나', killerTeam: 'us', victim: '적 5' }, 'tdm')).toBe(true);
  });

  it('자살·환경 사망은 에이스 카운트에 포함되지 않는다', () => {
    const t = new AceTracker();
    for (let i = 0; i < 6; i++) {
      expect(t.record({ killer: '나', killerTeam: null, victim: '나' }, 'bomb')).toBe(false);
    }
  });

  it('킬로그 색상 방향: 우리 팀 킬은 us-kill, 우리 팀 피격은 us-death(색상 반전), 환경은 world', () => {
    expect(killFeedPolarity({ killer: '나', killerTeam: 'us', victim: '적 1', victimTeam: 'them' })).toBe('us-kill');
    expect(killFeedPolarity({ killer: '적 1', killerTeam: 'them', victim: '아군 1', victimTeam: 'us' })).toBe('us-death');
    expect(killFeedPolarity({ killer: '나', killerTeam: null, victim: '나', victimTeam: 'us' })).toBe('world');
  });
});
