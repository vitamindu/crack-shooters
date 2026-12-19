import '@fontsource/noto-sans-kr/700.css';
import '@fontsource/noto-sans-kr/900.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import './styles.css';

import { GAME_TITLE, GAME_VERSION } from './config';
import { createGameView } from './render/scene';
import { applyDesignFit } from './ui/layout';
import { waitForFirstTouch } from './ui/boot';

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} 요소가 없다`);
  return found as T;
}

const canvas = el<HTMLCanvasElement>('game');
const hud = el<HTMLDivElement>('hud');
const boot = el<HTMLDivElement>('boot');

document.title = GAME_TITLE;
el('boot-title').textContent = GAME_TITLE;
el('hud-title').textContent = GAME_TITLE;
el('hud-version').textContent = `v${GAME_VERSION}`;
const fpsLabel = el('hud-fps');

const view = createGameView(canvas);

function onResize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  view.resize(w, h);
  applyDesignFit(hud, w, h);
}
window.addEventListener('resize', onResize);
onResize();

let frames = 0;
let fpsWindowStart = performance.now();
function frame(now: number): void {
  view.render(now / 1000);
  frames++;
  if (now - fpsWindowStart >= 500) {
    fpsLabel.textContent = `${Math.round((frames * 1000) / (now - fpsWindowStart))} FPS`;
    frames = 0;
    fpsWindowStart = now;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

void waitForFirstTouch(boot);
