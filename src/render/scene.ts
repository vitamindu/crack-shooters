import * as THREE from 'three';

/** 0단계용 빈 장면: 바닥, 조명, 기준 박스 몇 개. 1단계에서 맵 데이터를 읽도록 바꾼다. */
export interface GameView {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  resize(width: number, height: number): void;
  render(timeSec: number): void;
}

export function createGameView(canvas: HTMLCanvasElement): GameView {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // 2560×1600 화면에서 픽셀비 2 그대로는 무겁다. 상한을 두고 3단계에서 측정해 조정한다.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9cc4e4);
  scene.fog = new THREE.Fog(0x9cc4e4, 30, 90);

  const camera = new THREE.PerspectiveCamera(70, 16 / 10, 0.05, 200);
  camera.position.set(0, 1.6, 6);
  camera.lookAt(0, 1, 0);

  scene.add(new THREE.HemisphereLight(0xdfefff, 0x4a4036, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(8, 14, 5);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshLambertMaterial({ color: 0x8a8f86 }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const grid = new THREE.GridHelper(60, 60, 0x5c6158, 0x767b72);
  grid.position.y = 0.002;
  scene.add(grid);

  const boxMat = new THREE.MeshLambertMaterial({ color: 0xd9c9a8 });
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), boxMat);
  crate.position.set(-2, 0.5, 0);
  scene.add(crate);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 0.4), new THREE.MeshLambertMaterial({ color: 0xb7a58a }));
  wall.position.set(1, 1.5, -4);
  scene.add(wall);
  const spinner = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.6, 0.6),
    new THREE.MeshLambertMaterial({ color: 0x3b82f6 }),
  );
  spinner.position.set(1.5, 1.2, 0);
  scene.add(spinner);

  return {
    renderer,
    scene,
    camera,
    resize(width, height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    },
    render(timeSec) {
      spinner.rotation.y = timeSec * 0.8;
      spinner.rotation.x = timeSec * 0.5;
      renderer.render(scene, camera);
    },
  };
}
