/**
 * 에임 어시스트 판정(§F-2 F2-6): 화면 가운데 광선이 벽에 가리지 않은 상대 몸(판정보다 inflate만큼 넓게) 위에 있는가.
 * 화면 전용(감도만 낮춘다). 몸은 세운 원기둥으로 본다.
 */
import { PLAYER_SHAPE } from '../data/movement';
import type { World } from './map';
import { dirFromAngles, firstBlock } from './ray';

export interface AssistTarget {
  x: number;
  y: number;
  z: number;
  crouched: boolean;
  alive: boolean;
}

export function aimOnTarget(
  world: World, ex: number, ey: number, ez: number, yaw: number, pitch: number,
  targets: readonly AssistTarget[], inflate: number, maxRange: number,
): boolean {
  const [dx, dy, dz] = dirFromAngles(yaw, pitch);
  const flat = dx * dx + dz * dz;
  const r = PLAYER_SHAPE.radius + inflate;
  for (const t of targets) {
    if (!t.alive) continue;
    // 원기둥 축과 가장 가까운 곳(가로면 기준)
    const along = flat > 1e-6 ? ((t.x - ex) * dx + (t.z - ez) * dz) / flat : 0;
    if (along < 0 || along > maxRange) continue;
    if (Math.hypot(ex + dx * along - t.x, ez + dz * along - t.z) > r) continue;
    const y = ey + dy * along;
    const h = t.crouched ? PLAYER_SHAPE.crouchHeight : PLAYER_SHAPE.standHeight;
    if (y < t.y - inflate || y > t.y + h + inflate) continue;
    if (firstBlock(world.boxes, ex, ey, ez, dx, dy, dz, along, false) < along) continue;
    return true;
  }
  return false;
}
