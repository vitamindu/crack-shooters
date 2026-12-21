/**
 * 점대칭(원점 기준 180° 회전) 맵의 웨이포인트를 반쪽만 적어 전체로 만든다.
 * 반쪽 노드 id 앞에 'S_'(적은 그대로)·'N_'(돌린 쪽)를 붙인다.
 * 연결선 끝에 '~'를 붙이면 반대쪽 반의 노드를 뜻한다(예: ['R', '~WL']).
 */
import type { NavGraph, NavNode } from '../../game/map';

export type HalfNode = readonly [id: string, x: number, y: number, z: number];

export function pointMirrorNav(half: readonly HalfNode[], links: readonly (readonly [string, string])[]): NavGraph {
  const nodes: NavNode[] = [];
  for (const [id, x, y, z] of half) nodes.push({ id: `S_${id}`, pos: [x, y, z] });
  for (const [id, x, y, z] of half) nodes.push({ id: `N_${id}`, pos: [x === 0 ? 0 : -x, y, z === 0 ? 0 : -z] });
  const ref = (side: 'S' | 'N', name: string): string => {
    if (!name.startsWith('~')) return `${side}_${name}`;
    return `${side === 'S' ? 'N' : 'S'}_${name.slice(1)}`;
  };
  const out: [string, string][] = [];
  const seen = new Set<string>();
  for (const [a, b] of links) {
    for (const side of ['S', 'N'] as const) {
      const pa = ref(side, a);
      const pb = ref(side, b);
      const key = pa < pb ? `${pa}|${pb}` : `${pb}|${pa}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push([pa, pb]);
    }
  }
  return { nodes, links: out };
}
