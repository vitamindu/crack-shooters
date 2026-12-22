/**
 * 지도에 적 찍기(D2-16): 나나 살아 있는 아군이 실제로 보는 적만 알린다(벽·연막·시야각 적용).
 * 놓친 적은 마지막으로 본 자리를 잠시 기억한다('?' 표시). 화면용이라 판정에는 쓰지 않는다.
 */
import type { World } from './map';
import { canSee } from './bots';
import type { Vec3 } from './map';
import { eyeHeight, type PlayerState } from './player';
import type { Smoke } from './throwables';

export const SPOTTING = {
  /** 시야를 다시 재는 간격(초) */
  interval: 0.1,
  /** 마지막으로 본 자리를 남겨 두는 시간(초) */
  memory: 10,
  /** 맵 끝에서 끝까지 */
  range: 200,
} as const;

export interface Watcher {
  p: PlayerState;
  yaw: number;
  /** 좌우 시야각(도) */
  fovDeg: number;
  /** 섬광에 눈이 멀었다 */
  blind: boolean;
}

export interface Spot {
  id: number;
  x: number;
  z: number;
  /** 지금 보인다. 아니면 마지막으로 본 자리 */
  seen: boolean;
}

export class EnemySpotter {
  private spots = new Map<number, { x: number; z: number; seen: boolean; at: number }>();
  private nextCheck = 0;

  reset(): void {
    this.spots.clear();
    this.nextCheck = 0;
  }

  /** 매 프레임 부른다. now = 초 */
  update(now: number, world: World, smokes: readonly Smoke[], watchers: readonly Watcher[], enemies: readonly { id: number; p: PlayerState }[]): Spot[] {
    const check = now >= this.nextCheck;
    if (check) this.nextCheck = now + SPOTTING.interval;
    const out: Spot[] = [];
    const known = new Set<number>();
    for (const { id, p } of enemies) {
      if (!p.alive) continue;
      known.add(id);
      let s = this.spots.get(id);
      if (check) {
        const seen = watchers.some((w) => {
          if (!w.p.alive || w.blind) return false;
          const eye: Vec3 = [w.p.x, w.p.y + eyeHeight(w.p), w.p.z];
          return canSee(world, smokes, eye, w.yaw, p, true, w.fovDeg, SPOTTING.range);
        });
        if (seen && !s) this.spots.set(id, (s = { x: p.x, z: p.z, seen, at: now }));
        else if (s) s.seen = seen;
      }
      if (!s) continue;
      if (s.seen) {
        s.x = p.x;
        s.z = p.z;
        s.at = now;
      } else if (now - s.at > SPOTTING.memory) {
        this.spots.delete(id);
        continue;
      }
      out.push({ id, x: s.x, z: s.z, seen: s.seen });
    }
    // 죽거나 나간 적은 바로 지운다
    for (const id of this.spots.keys()) if (!known.has(id)) this.spots.delete(id);
    return out;
  }
}
