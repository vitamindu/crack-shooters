import { describe, expect, it } from 'vitest';
import { AceTracker, killFeedPolarity, romanStreak } from '../../../src/ui/match-hud';

describe('에이스 판정(AceTracker), 연속 킬 표기 및 킬로그 색상 방향', () => {
  it('폭파 모드: 라운드 킬 수를 누적하고 5번째 킬에서 에이스가 발동한다', () => {
    const t = new AceTracker();
    for (let i = 1; i <= 4; i++) {
      expect(t.record({ killer: '나', killerTeam: 'us', victim: `적 ${i}` }, 'bomb')).toEqual({ streak: i, isAce: false });
    }
    expect(t.record({ killer: '나', killerTeam: 'us', victim: '적 5' }, 'bomb')).toEqual({ streak: 5, isAce: true });
    t.reset();
    expect(t.record({ killer: '나', killerTeam: 'us', victim: '적 1' }, 'bomb')).toEqual({ streak: 1, isAce: false });
  });

  it('팀 데스매치: 사망 전 연속 5킬 시 에이스가 발동하고 사망하면 연속 카운트가 초기화된다', () => {
    const t = new AceTracker();
    for (let i = 1; i <= 3; i++) {
      expect(t.record({ killer: '나', killerTeam: 'us', victim: `적 ${i}` }, 'tdm')).toEqual({ streak: i, isAce: false });
    }
    expect(t.record({ killer: '적 1', killerTeam: 'them', victim: '나' }, 'tdm')).toEqual({ streak: 1, isAce: false });
    for (let i = 1; i <= 4; i++) {
      expect(t.record({ killer: '나', killerTeam: 'us', victim: `적 ${i}` }, 'tdm')).toEqual({ streak: i, isAce: false });
    }
    expect(t.record({ killer: '나', killerTeam: 'us', victim: '적 5' }, 'tdm')).toEqual({ streak: 5, isAce: true });
  });

  it('자살·환경 사망은 연속 킬 및 에이스 카운트에 포함되지 않는다', () => {
    const t = new AceTracker();
    for (let i = 0; i < 6; i++) {
      expect(t.record({ killer: '나', killerTeam: null, victim: '나' }, 'bomb')).toEqual({ streak: 0, isAce: false });
    }
  });

  it('3킬 이상 연속 킬 로마 숫자 변환(III, IV, V, VI)', () => {
    expect(romanStreak(1)).toBe('');
    expect(romanStreak(2)).toBe('');
    expect(romanStreak(3)).toBe('III');
    expect(romanStreak(4)).toBe('IV');
    expect(romanStreak(5)).toBe('V');
    expect(romanStreak(6)).toBe('VI');
  });

  it('킬로그 색상 방향: 우리 팀 킬은 us-kill, 우리 팀 피격은 us-death(색상 반전), 환경은 world', () => {
    expect(killFeedPolarity({ killer: '나', killerTeam: 'us', victim: '적 1', victimTeam: 'them' })).toBe('us-kill');
    expect(killFeedPolarity({ killer: '적 1', killerTeam: 'them', victim: '아군 1', victimTeam: 'us' })).toBe('us-death');
    expect(killFeedPolarity({ killer: '나', killerTeam: null, victim: '나', victimTeam: 'us' })).toBe('world');
  });
});
