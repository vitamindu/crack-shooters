/**
 * 타이틀(부트) 화면 장식.
 * index.html의 #boot, #boot-title, .boot-hint 요소를 유지한 채 전술 HUD 프레임과 오리지널 SVG 엠블럼을 입힌다.
 */

export const EMBLEM_SVG = `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <polygon points="40,4 74,24 74,56 40,76 6,56 6,24" stroke="rgba(255,255,255,0.22)" stroke-width="2" fill="rgba(10,16,28,0.68)"/>
  <path d="M40 12 L16 26 L16 54 L40 68" stroke="#3b82f6" stroke-width="3" stroke-linecap="square"/>
  <path d="M40 12 L64 26 L64 54 L40 68" stroke="#ef4444" stroke-width="3" stroke-linecap="square"/>
  <circle cx="40" cy="40" r="14" stroke="rgba(255,255,255,0.85)" stroke-width="2"/>
  <line x1="40" y1="18" x2="40" y2="30" stroke="#ffffff" stroke-width="2.5"/>
  <line x1="40" y1="50" x2="40" y2="62" stroke="#ffffff" stroke-width="2.5"/>
  <line x1="18" y1="40" x2="30" y2="40" stroke="#3b82f6" stroke-width="2.5"/>
  <line x1="50" y1="40" x2="62" y2="40" stroke="#ef4444" stroke-width="2.5"/>
  <rect x="37" y="37" width="6" height="6" transform="rotate(45 40 40)" fill="#ffffff"/>
</svg>`;

/** 기존 #boot 오버레이에 전술 타이틀 레이아웃을 구성한다 */
export function decorateBootScreen(boot: HTMLElement, version: string): void {
  if (boot.dataset.decorated === '1') return;
  boot.dataset.decorated = '1';

  const titleEl = boot.querySelector<HTMLElement>('#boot-title');
  const hintEl = boot.querySelector<HTMLElement>('.boot-hint');

  const grid = document.createElement('div');
  grid.className = 'boot-grid';

  const vignette = document.createElement('div');
  vignette.className = 'boot-vignette';

  const frame = document.createElement('div');
  frame.className = 'boot-frame';
  for (const pos of ['tl', 'tr', 'bl', 'br']) {
    const c = document.createElement('span');
    c.className = `boot-corner ${pos}`;
    frame.appendChild(c);
  }

  const topMeta = document.createElement('div');
  topMeta.className = 'boot-top-meta';
  topMeta.innerHTML = `
    <span class="boot-tag"><span class="boot-dot"></span>SECTOR 01 // TWINROOF</span>
    <span class="boot-ver">BUILD v${version}</span>
  `;

  const hero = document.createElement('div');
  hero.className = 'boot-hero';

  const emblem = document.createElement('div');
  emblem.className = 'boot-emblem';
  emblem.innerHTML = EMBLEM_SVG;
  hero.appendChild(emblem);

  if (titleEl) hero.appendChild(titleEl);

  const divider = document.createElement('div');
  divider.className = 'boot-divider';
  hero.appendChild(divider);

  const sub = document.createElement('div');
  sub.className = 'boot-sub';
  sub.textContent = '5V5 TACTICAL FIRST-PERSON SHOOTER';
  hero.appendChild(sub);

  if (hintEl) hero.appendChild(hintEl);

  const bottomMeta = document.createElement('div');
  bottomMeta.className = 'boot-bottom-meta';
  bottomMeta.innerHTML = `
    <span>TOUCH &amp; AUDIO READY</span>
    <span>16:10 LANDSCAPE</span>
  `;

  boot.append(grid, vignette, frame, topMeta, hero, bottomMeta);
}
