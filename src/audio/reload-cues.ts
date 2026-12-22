/** 장전 동작의 진행에 맞춰 어떤 소리를 낼지 고른다. 때는 viewmodel의 장전 동작과 같다. */
import type { WeaponId } from '../data/weapons';
import type { FoleyKind } from './foley';

export interface ReloadState {
  weapon: WeaponId;
  reloading: boolean;
  /** 0~1 */
  progress: number;
  /** 탄창이 비었으면 끝에 노리쇠를 당긴다 */
  empty: boolean;
  perShell: boolean;
  /** 끼우기 직전의 '톡'도 낸다(프라임) */
  tap?: boolean;
}

/** [진행 정도, 소리, 비었을 때만] */
const CUES: readonly (readonly [number, FoleyKind, boolean])[] = [
  [0.11, 'magOut', false], [0.55, 'magTap', false], [0.71, 'magIn', false], [0.82, 'boltBack', true], [0.91, 'boltForward', true],
];

export class ReloadCues {
  private weapon: WeaponId | null = null;
  private progress = 0;
  private active = false;
  private empty = false;

  /** 매 프레임 부른다. 이번에 낼 소리들. 무기를 바꾸거나 장전이 끊기면 남은 소리는 안 난다 */
  update(s: ReloadState): FoleyKind[] {
    const same = this.active && s.weapon === this.weapon && s.reloading && s.progress >= this.progress;
    const from = same ? this.progress : 0;
    const finished = this.active && s.weapon === this.weapon && !s.reloading && this.progress > 0.7;
    let out: FoleyKind[] = [];
    if (!s.perShell && (s.reloading || finished)) {
      const to = finished ? 1 : s.progress;
      // 탄이 채워진 뒤에도 '비었던 장전'이었는지 기억한다
      const empty = finished ? this.empty : s.empty;
      for (const [at, kind, onlyEmpty] of CUES) {
        if (at > (finished ? this.progress : from) && at <= to && (!onlyEmpty || empty) && (kind !== 'magTap' || s.tap === true)) out.push(kind);
      }
    }
    // 프레임이 끊겨 끝을 놓쳤으면 한꺼번에 내지 않고 마지막 소리만
    if (finished) out = out.slice(-1);
    this.weapon = s.weapon;
    this.active = s.reloading;
    this.progress = s.reloading ? s.progress : 0;
    this.empty = s.empty;
    return out;
  }
}
