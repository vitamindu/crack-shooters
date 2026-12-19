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
  /** 카메라만 옮긴다(이펙트가 카메라 위치를 쓰기 전에 부른다) */
  setPose(pose: CameraPose, fovY: number): void;
  /** 월드를 그리고, overlay(1인칭 무기)를 깊이를 비운 뒤 덧그린다 */
  render(overlay?: { scene: THREE.Scene; camera: THREE.Camera }): void;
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
    setPose(pose, fovY) {
      camera.position.set(pose.x, pose.y, pose.z);
      camera.rotation.set(pose.pitch, pose.yaw, 0);
      if (camera.fov !== fovY) {
        camera.fov = fovY;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
    },
    render(overlay) {
      renderer.autoClear = true;
      renderer.render(scene, camera);
      if (overlay) {
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(overlay.scene, overlay.camera);
      }
    },
  };
}
