/**
 * 랭크 엠블럼(§O O-11): 코드로 그리는 결정 문양. 티어가 오를수록 옆 조각과 위 가시가 늘고, 아래 점이 단계(1~3)다.
 * 크래커는 결정이 갈라지고 그 틈으로 불빛이 샌다.
 */
import { rankOf, type RankView } from '../game/rank';
import type { RankChange } from '../net/protocol';

const SVG = 'http://www.w3.org/2000/svg';

function shape(svg: SVGElement, d: string, fill: string, opacity = 1): void {
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  p.setAttribute('fill', fill);
  if (opacity < 1) p.setAttribute('opacity', String(opacity));
  svg.appendChild(p);
}

/** 좌우 대칭으로 두 번 그린다(x는 가운데 50에서의 거리) */
function pair(svg: SVGElement, pts: readonly (readonly [number, number])[], light: string, dark: string): void {
  for (const side of [-1, 1]) {
    shape(svg, `M${pts.map(([x, y]) => `${50 + side * x} ${y}`).join('L')}Z`, side < 0 ? light : dark);
  }
}

export function rankEmblem(points: number, cls = 'rk-emblem'): SVGSVGElement {
  const r = rankOf(points);
  const { light, dark } = r.tier;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-label', r.name);
  // 옆 조각: 실버부터 한 쌍, 플레티넘부터 두 쌍, 초월자부터 세 쌍
  if (r.index >= 1) pair(svg, [[26, 34], [38, 26], [35, 48], [25, 58]], light, dark);
  if (r.index >= 3) pair(svg, [[28, 60], [44, 44], [38, 64], [22, 72]], dark, light);
  if (r.index >= 5) pair(svg, [[38, 24], [48, 8], [46, 34], [39, 42]], light, dark);
  // 위 가시: 골드부터 짧게, 불멸부터 길게
  if (r.index >= 2) pair(svg, [[4, 14], [14, r.index >= 6 ? 0 : 8], [15, 24], [8, 26]], light, dark);
  // 가운데 결정(네 면)
  shape(svg, 'M50 10L28 34L50 44Z', light);
  shape(svg, 'M50 10L72 34L50 44Z', dark);
  shape(svg, 'M28 34L50 44L50 84L32 62Z', dark, 0.92);
  shape(svg, 'M72 34L50 44L50 84L68 62Z', light, 0.8);
  shape(svg, 'M50 18L38 34L50 39L62 34Z', '#ffffff', 0.4);
  if (r.level === null) {
    // 크래커: 가운데가 갈라지고 불빛이 샌다
    shape(svg, 'M52 10L46 28L55 40L45 56L54 66L50 84L49 66L39 56L49 41L41 29Z', '#ff5a1f');
    shape(svg, 'M51 18L48 29L53 40L46 55L51 65L50 74L50 66L43 55L50 41L45 29Z', '#fff6c8');
  } else {
    for (let i = 0; i < 3; i++) {
      const c = document.createElementNS(SVG, 'circle');
      c.setAttribute('cx', String(38 + i * 12));
      c.setAttribute('cy', '93');
      c.setAttribute('r', '4');
      c.setAttribute('fill', i < r.level ? light : 'rgb(255 255 255 / 18%)');
      svg.appendChild(c);
    }
  }
  return svg;
}

/** 엠블럼 + 이름('골드 2') 한 줄 */
export function rankBadge(points: number): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = 'rk-badge';
  const name = document.createElement('span');
  name.textContent = rankOf(points).name;
  s.append(rankEmblem(points, 'rk-mini'), name);
  return s;
}

/** 진행 표시 문구: '64 / 100점', 크래커는 '크래커 +130점' */
export function rankProgress(r: RankView): string {
  return r.level === null ? `크래커 +${r.into}점` : `${r.into} / 100점`;
}

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

/** 한 판의 점수 변화 한 줄: 엠블럼, 이름(바뀌었으면 이전 → 이후), ±점수 */
export function rankChangeLine(c: RankChange): HTMLDivElement {
  const d = document.createElement('div');
  const diff = c.after - c.before;
  d.className = `rk-change ${diff > 0 ? 'up' : diff < 0 ? 'down' : 'same'}`;
  const before = rankOf(c.before);
  const after = rankOf(c.after);
  const name = document.createElement('span');
  name.textContent = before.name === after.name ? after.name : `${before.name} → ${after.name}`;
  const n = document.createElement('b');
  n.textContent = `${signed(diff)}점`;
  d.append(rankEmblem(c.after, 'rk-mini'), name, n);
  return d;
}
