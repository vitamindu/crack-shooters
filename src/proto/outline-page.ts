/**
 * 적 테두리 빛 시제품(개발 서버 전용: /proto-outline.html). 게임 빌드에는 들어가지 않는다.
 * ?view=close        : 아군(테두리 없음) + 적 빨강·노랑·보라 나란히
 * ?view=game&color=… : TWINROOF 중앙 길에서 1인칭(70°)으로 본 적 4명 + 아군 1명
 */
import * as THREE from 'three';
import { buildOperator, setOutline, OUTLINE_COLORS, type OutlineColor } from '../render/models/operator';
import { createGameView } from '../render/scene';
import { TWINROOF_MAP } from '../data/maps/twinroof';

const params = new URLSearchParams(location.search);
const view = params.get('view') ?? 'close';
const color = (params.get('color') ?? 'red') as OutlineColor;
const NAME = { red: '빨강', yellow: '노랑', purple: '보라' } as const;

const style = document.createElement('style');
style.textContent = `body{margin:0;overflow:hidden;font-family:'Noto Sans KR',sans-serif;background:#000}
canvas{display:block}
.lbl{position:absolute;transform:translateX(-50%);color:#fff;font-weight:800;font-size:22px;text-shadow:0 1px 3px #000c;white-space:nowrap}
.cap{position:absolute;left:16px;top:12px;color:#fff;font-weight:800;font-size:22px;text-shadow:0 1px 3px #000c}`;
document.head.appendChild(style);

function label(text: string, x: number, y: number, cls = 'lbl'): void {
  const d = document.createElement('div');
  d.className = cls;
  d.style.left = `${x}px`;
  d.style.top = `${y}px`;
  d.textContent = text;
  document.body.appendChild(d);
}

function place(o: THREE.Object3D, x: number, z: number, yaw: number): void {
  o.position.set(x, 0, z);
  o.rotation.y = yaw;
}

if (view === 'game') {
  const canvas = document.createElement('canvas');
  document.body.appendChild(canvas);
  const gv = createGameView(canvas, TWINROOF_MAP);
  gv.renderer.setPixelRatio(1);
  gv.resize(window.innerWidth, window.innerHeight);
  const enemies: [number, number][] = [[-1, 8], [-2.6, 3], [2.5, -3], [-2, -7]];
  for (const [x, z] of enemies) {
    const r = buildOperator('them');
    setOutline(r, color);
    place(r.root, x, z, Math.PI + (x > 0 ? 0.4 : -0.3));
    gv.scene.add(r.root);
  }
  const ally = buildOperator('us');
  place(ally.root, -2.2, 15.5, 0.2);
  gv.scene.add(ally.root);
  gv.renderer.shadowMap.needsUpdate = true;
  gv.setPose({ x: 0.3, y: 1.62, z: 20, yaw: 0, pitch: -0.03 }, 70);
  gv.render();
  label(`적 테두리: ${NAME[color]} · 12m·17m·23m·27m (왼쪽 앞은 아군)`, 0, 0, 'cap');
} else {
  const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fc5e2);
  scene.add(new THREE.HemisphereLight(0xd7ebff, 0x9b7956, 0.95));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.position.set(4, 7, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 4, bottom: -2 });
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0xd8c39a, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const list: [string, OutlineColor | null][] = [['아군(테두리 없음)', null], ...OUTLINE_COLORS.map((c): [string, OutlineColor] => [`적 · ${NAME[c]}`, c])];
  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(0, 1.3, -6.2);
  camera.lookAt(0, 0.95, 0);
  list.forEach(([, c], i) => {
    const r = buildOperator(c ? 'them' : 'us');
    if (c) setOutline(r, c);
    // 카메라가 +z를 보므로 화면 왼쪽이 +x
    place(r.root, ((list.length - 1) / 2 - i) * 1.25, 0, 0.7);
    scene.add(r.root);
  });
  renderer.render(scene, camera);
  list.forEach(([text], i) => {
    const v = new THREE.Vector3(((list.length - 1) / 2 - i) * 1.25, 0.02, 0).project(camera);
    label(text, ((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight + 10);
  });
}
(window as unknown as { protoReady: boolean }).protoReady = true;
