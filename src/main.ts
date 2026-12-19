import '@fontsource/noto-sans-kr/700.css';
import '@fontsource/noto-sans-kr/900.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import './styles.css';

import * as THREE from 'three';
import { SoundEngine } from './audio/sound';
import { GAME_TITLE, GAME_VERSION } from './config';
import { VIEW } from './data/controls';
import { CAMERA_FX, DAMAGE_FX, RECOIL_FX, damageFlashOpacity } from './data/effects';
import { TEST_BOX_MAP } from './data/maps/test-box';
import { SIM } from './data/movement';
import { PRACTICE } from './data/practice';
import { THROWABLE_NAME } from './data/throwables';
import { WEAPONS } from './data/weapons';
import { worldFromMap } from './game/map';
import { eyeHeight } from './game/player';
import { createPractice, respawnPlayer, stepPractice, type GameEvent, type PracticeState } from './game/practice';
import { launch, previewPath } from './game/throwables';
import { currentSpread, currentWeapon, giveWeapon, scopeFov } from './game/weapons';
import { DummiesView } from './render/dummies-view';
import { WorldEffects } from './render/effects';
import { createGameView } from './render/scene';
import { StepSmoother } from './render/step-smoother';
import { ViewModel } from './render/viewmodel';
import { waitForFirstTouch } from './ui/boot';
import { Hud } from './ui/hud';
import { applyDesignFit, fitDesign, type DesignFit } from './ui/layout';
import { TouchControls } from './ui/touch';

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} 요소가 없다`);
  return found as T;
}

const canvas = el<HTMLCanvasElement>('game');
const hudRoot = el<HTMLDivElement>('hud');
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
let st: PracticeState = createPractice(map, 1);

let fit: DesignFit = fitDesign(window.innerWidth, window.innerHeight);
const view = createGameView(canvas, map);
const viewModel = new ViewModel();
const effects = new WorldEffects();
const dummiesView = new DummiesView();
view.scene.add(effects.group, dummiesView.group);
const controls = new TouchControls(input, hudRoot, () => fit);
const sound = new SoundEngine();
const hud = new Hud(hudRoot, (id) => {
  giveWeapon(st.loadout, id);
  sound.click();
});

let prev = { x: st.player.x, y: st.player.y, z: st.player.z };
let prevDummies = st.dummies.map((d) => ({ x: d.x, z: d.z }));
controls.setView(st.player.yaw, st.player.pitch);
let deadFor = 0;
let shownEye = eyeHeight(st.player);
let shownKickPitch = 0;
let shownKickYaw = 0;
const stepSmoother = new StepSmoother();
let damageFlash = 0;
let footDist = 0;
let queued: GameEvent[] = [];

function respawn(): void {
  respawnPlayer(st, map);
  prev = { x: st.player.x, y: st.player.y, z: st.player.z };
  controls.reset();
  controls.setView(st.player.yaw, st.player.pitch);
  shownEye = eyeHeight(st.player);
  stepSmoother.reset();
  damageFlash = 0;
  deadFor = 0;
  deathLabel.classList.add('hidden');
}

function tick(dt: number): void {
  const p = st.player;
  prev = { x: p.x, y: p.y, z: p.z };
  prevDummies = st.dummies.map((d) => ({ x: d.x, z: d.z }));
  if (!p.alive) {
    deadFor += dt;
    if (deadFor >= PRACTICE.respawnDelay) respawn();
  }
  const alive = st.player.alive;
  const events = stepPractice(world, st, {
    moveX: alive ? controls.moveX : 0,
    moveY: alive ? controls.moveY : 0,
    yaw: controls.yaw,
    pitch: controls.pitch,
    jump: controls.takePressed('jump'),
    crouch: controls.crouch,
    fire: controls.heldForTick('fire', 'fire2'),
    reload: controls.takePressed('reload'),
    switchWeapon: controls.takePressed('swap'),
    scope: controls.takePressed('scope'),
    throwHeld: controls.heldForTick('throw'),
    cycleThrow: controls.takePressed('throwCycle'),
  }, dt);
  for (const e of events) {
    if (e.type === 'step') {
      // 보간 기준점도 같은 높이로 옮겨서, 계단 한 칸이 보간으로 튀지 않게 한다
      prev.y += e.dy;
      stepSmoother.onStep(e.dy);
    } else {
      queued.push(e);
    }
  }
  // 발소리: 달릴 때만(F5, F1-3)
  if (st.player.alive && st.player.gait === 'run' && st.player.grounded) {
    footDist += Math.hypot(st.player.x - prev.x, st.player.z - prev.z);
    if (footDist > 2.1) {
      footDist = 0;
      sound.footstep(null, 0.1);
    }
  }
}

const tmpV = new THREE.Vector3();
const muzzle = new THREE.Vector3();

function hurt(damage: number): void {
  damageFlash = Math.max(damageFlash, damageFlashOpacity(damage));
}

function handle(e: GameEvent): void {
  switch (e.type) {
    case 'shot': {
      viewModel.fire();
      sound.shot(WEAPONS[e.weapon].cls, null);
      viewModel.muzzleWorld(view.camera, muzzle);
      e.pellets.forEach((pl, i) => {
        for (const h of pl.holes) effects.addImpact(h.point, h.normal);
        if (pl.normal) effects.addImpact(pl.end, pl.normal);
        if (e.tracer && i === 0) effects.addTracer(muzzle, pl.end);
      });
      break;
    }
    case 'swing':
      viewModel.melee();
      sound.swing();
      break;
    case 'hit': {
      const head = e.zone === 'head';
      hud.hitMarker(head, e.killed);
      sound.hit(head, e.killed);
      dummiesView.flashHit(e.targetId);
      tmpV.set(e.point[0], e.point[1] + 0.25, e.point[2]).project(view.camera);
      if (tmpV.z < 1) {
        const [x, y] = Hud.toDesign(((tmpV.x + 1) / 2) * window.innerWidth, ((1 - tmpV.y) / 2) * window.innerHeight, fit);
        hud.damageNumber(x, y, e.damage, head);
      }
      break;
    }
    case 'empty':
      sound.empty();
      break;
    case 'reloadStart':
      sound.reloadStart();
      break;
    case 'reloadEnd':
    case 'shellIn':
      sound.reloadEnd();
      break;
    case 'switch':
    case 'throwCycle':
      sound.click();
      break;
    case 'scope':
      sound.click(2400, 0.15);
      break;
    case 'throw':
      sound.throwWhoosh();
      break;
    case 'bounce':
      sound.bounce(e.pos);
      break;
    case 'explode':
      effects.addExplosion(e.pos);
      sound.explode(e.pos);
      break;
    case 'smokeStart':
      sound.smoke(e.pos);
      break;
    case 'flash':
      effects.addFlashBurst(e.pos);
      sound.flashbang(e.pos);
      sound.ring(e.duration);
      break;
    case 'playerHurt':
      hurt(e.damage);
      break;
    case 'land':
      if (e.damage > 0) hurt(e.damage);
      if (e.drop > 0.6) sound.land(e.drop);
      break;
    case 'death':
      deathLabel.textContent = `${e.cause === 'fall' ? '낙하' : '수류탄'}로 사망 · 잠시 후 다시 시작`;
      deathLabel.classList.remove('hidden');
      break;
    default:
      break;
  }
}

function onResize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  view.resize(w, h);
  fit = applyDesignFit(hudRoot, w, h);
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
  const p = st.player;
  const l = st.loadout;
  const w = currentWeapon(l);
  const def = WEAPONS[w.id];

  shownEye += (eyeHeight(p) - shownEye) * (1 - Math.exp(-elapsed / CAMERA_FX.crouchSmoothTime));
  stepSmoother.update(elapsed);
  const kr = 1 - Math.exp(-elapsed / RECOIL_FX.smoothTime);
  shownKickPitch += (w.kickPitch - shownKickPitch) * kr;
  shownKickYaw += (w.kickYaw - shownKickYaw) * kr;
  const fov = scopeFov(l) ?? VIEW.fovY;
  controls.lookScale = fov / VIEW.fovY;
  const yaw = p.alive ? controls.yaw : p.yaw;
  const pitch = p.alive ? controls.pitch : p.pitch;
  const cam = {
    x: prev.x + (p.x - prev.x) * a,
    y: prev.y + (p.y - prev.y) * a + shownEye + stepSmoother.offset,
    z: prev.z + (p.z - prev.z) * a,
    yaw: yaw + shownKickYaw,
    pitch: pitch + shownKickPitch,
  };
  view.setPose(cam, fov);
  sound.setListener(cam.x, cam.y, cam.z, cam.yaw);

  const events = queued;
  queued = [];
  for (const e of events) handle(e);

  dummiesView.update(st.dummies, st.dummies.map((d, i) => {
    const pd = prevDummies[i] ?? d;
    return { x: pd.x + (d.x - pd.x) * a, z: pd.z + (d.z - pd.z) * a };
  }), elapsed);
  effects.sync(st.projectiles, st.smokes, elapsed);
  if (l.throwArmed && p.alive) {
    const start = launch(0, l.throwType, p.x, p.y + eyeHeight(p), p.z, controls.yaw, controls.pitch, p.vx, p.vz);
    effects.showTrajectory(previewPath(world.boxes, start, STEP));
  } else {
    effects.showTrajectory(null);
  }

  const scoped = l.scopeLevel > 0;
  viewModel.update({
    weapon: w.id,
    reloading: w.reloading,
    equipFrac: def.equipTime > 0 ? l.equipLeft / def.equipTime : 0,
    speed: Math.hypot(p.vx, p.vz),
    grounded: p.grounded,
    scoped,
    throwArmed: l.throwArmed,
    visible: p.alive,
  }, view.camera, window.innerWidth / Math.max(1, window.innerHeight), elapsed);
  view.render({ scene: viewModel.scene, camera: viewModel.camera });

  hud.setWeapon(w.id, w.mag, w.reserve, w.reloading);
  hud.setSpread(currentSpread(l, p), fov, p.alive && !scoped && def.cls !== 'knife');
  hud.setScope(scoped);
  hud.setFlash(Math.min(1, st.flashLeft / 0.7));
  hud.update(elapsed);
  controls.setButtonVisible('scope', def.scopeFov.length > 0);
  controls.setLabel('throw', l.infiniteThrowables ? THROWABLE_NAME[l.throwType] : `${THROWABLE_NAME[l.throwType]} ${l.throwables[l.throwType]}`);
  controls.buttons.scope.classList.toggle('on', scoped);

  damageFlash = Math.max(0, damageFlash - (elapsed * DAMAGE_FX.maxOpacity) / DAMAGE_FX.fadeTime);
  damageVignette.style.opacity = damageFlash.toFixed(3);
  healthLabel.textContent = String(p.health);

  frames++;
  if (now - fpsWindowStart >= 500) {
    fpsLabel.textContent = `${Math.round((frames * 1000) / (now - fpsWindowStart))} FPS`;
    frames = 0;
    fpsWindowStart = now;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

void waitForFirstTouch(boot).then((r) => {
  if (r.audio) sound.attach(r.audio);
});

// E2E·디버그용
declare global {
  interface Window {
    __cs?: { state: () => PracticeState; player: () => PracticeState['player']; controls: TouchControls; reset: () => void };
  }
}
window.__cs = {
  state: () => st,
  player: () => st.player,
  controls,
  reset: () => {
    st = createPractice(map, 1);
    respawn();
  },
};
