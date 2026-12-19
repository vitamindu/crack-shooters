/** 봇 길찾기: 웨이포인트 그래프 + A*(docs/00-spec.md K2). 순수 함수. */
import type { NavGraph, NavNode, Vec3, World } from './map';
import { firstBlock } from './ray';

export interface Nav {
  readonly nodes: readonly NavNode[];
  /** 노드 번호 → 이웃 번호 */
  readonly adj: readonly (readonly number[])[];
  readonly index: ReadonlyMap<string, number>;
}

export function buildNav(g: NavGraph): Nav {
  const index = new Map<string, number>();
  g.nodes.forEach((n, i) => {
    if (index.has(n.id)) throw new Error(`웨이포인트 id 중복: ${n.id}`);
    index.set(n.id, i);
  });
  const adj: number[][] = g.nodes.map(() => []);
  for (const [a, b] of g.links) {
    const ia = index.get(a);
    const ib = index.get(b);
    if (ia === undefined || ib === undefined) throw new Error(`없는 웨이포인트 연결: ${a}-${b}`);
    adj[ia]!.push(ib);
    adj[ib]!.push(ia);
  }
  return { nodes: g.nodes, adj, index };
}

export function nodeIndex(nav: Nav, id: string): number {
  const i = nav.index.get(id);
  if (i === undefined) throw new Error(`없는 웨이포인트: ${id}`);
  return i;
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], (a[1] - b[1]) * 2, a[2] - b[2]);
}

/** from → to 노드 번호 목록(from 제외, to 포함). 길이 없으면 null */
export function findPath(nav: Nav, from: number, to: number): number[] | null {
  if (from === to) return [];
  const n = nav.nodes.length;
  const g = new Array<number>(n).fill(Infinity);
  const came = new Array<number>(n).fill(-1);
  const closed = new Array<boolean>(n).fill(false);
  const goal = nav.nodes[to]!.pos;
  g[from] = 0;
  const open = [from];
  while (open.length > 0) {
    // 노드가 수십 개라 단순 선형 탐색으로 충분하다
    let bi = 0;
    let bf = Infinity;
    open.forEach((v, i) => {
      const f = g[v]! + dist(nav.nodes[v]!.pos, goal);
      if (f < bf) {
        bf = f;
        bi = i;
      }
    });
    const cur = open.splice(bi, 1)[0]!;
    if (cur === to) break;
    closed[cur] = true;
    for (const nb of nav.adj[cur]!) {
      if (closed[nb]) continue;
      const cost = g[cur]! + dist(nav.nodes[cur]!.pos, nav.nodes[nb]!.pos);
      if (cost < g[nb]!) {
        g[nb] = cost;
        came[nb] = cur;
        if (!open.includes(nb)) open.push(nb);
      }
    }
  }
  if (came[to] === -1) return null;
  const path: number[] = [];
  for (let v = to; v !== from; v = came[v]!) path.push(v);
  return path.reverse();
}

/** 보이는(허리·무릎 높이에서 막히지 않은) 가장 가까운 노드. 없으면 그냥 가장 가까운 노드 */
export function nearestNode(nav: Nav, world: World, x: number, y: number, z: number): number {
  let best = 0;
  let bestD = Infinity;
  let fallback = 0;
  let fallbackD = Infinity;
  nav.nodes.forEach((nd, i) => {
    const d = dist(nd.pos, [x, y, z]);
    if (d < fallbackD) {
      fallbackD = d;
      fallback = i;
    }
    if (d >= bestD) return;
    if (clearLine(world, [x, y, z], nd.pos)) {
      bestD = d;
      best = i;
    }
  });
  return bestD < Infinity ? best : fallback;
}

/** 두 발 위치 사이가 무릎·가슴 높이에서 막히지 않았는가 */
export function clearLine(world: World, a: Vec3, b: Vec3): boolean {
  for (const h of [0.5, 1.3]) {
    const ox = a[0];
    const oy = a[1] + h;
    const oz = a[2];
    const dx = b[0] - ox;
    const dy = b[1] + h - oy;
    const dz = b[2] - oz;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) continue;
    if (firstBlock(world.boxes, ox, oy, oz, dx / len, dy / len, dz / len, len, false) < len - 1e-3) return false;
  }
  return true;
}
