import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MATCH_MAPS } from '../../../src/data/maps';
import { BAKE_H, BAKE_W, SUN_POS, layoutSun, sunUv, writeSunUv } from '../../../src/render/sun-bake';

describe('맵 빛 미리 굽기', () => {
  it('모든 맵의 면이 그림 한 장에 겹치지 않고 들어가고, 1m에 12칸 이상으로 또렷하다', () => {
    for (const m of MATCH_MAPS) {
      const { density, charts } = layoutSun(m.boxes);
      expect(density, m.id).toBeGreaterThanOrEqual(12);
      const used = new Uint8Array(BAKE_W * BAKE_H);
      let overlap = 0;
      for (const c of charts.flat()) {
        // 여백 6칸까지 포함해 겹치지 않는다
        for (let y = c.y - 6; y < c.y + c.h + 6; y++) {
          for (let x = c.x - 6; x < c.x + c.w + 6; x++) {
            if (x < 0 || y < 0 || x >= BAKE_W || y >= BAKE_H || used[y * BAKE_W + x]! > 0) overlap++;
            else used[y * BAKE_W + x] = 1;
          }
        }
      }
      expect(overlap, m.id).toBe(0);
    }
  });

  it('해는 +x·+y·+z 쪽에 있다(이 세 면만 굽는다)', () => {
    expect(SUN_POS.every((v) => v > 0)).toBe(true);
  });

  it('면의 끝은 자기 자리의 끝 칸 한가운데를 읽는다(옆 면이 새지 않는다)', () => {
    const b = { min: [1, 0, 2], max: [5, 3, 4] } as const;
    const { charts } = layoutSun([b]);
    const c = charts[0]![1];
    const [u0] = sunUv(b, c, [1, 3, 2]);
    const [u1] = sunUv(b, c, [5, 3, 4]);
    expect(u0 * BAKE_W).toBeCloseTo(c.x + 0.5);
    expect(u1 * BAKE_W).toBeCloseTo(c.x + c.w - 0.5);
    const g = new THREE.BoxGeometry(4, 3, 2).translate(3, 1.5, 3);
    writeSunUv(g, b, charts[0]!);
    expect(g.getAttribute('sunUv').count).toBe(g.getAttribute('position').count);
  });
});
