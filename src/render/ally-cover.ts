/**
 * 아군이 벽이나 연막에 가려졌나(§O O-6). 가려진 부분만 파란 실루엣으로 그리는데,
 * 다 보이는 아군에게까지 실루엣을 겹쳐 그리면 삼각형이 늘어 느려지므로 가려졌을 때만 켠다.
 */
import { throughSmoke } from '../game/bots';
import type { Aabb, Vec3 } from '../game/map';
import { firstBlock } from '../game/ray';
import type { Smoke } from '../game/throwables';

export type Cover = 'off' | 'wall' | 'smoke';

/** 몸의 어디를 살피나: 옆으로 -0.4·0·0.4m, 높이 발·허리·머리 */
const SIDES = [-0.4, 0, 0.4] as const;
const HEIGHTS = [0.1, 0.9, 1.7] as const;
/** 벽 검사는 이만큼마다(초). 연막은 가벼워서 매번 */
const EVERY = 0.1;

export function behindWall(boxes: readonly Aabb[], cam: Vec3, x: number, y: number, z: number): boolean {
  const flat = Math.hypot(x - cam[0], z - cam[2]) || 1;
  const rx = (z - cam[2]) / flat;
  const rz = -(x - cam[0]) / flat;
  for (const s of SIDES) {
    for (const h of HEIGHTS) {
      const dx = x + rx * s - cam[0];
      const dy = y + h - cam[1];
      const dz = z + rz * s - cam[2];
      const len = Math.hypot(dx, dy, dz) || 1;
      if (firstBlock(boxes, cam[0], cam[1], cam[2], dx / len, dy / len, dz / len, len, false) < len) return true;
    }
  }
  return false;
}

export class AllyCover {
  private readonly walls = new Map<number, { hidden: boolean; next: number }>();

  /** now는 초. 아군마다 조금씩 다른 때에 검사해 한 프레임에 몰리지 않게 한다 */
  get(id: number, now: number, boxes: readonly Aabb[], smokes: readonly Smoke[], cam: Vec3, x: number, y: number, z: number): Cover {
    if (throughSmoke(smokes, cam, [x, y + 1.1, z])) return 'smoke';
    let w = this.walls.get(id);
    if (!w) this.walls.set(id, (w = { hidden: false, next: 0 }));
    if (now >= w.next) {
      w.hidden = behindWall(boxes, cam, x, y, z);
      w.next = now + EVERY * (0.8 + (id % 5) * 0.1);
    }
    return w.hidden ? 'wall' : 'off';
  }
}
