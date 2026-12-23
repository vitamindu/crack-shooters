/**
 * 폭탄을 설치할 수 있는 바닥 조각들. 화면의 지점 표시를 이것으로 그려서 표시와 판정이 항상 같다.
 * (판정: 발 위치가 site.zone 안. match.ts inZone)
 */
import { PLAYER_SHAPE } from '../data/movement';
import type { BombSite, MapBox } from './map';

export interface FloorPatch {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y: number;
}

export function siteFloors(boxes: readonly MapBox[], site: BombSite): FloorPatch[] {
  const { min, max } = site.zone;
  const near = boxes.filter((b) => b.max[0] > min[0] && b.min[0] < max[0] && b.max[2] > min[2] && b.min[2] < max[2]);
  // 상자 모서리마다 자르면 칸 하나 안에서는 바닥 높이가 바뀌지 않는다
  const cuts = (axis: 0 | 2): number[] => {
    const all = [min[axis], max[axis]];
    for (const b of near) for (const v of [b.min[axis], b.max[axis]]) if (v > min[axis] && v < max[axis]) all.push(v);
    return [...new Set(all)].sort((a, b) => a - b);
  };
  const xs = cuts(0);
  const zs = cuts(2);
  const out: FloorPatch[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    for (let k = 0; k + 1 < zs.length; k++) {
      const x0 = xs[i]!;
      const x1 = xs[i + 1]!;
      const z0 = zs[k]!;
      const z1 = zs[k + 1]!;
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const here = near.filter((b) => cx > b.min[0] && cx < b.max[0] && cz > b.min[2] && cz < b.max[2]);
      for (const y of new Set(here.map((b) => b.max[1]))) {
        if (y < min[1] || y > max[1]) continue;
        // 앉아서도 못 들어가는 자리(벽 속, 낮은 천장 밑)는 뺀다
        if (here.some((b) => b.max[1] > y + 1e-4 && b.min[1] < y + PLAYER_SHAPE.crouchHeight)) continue;
        out.push({ x0, z0, x1, z1, y });
      }
    }
  }
  return out;
}
