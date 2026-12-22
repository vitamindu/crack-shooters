import { describe, expect, it } from 'vitest';
import { MATCH_MAPS } from '../../../src/data/maps/index';
import { spawnYawAt } from '../../../src/game/match';

const gap = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('데스매치 부활 방향(O-2)', () => {
  it('모든 맵의 모든 스폰에서 상대 스폰 한가운데를 바라본다', () => {
    for (const map of MATCH_MAPS) {
      const s = map.match!.spawns;
      for (const [mine, foe] of [[s.attack, s.defend], [s.defend, s.attack]] as const) {
        const x = foe.reduce((a, p) => a + p.pos[0], 0) / foe.length;
        const z = foe.reduce((a, p) => a + p.pos[2], 0) / foe.length;
        for (const sp of mine) {
          const yaw = spawnYawAt(map, 'tdm', sp.pos[0], sp.pos[2])!;
          expect(gap(yaw, Math.atan2(sp.pos[0] - x, sp.pos[2] - z)), map.id).toBeLessThan(1e-6);
          expect(spawnYawAt(map, 'bomb', sp.pos[0], sp.pos[2])).toBe(sp.yaw);
        }
      }
    }
  });
  it('스폰 근처가 아니면 정하지 않는다', () => {
    expect(spawnYawAt(MATCH_MAPS[0]!, 'tdm', 999, 999)).toBeNull();
  });
});
