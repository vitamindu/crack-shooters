import { describe, expect, it } from 'vitest';
import { BombCues, type BombCue } from '../../../src/audio/bomb-cues';

const idle = { status: 'carried' as const, carrier: 3, defuser: null, plantProgress: 0, defuseProgress: 0 };

describe('설치·해체 소리 순간', () => {
  it('설치 3초 동안 고르게 울리고 처음만 시작 소리다', () => {
    const c = new BombCues();
    const out: BombCue[] = [];
    for (let i = 1; i <= 178; i++) { const q = c.update({ ...idle, plantProgress: i / 60 }); if (q) out.push(q); }
    expect(out).toHaveLength(12);
    expect(out.filter((q) => q.start)).toHaveLength(1);
    expect(out.every((q) => q.kind === 'plant' && q.by === 3)).toBe(true);
  });

  it('멈췄다 다시 하면 시작 소리부터 난다. 해체는 해체한 사람 것으로 알린다', () => {
    const c = new BombCues();
    const d = { ...idle, status: 'planted' as const, carrier: null, defuser: 7 };
    expect(c.update({ ...d, defuseProgress: 0.02 })).toMatchObject({ kind: 'defuse', by: 7, start: true });
    expect(c.update({ ...d, defuseProgress: 0.3 })).toBeNull();
    expect(c.update({ ...d, defuseProgress: 0.6 })).toMatchObject({ start: false });
    expect(c.update({ ...d, defuser: null, defuseProgress: 0 })).toBeNull();
    expect(c.update({ ...d, defuseProgress: 0.02 })).toMatchObject({ start: true });
    expect(c.update(null)).toBeNull();
  });
});
