import * as THREE from 'three';
import { VIEW } from '../data/controls';
import type { MapData } from '../game/map';
import { buildMapView } from './map-view';

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface GameView {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  resize(width: number, height: number): void;
  render(pose: CameraPose): void;
}

export function createGameView(canvas: HTMLCanvasElement, map: MapData): GameView {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // 2560×1600 화면에서 픽셀비 2 그대로는 무겁다. 상한을 두고 3단계에서 측정해 조정한다.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9cc4e4);
  scene.fog = new THREE.Fog(0x9cc4e4, 40, 120);

  const camera = new THREE.PerspectiveCamera(VIEW.fovY, 16 / 10, 0.05, 300);
  camera.rotation.order = 'YXZ';

  scene.add(new THREE.HemisphereLight(0xe4f0ff, 0x5a5046, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(12, 20, 7);
  scene.add(sun);

  scene.add(buildMapView(map));

  return {
    renderer,
    scene,
    camera,
    resize(width, height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    },
    render(pose) {
      camera.position.set(pose.x, pose.y, pose.z);
      camera.rotation.set(pose.pitch, pose.yaw, 0);
      renderer.render(scene, camera);
    },
  };
}
