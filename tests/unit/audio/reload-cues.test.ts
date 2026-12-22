import { describe, expect, it } from 'vitest';
import { FOLEY, renderFoley, type FoleyKind } from '../../../src/audio/foley';
import { ReloadCues, type ReloadState } from '../../../src/audio/reload-cues';

const base: ReloadState = { weapon: 'lancer', reloading: true, progress: 0, empty: false, perShell: false };
/** 진행을 조금씩 올리며 난 소리를 모은다 */
function play(c: ReloadCues, s: Partial<ReloadState>, from: number, to: number, step = 0.01): FoleyKind[] {
  const out: FoleyKind[] = [];
  for (let p = from; p <= to; p += step) out.push(...c.update({ ...base, ...s, progress: p }));
  return out;
}

describe('장전 소리 때 맞추기(L1)', () => {
  it('탄이 남은 장전: 탄창 빼기 → 끼우기, 한 번씩만', () => {
    const c = new ReloadCues();
    expect(play(c, {}, 0, 0.99)).toEqual(['magOut', 'magIn']);
    expect(c.update({ ...base, reloading: false })).toEqual([]);
  });

  it('프라임은 끼우기 직전에 톡 소리가 하나 더 난다', () => {
    expect(play(new ReloadCues(), { tap: true }, 0, 0.99)).toEqual(['magOut', 'magTap', 'magIn']);
  });

  it('빈 탄창 장전: 끝에 노리쇠를 당겼다 놓는다', () => {
    expect(play(new ReloadCues(), { empty: true }, 0, 0.99)).toEqual(['magOut', 'magIn', 'boltBack', 'boltForward']);
  });

  it('도중에 무기를 바꾸면 남은 소리는 안 나고, 다시 장전하면 처음부터', () => {
    const c = new ReloadCues();
    play(c, {}, 0, 0.5);
    expect(c.update({ ...base, weapon: 'spark', reloading: false })).toEqual([]);
    expect(play(c, {}, 0, 0.3)).toEqual(['magOut']);
  });

  it('프레임이 끊겨 끝을 놓치면 마지막 소리만 낸다', () => {
    const c = new ReloadCues();
    play(c, { empty: true }, 0, 0.8);
    expect(c.update({ ...base, reloading: false, empty: false })).toEqual(['boltForward']);
  });

  it('한 발씩 넣는 총은 여기서 소리를 내지 않는다', () => {
    expect(play(new ReloadCues(), { weapon: 'breacher', perShell: true, empty: true }, 0, 0.99)).toEqual([]);
  });

  it('구운 소리는 찢어지지 않고 짧다', () => {
    for (const k of Object.keys(FOLEY) as FoleyKind[]) {
      const x = renderFoley(k, 32000, 311);
      expect(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.951), k).toBe(true);
      expect(x.length / 32000, k).toBeLessThan(0.45);
      expect(Math.abs(x[x.length - 1]!), k).toBeLessThan(0.01);
    }
  });
});
