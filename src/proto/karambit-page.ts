/**
 * 카람빗 "어둠" 스킨 시제품(개발 서버 전용: /proto-karambit.html). 게임 빌드에는 들어가지 않는다.
 * ?view=fp    : TWINROOF에서 1인칭. window.__frame(t)로 꺼내기 t초 시점을 그린다(t<0이면 손에 든 채)
 * ?view=close : 어두운 배경에서 칼을 크게(window.__frame(각도 라디안))
 */
import * as THREE from 'three';
import { buildKarambitVoid } from '../render/models/karambit';
import { createGameView } from '../render/scene';
import { TWINROOF_MAP } from '../data/maps/twinroof';

const view = new URLSearchParams(location.search).get('view') ?? 'fp';
document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);

/** 꺼내기 연출 길이(초): 올라오며 고리를 축으로 두 바퀴 */
export const DRAW = { time: 0.75, rise: 0.3, spins: 2 };

const ease = (u: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
const smooth = (u: number) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };

const W = window.innerWidth;
const H = window.innerHeight;
const vmScene = new THREE.Scene();
vmScene.add(new THREE.HemisphereLight(0xdfeeff, 0x7c6248, 1.35));
const key = new THREE.DirectionalLight(0xfff1dc, 2.0);
key.position.set(1.5, 2.4, 1.4);
vmScene.add(key);
const rim = new THREE.DirectionalLight(0x9bc8ff, 0.9);
rim.position.set(-1.8, 1.0, -1.5);
vmScene.add(rim);
const vmCam = new THREE.PerspectiveCamera(60, W / H, 0.01, 10);
vmScene.add(vmCam);
const holder = new THREE.Group();
const model = new THREE.Group();
holder.add(model);
const rig = buildKarambitVoid(model, view !== 'close');

let last = 0;
function pose(t: number): void {
  // t초: 0에서 꺼내기 시작. 손은 아래에서 올라오고, 칼은 고리를 축으로 돈다
  const tt = t < 0 ? DRAW.time : t;
  const down = 1 - smooth(tt / DRAW.rise);
  holder.position.set(0.17, -0.165 - down * 0.3, -0.6);
  holder.rotation.set(-down * 0.55, 0.06, down * 0.25);
  const spinU = ease(tt / DRAW.time);
  rig.spin.rotation.x = -spinU * Math.PI * 2 * DRAW.spins;
  // 도는 동안 손가락을 편다
  const open = Math.sin(Math.min(1, tt / (DRAW.time * 0.85)) * Math.PI);
  rig.fingers.position.set(open * 0.018, -open * 0.01, 0);
  rig.fingers.rotation.z = open * 0.5;
  rig.animate(Math.max(0, t - last) || 1 / 30);
  last = t;
}

if (view === 'close') {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H);
  renderer.setClearColor(0x07060a);
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.01, 10);
  vmScene.add(model);
  model.scale.setScalar(1);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(0.5, 48), new THREE.MeshStandardMaterial({ color: 0x0e0c12, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.2;
  vmScene.add(ground);
  (window as unknown as { __frame: (a: number) => void }).__frame = (a: number) => {
    cam.position.set(Math.sin(a) * 0.8, 0.0, Math.cos(a) * 0.8);
    cam.lookAt(-0.03, -0.045, -0.02);
    rig.animate(1 / 30);
    renderer.render(vmScene, cam);
  };
  (window as unknown as { __frame: (a: number) => void }).__frame(1.35);
} else {
  const gv = createGameView(canvas, TWINROOF_MAP);
  gv.renderer.setPixelRatio(1);
  gv.resize(W, H);
  vmCam.add(holder);
  holder.scale.setScalar(0.75);
  gv.renderer.shadowMap.needsUpdate = true;
  const camPose = { x: 0.3, y: 1.62, z: 20, yaw: 0, pitch: -0.03 };
  (window as unknown as { __frame: (t: number) => void }).__frame = (t: number) => {
    gv.setPose(camPose, 70);
    vmCam.aspect = W / H;
    vmCam.updateProjectionMatrix();
    pose(t);
    gv.render({ scene: vmScene, camera: vmCam });
  };
  (window as unknown as { __frame: (t: number) => void }).__frame(-1);
}
