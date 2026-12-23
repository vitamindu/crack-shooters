/** 설치·해체 진행도를 보고 소리 낼 순간을 고른다(내 것·남의 것·온라인 모두 같은 방법, H1-7) */
import { BOMB_MODE } from '../data/match';
import type { BombState } from '../game/match';

export type BombWork = 'plant' | 'defuse';

export interface BombCue {
  kind: BombWork;
  /** 하고 있는 사람 */
  by: number;
  /** 막 시작했다 */
  start: boolean;
  /** 진행 0..1 */
  progress: number;
}

/** 소리 간격(초): 설치는 빠른 자판, 해체는 느린 공구질 */
export const BOMB_CUE_EVERY = { plant: 0.25, defuse: 0.5 } as const;

export class BombCues {
  private kind: BombWork | null = null;
  private step = -1;

  update(b: Pick<BombState, 'status' | 'carrier' | 'defuser' | 'plantProgress' | 'defuseProgress'> | null): BombCue | null {
    const plant = b !== null && b.status === 'carried' && b.carrier !== null && b.plantProgress > 0;
    const defuse = b !== null && b.status === 'planted' && b.defuser !== null && b.defuseProgress > 0;
    if (!b || (!plant && !defuse)) {
      this.kind = null;
      this.step = -1;
      return null;
    }
    const kind: BombWork = plant ? 'plant' : 'defuse';
    const done = plant ? b.plantProgress : b.defuseProgress;
    const step = Math.floor(done / BOMB_CUE_EVERY[kind] + 1e-6);
    const start = kind !== this.kind || step < this.step;
    if (!start && step === this.step) return null;
    this.kind = kind;
    this.step = step;
    return { kind, by: (plant ? b.carrier : b.defuser)!, start, progress: Math.min(1, done / (plant ? BOMB_MODE.plantTime : BOMB_MODE.defuseTime)) };
  }
}
