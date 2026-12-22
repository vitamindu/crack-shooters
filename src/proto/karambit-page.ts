/**
 * 카람빗 "어둠" 스킨 시제품(개발 서버 전용: /proto-karambit.html). 게임 빌드에는 들어가지 않는다.
 * ?view=fp    : TWINROOF에서 1인칭. window.__frame(t)로 꺼내기 t초 시점을 그린다(t<0이면 손에 든 채)
 * ?view=close : 어두운 배경에서 칼을 크게(window.__frame(각도 라디안))
 */
import * as THREE from 'three';
import { KARAMBIT_GRIPS, buildKarambitVoid } from '../render/models/karambit';
import { createGameView } from '../render/scene';
import { TWINROOF_MAP } from '../data/maps/twinroof';

const view = new URLSearchParams(location.search).get('view') ?? 'fp';
document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);

/**
 * 꺼내기 연출(v4, 사용자 요청: 시계 방향으로만): 손이 손목을 젖히며 올라오고(0~0.28초),
 * 칼이 집게손가락(고리)을 축으로 화면에서 보아 시계 방향으로 한 바퀴 돈다(처음 빠르고 점점 느려짐, 0.05~0.6초).
 * 끝에 손가락을 쥐며 낚아채면 살짝 더 넘어갔다 돌아온다(0.6~0.8초)
 */
export const DRAW = { rise: 0.28, spinStart: 0.05, spinEnd: 0.6, settle: 0.2 };

const easeOut = (u: number) => 1 - Math.pow(1 - clamp(u), 3);
const clamp = (u: number) => Math.min(1, Math.max(0, u));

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
/** ?hand=A|B|C: 손 시제품(없으면 지금 게임의 손) */
const handId = new URLSearchParams(location.search).get('hand') as keyof typeof KARAMBIT_GRIPS | null;
const rig = buildKarambitVoid(model, view !== 'close' || new URLSearchParams(location.search).has('hands'), handId ? KARAMBIT_GRIPS[handId] : null);

let last = 0;
function pose(t: number): void {
  const tt = t < 0 ? 5 : t;
  // 올라오기: 아래·바깥에서 손목을 젖힌 채 올라와 자리 잡는다
  const up = easeOut(tt / DRAW.rise);
  const down = 1 - up;
  // 낚아채기: 끝난 뒤 짧게 눌렸다 돌아온다
  const ct = tt - DRAW.spinEnd;
  const catchK = ct > 0 ? Math.sin(Math.min(1, ct / DRAW.settle) * Math.PI) * Math.exp(-ct / 0.12) : 0;
  // 시계 방향 한 바퀴(고리 축 +X가 화면 안쪽을 보므로 +회전이 시계 방향), 갈수록 느려진다
  const su = clamp((tt - DRAW.spinStart) / (DRAW.spinEnd - DRAW.spinStart));
  const spinning = su > 0 && su < 1;
  // 손목은 처음에 한 번 튕겨 칼을 던지고 돌아온다
  const flick = spinning ? Math.sin(Math.PI * Math.min(1, su * 2)) * 0.1 : 0;
  holder.position.set(0.17 + down * 0.08, -0.12 - down * 0.28 - catchK * 0.012, -0.55 + down * 0.05);
  holder.rotation.set(-down * 0.7 + flick - catchK * 0.06, 0.06 - down * 0.25, down * 0.6 + flick * 0.5);
  rig.spin.rotation.x = easeOut(su) * Math.PI * 2 + catchK * 0.3;
  // 도는 동안 가운데·약지·새끼를 펴고, 잡을 때 쥔다
  const open = spinning ? Math.min(1, su * 10, (1 - su) * 8) : 0;
  rig.setGrip(1 - open);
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
