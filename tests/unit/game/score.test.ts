import { describe, expect, it } from 'vitest';
import { matchWinner, sideFor } from '../../../src/game/score';

describe('진영 (D5, D2-6)', () => {
  it('정규 1~6은 시작 진영, 7~12는 반대', () => {
    expect(sideFor(1, 'attack')).toBe('attack');
    expect(sideFor(6, 'attack')).toBe('attack');
    expect(sideFor(7, 'attack')).toBe('defend');
    expect(sideFor(12, 'attack')).toBe('defend');
  });
  it('연장은 시작할 때와 3라운드마다 교대', () => {
    expect(sideFor(13, 'attack')).toBe('attack');
    expect(sideFor(15, 'attack')).toBe('attack');
    expect(sideFor(16, 'attack')).toBe('defend');
    expect(sideFor(18, 'attack')).toBe('defend');
    expect(sideFor(19, 'attack')).toBe('attack');
    expect(sideFor(13, 'defend')).toBe('defend');
  });
});

describe('승리 조건 (D2, D-1, D2-6)', () => {
  it('정규: 먼저 7승', () => {
    expect(matchWinner({ us: 7, them: 0 }, 7)).toBe('us');
    expect(matchWinner({ us: 5, them: 7 }, 12)).toBe('them');
    expect(matchWinner({ us: 6, them: 5 }, 11)).toBeNull();
  });
  it('6:6이면 연장으로 간다', () => {
    expect(matchWinner({ us: 6, them: 6 }, 12)).toBeNull();
  });
  it('연장: 3승 이상 + 2점 차', () => {
    expect(matchWinner({ us: 8, them: 6 }, 14)).toBeNull(); // 연장 2:0
    expect(matchWinner({ us: 9, them: 6 }, 15)).toBe('us'); // 3:0
    expect(matchWinner({ us: 9, them: 7 }, 16)).toBe('us'); // 3:1
    expect(matchWinner({ us: 9, them: 8 }, 17)).toBeNull(); // 3:2
    expect(matchWinner({ us: 10, them: 8 }, 18)).toBe('us'); // 4:2
    expect(matchWinner({ us: 9, them: 9 }, 18)).toBeNull(); // 3:3
    expect(matchWinner({ us: 10, them: 9 }, 19)).toBeNull(); // 4:3
    expect(matchWinner({ us: 9, them: 11 }, 20)).toBe('them'); // 3:5
  });
});
