/**
 * 1인칭 손 시제품(개발 서버 전용: /proto-hands.html). 게임 빌드에는 들어가지 않는다.
 * window.__show(무기, 스킨, 동작): 동작 = hold | spin | swing | ads | reload | plant | draw. ?full=1 이면 온장갑.
 * window.__orbit(무기, 스킨, 각도): 손을 옆에서 크게
 */
import * as THREE from 'three';
import { TWINROOF_MAP } from '../data/maps/twinroof';
import type { SkinId } from '../data/skins';
import { WEAPONS, type WeaponId } from '../data/weapons';
import { HAND_STYLE } from '../render/models/arms';
import { buildViewModel } from '../render/models/weapons';
import { createGameView } from '../render/scene';
import { ViewModel } from '../render/viewmodel';

HAND_STYLE.fingerless = !new URLSearchParams(location.search).has('full');
document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const W = window.innerWidth;
const H = window.innerHeight;
const gv = createGameView(canvas, TWINROOF_MAP);
gv.renderer.setPixelRatio(1);
gv.resize(W, H);
gv.renderer.shadowMap.needsUpdate = true;
const world = new THREE.PerspectiveCamera(70, W / H, 0.05, 100);
const vm = new ViewModel();
const t0 = performance.now();
vm.prepareAll();

type Act = 'spin' | 'swing' | 'hold' | 'ads' | 'reload' | 'plant' | 'draw';
function show(weapon: WeaponId, skin: SkinId = 'default', act: Act = 'hold', at = 0.45): void {
  gv.setPose({ x: 0.3, y: 1.62, z: 20, yaw: 0, pitch: -0.03 }, 70);
  const base = { weapon, skin, speed: 0, grounded: true, scoped: false, throwArmed: false, visible: true, equipFrac: 0, reloading: false };
  for (let i = 0; i < 40; i++) vm.update(base, world, W / H, 1 / 30);
  if (act === 'spin') {
    vm.update({ ...base, weapon: 'spark', skin: 'default' }, world, W / H, 1 / 60);
    for (let t = 0; t < at; t += 1 / 60) vm.update(base, world, W / H, 1 / 60);
  } else if (act === 'swing') {
    vm.melee();
    for (let t = 0; t < at; t += 1 / 60) vm.update(base, world, W / H, 1 / 60);
  } else if (act !== 'hold') {
    for (let i = 0; i < 40; i++) {
      vm.update({
        ...base, ads: act === 'ads', reloading: act === 'reload', reloadProgress: at, reloadEmpty: true,
        reloadPerShell: weapon === 'breacher', plantingProgress: act === 'plant' ? at : null, equipFrac: act === 'draw' ? at : 0,
      }, world, W / H, 1 / 60);
    }
  }
  gv.render({ scene: vm.scene, camera: vm.camera });
}

function orbit(weapon: WeaponId, skin: SkinId, angle: number, up = 0.12): void {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x8fa3b8);
  s.add(new THREE.HemisphereLight(0xdfeeff, 0x7c6248, 1.6));
  const key = new THREE.DirectionalLight(0xfff1dc, 2);
  key.position.set(1.5, 2.4, 1.4);
  s.add(key, buildViewModel(weapon, WEAPONS[weapon].cls, skin));
  const c = new THREE.PerspectiveCamera(30, W / H, 0.01, 10);
  c.position.set(Math.sin(angle) * 1.1, up, Math.cos(angle) * 1.1 - 0.08);
  c.lookAt(0, -0.05, -0.08);
  gv.renderer.render(s, c);
}

Object.assign(window, { __show: show, __orbit: orbit, __prepMs: performance.now() - t0, __ready: true });
show('viper');
