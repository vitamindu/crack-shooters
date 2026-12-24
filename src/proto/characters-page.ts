/**
 * 캐릭터 시제품 비교 화면(개발 서버 전용: /proto-characters.html).
 * ?view=front|back|close|enemy 로 각도를 바꾼다. 게임 빌드에는 들어가지 않는다.
 */
import * as THREE from 'three';
import { BotsView } from '../render/bots-view';
import type { Bot } from '../game/bots';
import { buildVariant, meshCount, triangles, type Team, type VariantId } from './character-variants';

const params = new URLSearchParams(location.search);
const view = params.get('view') ?? 'front';
const team: Team = view === 'enemy' ? 'them' : 'us';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc5e2);
scene.add(new THREE.HemisphereLight(0xd7ebff, 0x9b7956, 0.95));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
sun.position.set(4, 7, -5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -6;
sun.shadow.camera.right = 6;
sun.shadow.camera.top = 4;
sun.shadow.camera.bottom = -2;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0xd8c39a, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const SPACING = 1.25;
const entries: { label: string; obj: THREE.Object3D }[] = [];

// 지금 게임 모델(비교 기준)
const bots = new BotsView();
const fake = {
  id: 1, name: '', team,
  p: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, alive: true, crouched: false, vx: 0, vz: 0 },
} as unknown as Bot;
bots.update([fake], new Map([[1, { x: 0, y: 0, z: 0, speed: 0 }]]), 0, () => 'off', () => false);
entries.push({ label: '지금 모델', obj: bots.group });

const variants: [VariantId, string][] = [['rounded', 'A · 둥근 택티컬'], ['operator', 'B · 실사 특수부대'], ['camo', 'C · 실사 위장복']];
for (const [id, label] of variants) {
  const g = buildVariant(id, team);
  scene.add(g);
  entries.push({ label, obj: g });
}
scene.add(bots.group);

const yaw = view === 'back' ? Math.PI + 0.6 : view === 'close' ? 0.5 : 0.75;
entries.forEach((e, i) => {
  // 카메라가 +z를 보므로 화면 왼쪽이 +x: 왼쪽부터 지금 모델 → A → B → C
  e.obj.position.x = ((entries.length - 1) / 2 - i) * SPACING;
  e.obj.rotation.y = yaw;
});

const camera = new THREE.PerspectiveCamera(view === 'close' ? 24 : 32, window.innerWidth / window.innerHeight, 0.05, 100);
if (view === 'close') {
  camera.position.set(0, 1.45, -5.6);
  camera.lookAt(0, 1.22, 0);
} else {
  camera.position.set(0, 1.35, -6.4);
  camera.lookAt(0, 0.92, 0);
}

// 이름표(화면 아래) + 삼각형 수
const style = document.createElement('style');
style.textContent = `body{margin:0;overflow:hidden;font-family:'Noto Sans KR',sans-serif}
.lbl{position:absolute;transform:translateX(-50%);color:#fff;font-weight:800;font-size:22px;text-shadow:0 1px 3px #000c;text-align:center;white-space:nowrap}
.lbl small{display:block;font-weight:500;font-size:14px;opacity:.85}`;
document.head.appendChild(style);
renderer.render(scene, camera);
for (const e of entries) {
  const v = new THREE.Vector3(e.obj.position.x, view === 'close' ? 0.78 : 0.02, 0).project(camera);
  const d = document.createElement('div');
  d.className = 'lbl';
  d.style.left = `${((v.x + 1) / 2) * window.innerWidth}px`;
  d.style.top = `${((1 - v.y) / 2) * window.innerHeight + 10}px`;
  d.innerHTML = `${e.label}<small>삼각형 ${triangles(e.obj).toLocaleString()} · 조각 ${meshCount(e.obj)}</small>`;
  document.body.appendChild(d);
}
(window as unknown as { protoReady: boolean }).protoReady = true;
