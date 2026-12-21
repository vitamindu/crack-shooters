/**
 * 맵 규칙 자동 검사(docs/00-spec.md G5). 새 맵은 MAPS에 등록한다.
 * - 너무 좁은 틈(0 < 폭 < 1.0m) 금지
 * - 낮은 천장(디딜 수 있는 면 위 0 < 높이 < 2.0m) 금지
 * - 스폰은 빈 곳, 바닥 위
 */
import { describe, expect, it } from 'vitest';
import { TEST_BOX_MAP } from '../../../src/data/maps/test-box';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { SALTYARD_MAP } from '../../../src/data/maps/saltyard';
import { SHADE_MAP } from '../../../src/data/maps/shade';
import { DUNEGATE_MAP } from '../../../src/data/maps/dunegate';
import { TIDEWORKS_MAP } from '../../../src/data/maps/tideworks';
import { CINDERFORGE_MAP } from '../../../src/data/maps/cinderforge';
import { SUNSHRINE_MAP } from '../../../src/data/maps/sunshrine';
import { PLAYER_SHAPE } from '../../../src/data/movement';
import { isFree, moveVertical } from '../../../src/game/collision';
import type { Aabb, MapData } from '../../../src/game/map';

const MAPS: MapData[] = [TEST_BOX_MAP, TWINROOF_MAP, SALTYARD_MAP, SHADE_MAP, DUNEGATE_MAP, TIDEWORKS_MAP, CINDERFORGE_MAP, SUNSHRINE_MAP];
const MIN_GAP = 1.0;
const MIN_CLEARANCE = 2.0;
const E = 1e-6;

function rectGap(a: Aabb, b: Aabb): number {
  const gx = Math.max(0, a.min[0] - b.max[0], b.min[0] - a.max[0]);
  const gz = Math.max(0, a.min[2] - b.max[2], b.min[2] - a.max[2]);
  return Math.hypot(gx, gz);
}

/** 두 박스 사이 틈 한가운데 점 */
function gapMid(a: Aabb, b: Aabb, axis: 0 | 2): number {
  if (a.max[axis] <= b.min[axis]) return (a.max[axis] + b.min[axis]) / 2;
  if (b.max[axis] <= a.min[axis]) return (b.max[axis] + a.min[axis]) / 2;
  return (Math.max(a.min[axis], b.min[axis]) + Math.min(a.max[axis], b.max[axis])) / 2;
}

function contains(b: Aabb, x: number, y: number, z: number): boolean {
  return x > b.min[0] - E && x < b.max[0] + E && y > b.min[1] - E && y < b.max[1] + E && z > b.min[2] - E && z < b.max[2] + E;
}

function overlap1d(a0: number, a1: number, b0: number, b1: number): number {
  return Math.min(a1, b1) - Math.max(a0, b0);
}

for (const map of MAPS) {
  describe(`맵 규칙: ${map.id}`, () => {
    it('좁은 틈이 없다', () => {
      const bad: string[] = [];
      map.boxes.forEach((a, i) => {
        map.boxes.forEach((b, j) => {
          if (j <= i) return;
          if (overlap1d(a.min[1], a.max[1], b.min[1], b.max[1]) <= 0.01) return;
          const gap = rectGap(a, b);
          if (gap <= E || gap >= MIN_GAP - E) return;
          // 틈이 다른 박스로 채워져 있으면(계단 등) 문제없다
          const y = (Math.max(a.min[1], b.min[1]) + Math.min(a.max[1], b.max[1])) / 2;
          const x = gapMid(a, b, 0);
          const z = gapMid(a, b, 2);
          if (map.boxes.some((c, k) => k !== i && k !== j && contains(c, x, y, z))) return;
          bad.push(`#${i}-#${j} 틈 ${gap.toFixed(2)}m`);
        });
      });
      expect(bad).toEqual([]);
    });

    it('낮은 천장이 없다', () => {
      const bad: string[] = [];
      map.boxes.forEach((floor, i) => {
        map.boxes.forEach((ceil, j) => {
          if (i === j) return;
          const ox = overlap1d(floor.min[0], floor.max[0], ceil.min[0], ceil.max[0]);
          const oz = overlap1d(floor.min[2], floor.max[2], ceil.min[2], ceil.max[2]);
          if (ox <= 0.01 || oz <= 0.01) return;
          const clearance = ceil.min[1] - floor.max[1];
          if (clearance > E && clearance < MIN_CLEARANCE - E) bad.push(`#${i} 위 #${j} 높이 ${clearance.toFixed(2)}m`);
        });
      });
      expect(bad).toEqual([]);
    });

    it('스폰은 빈 곳이고 바닥 위다', () => {
      const r = PLAYER_SHAPE.radius;
      const h = PLAYER_SHAPE.standHeight;
      for (const sp of map.spawns) {
        const [x, y, z] = sp.pos;
        expect(isFree(map.boxes, x, y, z, r, h)).toBe(true);
        expect(moveVertical(map.boxes, x, y, z, r, h, -0.01).hitFloor).toBe(true);
      }
    });

    it('경기 배치: 양 진영 스폰·웨이포인트·설치 위치가 빈 곳이고 바닥 위다', () => {
      const m = map.match;
      if (!m) return;
      const r = PLAYER_SHAPE.radius;
      const h = PLAYER_SHAPE.standHeight;
      const spots: [string, readonly [number, number, number]][] = [
        ...m.spawns.attack.map((sp, i) => [`공격 스폰 ${i}`, sp.pos] as [string, readonly [number, number, number]]),
        ...m.spawns.defend.map((sp, i) => [`수비 스폰 ${i}`, sp.pos] as [string, readonly [number, number, number]]),
        ...m.nav.nodes.map((nd) => [`웨이포인트 ${nd.id}`, nd.pos] as [string, readonly [number, number, number]]),
        ...m.sites.map((st) => [`설치 ${st.id}`, st.plant] as [string, readonly [number, number, number]]),
      ];
      const bad = spots.filter(([, [x, y, z]]) => !isFree(map.boxes, x, y, z, r, h) || !moveVertical(map.boxes, x, y, z, r, h, -0.01).hitFloor);
      expect(bad.map(([n]) => n)).toEqual([]);
      for (const site of m.sites) {
        const [x, y, z] = site.plant;
        expect(contains(site.zone, x, y, z)).toBe(true);
      }
    });

    it('사다리 꼭대기에 디딜 곳이 있다', () => {
      for (const l of map.ladders) {
        const tops = map.boxes.filter((b) => Math.abs(b.max[1] - (l.max[1] - 0.05)) < 0.06 && rectGap(b, l) < E);
        expect(tops.length).toBeGreaterThan(0);
      }
    });
  });
}
