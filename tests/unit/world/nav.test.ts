import { describe, expect, it } from 'vitest';
import { MOVEMENT } from '../../../src/data/movement';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { SALTYARD_MAP } from '../../../src/data/maps/saltyard';
import { SHADE_MAP } from '../../../src/data/maps/shade';
import { DUNEGATE_MAP } from '../../../src/data/maps/dunegate';
import { TIDEWORKS_MAP } from '../../../src/data/maps/tideworks';
import { CINDERFORGE_MAP } from '../../../src/data/maps/cinderforge';
import { SUNSHRINE_MAP } from '../../../src/data/maps/sunshrine';
import { worldFromMap, type MapData } from '../../../src/game/map';
import { buildNav, findPath, nearestNode, nodeIndex } from '../../../src/game/nav';
import { createPlayer, emptyInput, stepPlayer } from '../../../src/game/player';
import { DT } from '../game/helpers';

const MAPS: MapData[] = [TWINROOF_MAP, SALTYARD_MAP, SHADE_MAP, DUNEGATE_MAP, TIDEWORKS_MAP, CINDERFORGE_MAP, SUNSHRINE_MAP];

describe.each(MAPS)('$id 웨이포인트', (map) => {
  const layout = map.match!;
  const nav = buildNav(layout.nav);
  const world = worldFromMap(map);

  it('모든 노드가 서로 이어져 있다', () => {
    for (let i = 1; i < nav.nodes.length; i++) expect(findPath(nav, 0, i), nav.nodes[i]!.id).not.toBeNull();
  });

  it('모든 노드는 바닥 위, 몸이 들어가는 자리다', () => {
    for (const nd of nav.nodes) {
      const p = createPlayer({ pos: nd.pos, yaw: 0 });
      for (let i = 0; i < 30; i++) stepPlayer(world, p, { ...emptyInput() }, DT);
      expect(Math.hypot(p.x - nd.pos[0], p.y - nd.pos[1], p.z - nd.pos[2]), nd.id).toBeLessThan(0.05);
    }
  });

  // 연결선마다 실제로 걸어서 도착하는지(양방향). 막히면 시간 안에 못 간다
  it.each(layout.nav.links.flatMap(([a, b]) => [[a, b], [b, a]]))('%s → %s 를 걸어갈 수 있다', (a, b) => {
    const from = nav.nodes[nodeIndex(nav, a)]!;
    const to = nav.nodes[nodeIndex(nav, b)]!;
    const p = createPlayer({ pos: from.pos, yaw: 0 });
    const len = Math.hypot(to.pos[0] - from.pos[0], to.pos[2] - from.pos[2]);
    const limit = len / MOVEMENT.runSpeed + 1.5;
    let t = 0;
    while (t < limit && Math.hypot(p.x - to.pos[0], p.z - to.pos[2]) > 0.3) {
      const yaw = Math.atan2(-(to.pos[0] - p.x), -(to.pos[2] - p.z));
      stepPlayer(world, p, { ...emptyInput(), yaw, moveY: 1 }, DT);
      t += DT;
    }
    expect(Math.hypot(p.x - to.pos[0], p.z - to.pos[2])).toBeLessThan(0.3);
    expect(Math.abs(p.y - to.pos[1])).toBeLessThan(0.35);
  });

  it('스폰에서 가까운 노드를 찾는다', () => {
    for (const side of ['attack', 'defend'] as const) {
      for (const s of layout.spawns[side]) {
        const i = nearestNode(nav, world, s.pos[0], s.pos[1], s.pos[2]);
        const nd = nav.nodes[i]!;
        expect(Math.hypot(nd.pos[0] - s.pos[0], nd.pos[2] - s.pos[2])).toBeLessThan(12);
      }
    }
  });

  it('양 지점의 설치 자리와 지킬 자리가 있다', () => {
    for (const site of layout.sites) {
      expect(nav.nodes.some((nd) => nd.hold?.area === site.id)).toBe(true);
      const plant = nav.nodes[nearestNode(nav, world, ...site.plant)]!;
      const { min, max } = site.zone;
      expect(plant.pos[0] >= min[0] && plant.pos[0] <= max[0] && plant.pos[2] >= min[2] && plant.pos[2] <= max[2]).toBe(true);
    }
  });
});
