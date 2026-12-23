/** 지점 표시(siteFloors)와 설치 판정(site.zone)이 모든 폭파 맵에서 같다 */
import { describe, expect, it } from 'vitest';
import { MATCH_MAPS } from '../../../src/data/maps';
import { DUNEGATE_MAP } from '../../../src/data/maps/dunegate';
import { PLAYER_SHAPE } from '../../../src/data/movement';
import { isFree } from '../../../src/game/collision';
import { siteFloors } from '../../../src/game/site-floor';

describe('폭파 지점 표시', () => {
  for (const map of MATCH_MAPS) {
    for (const site of map.match!.sites) {
      it(`${map.id} ${site.id}: 설 수 있고 설치되는 자리는 모두 표시된다`, () => {
        const floors = siteFloors(map.boxes, site);
        const { min, max } = site.zone;
        let checked = 0;
        const missing: string[] = [];
        for (let x = min[0] + 0.13; x < max[0]; x += 0.5) {
          for (let z = min[2] + 0.13; z < max[2]; z += 0.5) {
            for (const b of map.boxes) {
              const y = b.max[1];
              if (x <= b.min[0] || x >= b.max[0] || z <= b.min[2] || z >= b.max[2] || y < min[1] || y > max[1]) continue;
              if (!isFree(map.boxes, x, y + 1e-3, z, PLAYER_SHAPE.radius, PLAYER_SHAPE.standHeight)) continue;
              checked++;
              // 1cm 깔개처럼 거의 같은 높이로 겹친 바닥은 위쪽 하나만 그린다
              if (!floors.some((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && Math.abs(f.y - y) < 0.05)) missing.push(`${x},${y},${z}`);
            }
          }
        }
        expect(checked).toBeGreaterThan(100);
        expect(missing).toEqual([]);
        // 거꾸로, 표시는 판정 구역 밖으로 나가지 않는다
        for (const f of floors) {
          expect(f.x0 >= min[0] && f.x1 <= max[0] && f.z0 >= min[2] && f.z1 <= max[2] && f.y >= min[1] && f.y <= max[1]).toBe(true);
        }
      });
    }
  }

  it('DUNEGATE A는 높은 지대(2.4m) 바닥에 표시된다', () => {
    const a = DUNEGATE_MAP.match!.sites.find((s) => s.id === 'A')!;
    const ys = siteFloors(DUNEGATE_MAP.boxes, a).map((f) => f.y);
    expect(Math.min(...ys)).toBeCloseTo(2.4, 6);
  });
});
