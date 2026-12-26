import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MATCH_MAPS } from '../../src/data/maps';
import { cratesFor, unpackModels } from '../../src/render/map-art';

const file = readFileSync(new URL('../../src/assets/map/props.bin', import.meta.url));
const models = unpackModels(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);

describe('맵 소품 모델', () => {
  it('묶은 파일을 풀면 모든 소품이 있고 삼각형 번호가 점 수를 넘지 않는다', () => {
    expect([...models.keys()].sort()).toEqual(['brazier', 'brazier_glow', 'crate', 'crate_cloth', 'crate_long', 'idol', 'palm', 'pot', 'pot_small']);
    for (const m of models.values()) {
      expect(m.index.length % 3).toBe(0);
      expect(Math.max(...m.index)).toBeLessThan(m.pos.length / 3);
    }
  });

  it('상자 모델의 겉모습은 모든 맵에서 충돌 상자와 거의 같다(보이는 엄폐 = 실제 엄폐)', () => {
    for (const map of MATCH_MAPS) {
      map.boxes.filter((b) => b.mat === 'crate').forEach((b, seed) => {
        const lo = [Infinity, Infinity, Infinity];
        const hi = [-Infinity, -Infinity, -Infinity];
        for (const c of cratesFor(b, seed)) {
          const m = models.get(c.model)!;
          const [cos, sin] = [Math.cos(c.turn), Math.sin(c.turn)];
          for (let i = 0; i < m.pos.length; i += 3) {
            const [x, y, z] = [m.pos[i]! * c.scale[0], m.pos[i + 1]! * c.scale[1], m.pos[i + 2]! * c.scale[2]];
            [c.at[0] + x * cos + z * sin, c.at[1] + y, c.at[2] - x * sin + z * cos].forEach((v, k) => {
              lo[k] = Math.min(lo[k]!, v);
              hi[k] = Math.max(hi[k]!, v);
            });
          }
        }
        for (let k = 0; k < 3; k++) {
          // 천과 쇠 장식만 조금 튀어나온다. 안쪽으로 들어가면(안 보이는 벽) 안 된다
          expect(lo[k]!).toBeLessThanOrEqual(b.min[k]! + 0.01);
          expect(hi[k]!).toBeGreaterThanOrEqual(b.max[k]! - 0.01);
          expect(b.min[k]! - lo[k]!).toBeLessThan(0.09);
          expect(hi[k]! - b.max[k]!).toBeLessThan(0.09);
        }
      });
    }
  });
});
