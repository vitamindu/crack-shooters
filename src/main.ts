import '@fontsource/noto-sans-kr/700.css';
import '@fontsource/noto-sans-kr/900.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import './styles.css';

import { GAME_TITLE, GAME_VERSION } from './config';
import { TEST_BOX_MAP } from './data/maps/test-box';
import { SIM } from './data/movement';
import { PRACTICE } from './data/practice';
import { CAMERA_FX, DAMAGE_FX, damageFlashOpacity } from './data/effects';
import { worldFromMap } from './game/map';
import { createPlayer, eyeHeight, stepPlayer, type PlayerState } from './game/player';
import { createGameView } from './render/scene';
import { StepSmoother } from './render/step-smoother';
import { waitForFirstTouch } from './ui/boot';
import { applyDesignFit, fitDesign, type DesignFit } from './ui/layout';
import { TouchControls } from './ui/touch';

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} 요소가 없다`);
  return found as T;
}

const canvas = el<HTMLCanvasElement>('game');
const hud = el<HTMLDivElement>('hud');
const boot = el<HTMLDivElement>('boot');
const input = el<HTMLDivElement>('input');

document.title = GAME_TITLE;
el('boot-title').textContent = GAME_TITLE;
el('hud-version').textContent = `v${GAME_VERSION}`;
const fpsLabel = el('hud-fps');
const healthLabel = el('hud-health-value');
const deathLabel = el('hud-death');
const damageVignette = el('damage-vignette');

const map = TEST_BOX_MAP;
const world = worldFromMap(map);
const spawn = map.spawns[0];
if (!spawn) throw new Error('스폰이 없다');

let fit: DesignFit = fitDesign(window.innerWidth, window.innerHeight);
const view = createGameView(canvas, map);
const controls = new TouchControls(input, hud, () => fit);

let player: PlayerState = createPlayer(spawn);
let prev = { x: player.x, y: player.y, z: player.z };
controls.setView(player.yaw, player.pitch);
let deadFor = 0;
let deathCause = '';
let shownEye = eyeHeight(player);
/** 계단 오르내림을 화면에서만 부드럽게 하는 카메라 높이 보정(m) */
const stepSmoother = new StepSmoother();
let damageFlash = 0;

function respawn(): void {
  player = createPlayer(spawn!);
  prev = { x: player.x, y: player.y, z: player.z };
  controls.reset();
  controls.setView(player.yaw, player.pitch);
  shownEye = eyeHeight(player);
  stepSmoother.reset();
  damageFlash = 0;
  deadFor = 0;
  deathLabel.classList.add('hidden');
}

function tick(dt: number): void {
  prev = { x: player.x, y: player.y, z: player.z };
  if (!player.alive) {
    deadFor += dt;
    if (deadFor >= PRACTICE.respawnDelay) respawn();
    return;
  }
  const events = stepPlayer(world, player, {
    moveX: controls.moveX,
    moveY: controls.moveY,
    yaw: controls.yaw,
    pitch: controls.pitch,
    jump: controls.takeJump(),
    crouch: controls.crouch,
  }, dt);
  for (const e of events) {
    if (e.type === 'step') {
      // 보간 기준점도 같은 높이로 옮겨서, 계단 한 칸이 보간으로 튀지 않게 한다
      prev.y += e.dy;
      stepSmoother.onStep(e.dy);
    }
    if (e.type === 'land' && e.damage > 0) {
      damageFlash = Math.max(damageFlash, damageFlashOpacity(e.damage));
    }
    if (e.type === 'death') {
      deathCause = '낙하';
      deathLabel.textContent = `${deathCause}로 사망 · 잠시 후 다시 시작`;
      deathLabel.classList.remove('hidden');
    }
  }
}

function onResize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  view.resize(w, h);
  fit = applyDesignFit(hud, w, h);
}
window.addEventListener('resize', onResize);
onResize();

const STEP = 1 / SIM.tickRate;
let acc = 0;
let last = performance.now();
let frames = 0;
let fpsWindowStart = last;

function frame(now: number): void {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  acc += elapsed;
  let steps = 0;
  while (acc >= STEP && steps < 8) {
    tick(STEP);
    acc -= STEP;
    steps++;
  }
  if (steps === 8) acc = 0;
  const a = acc / STEP;
  // 앉기 눈높이는 화면에서만 부드럽게 바꾼다(판정은 즉시)
  const targetEye = eyeHeight(player);
  shownEye += (targetEye - shownEye) * (1 - Math.exp(-elapsed / CAMERA_FX.crouchSmoothTime));
  stepSmoother.update(elapsed);
  damageFlash = Math.max(0, damageFlash - (elapsed * DAMAGE_FX.maxOpacity) / DAMAGE_FX.fadeTime);
  damageVignette.style.opacity = damageFlash.toFixed(3);
  view.render({
    x: prev.x + (player.x - prev.x) * a,
    y: prev.y + (player.y - prev.y) * a + shownEye + stepSmoother.offset,
    z: prev.z + (player.z - prev.z) * a,
    yaw: player.alive ? controls.yaw : player.yaw,
    pitch: player.alive ? controls.pitch : player.pitch,
  });
  healthLabel.textContent = String(player.health);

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

// E2E·디버그용(읽기 전용으로 쓴다)
declare global {
  interface Window {
    __cs?: { player: () => PlayerState; controls: TouchControls };
  }
}
window.__cs = { player: () => player, controls };
