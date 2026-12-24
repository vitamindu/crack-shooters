/** 명품(§P-1 PU-5)의 줌 화면: 팔각 조리개가 돌며 열리고, 금색 눈금 고리가 배율에 맞춰 돌아간다. 남은 총알은 마름모로 보인다 */

const octagon = (r: number): string => Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4 + Math.PI / 8;
  return `${(200 + Math.cos(a) * r).toFixed(1)} ${(200 + Math.sin(a) * r).toFixed(1)}`;
}).join(' L');

const ticks = Array.from({ length: 48 }, (_, i) => (i % 12 === 0 ? '' : `<path d="M200 10V${i % 6 === 0 ? 27 : 17}" transform="rotate(${i * 7.5} 200 200)"/>`)).join('');
const quarters = (d: string): string => [0, 90, 180, 270].map((a) => `<path d="${d}" transform="rotate(${a} 200 200)"/>`).join('');
const pips = (n: number): string => Array.from({ length: n }, (_, i) => {
  const x = 200 + (i - (n - 1) / 2) * 17;
  return `<path class="os-pip" d="M${x} 317l6 8l-6 8l-6-8z"/>`;
}).join('');

export function opusScopeSvg(rounds: number): string {
  return `<svg viewBox="0 0 400 400" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g class="os-ring" stroke="#f0bd48" stroke-width="2"><circle cx="200" cy="200" r="191" stroke-width="3"/>${ticks}${quarters('M184 9L200 30L216 9')}</g>
    <g class="os-oct"><path d="M${octagon(142)}Z" stroke="#14110a" stroke-width="4"/><path d="M${octagon(142)}Z" stroke="#f0bd48" stroke-width="1.8"/></g>
    <g stroke="#14110a" stroke-width="5">${quarters('M200 40V92')}</g>
    <g stroke="#f0bd48" stroke-width="2.6">${quarters('M200 40V92')}</g>
    <g stroke="#14110a" stroke-width="1.4">${quarters('M200 92V187')}</g>
    <path d="M200 189L211 200L200 211L189 200Z" stroke="#14110a" stroke-width="2.6"/><path d="M200 189L211 200L200 211L189 200Z" stroke="#ffd56b" stroke-width="1.1"/>
    <circle cx="200" cy="200" r="1.8" fill="#ff4a1c"/>
    ${pips(rounds)}
    <path class="os-iris" fill-rule="evenodd" d="M-9000 -9000H9400V9400H-9000Z M${octagon(214)}Z"/>
  </svg>`;
}
