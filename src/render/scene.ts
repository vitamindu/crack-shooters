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

/** 스코프: 배율과 원 지름(화면 높이 비율) */
export interface ScopeView {
  zoom: number;
  size: number;
}

export interface GameView {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  resize(width: number, height: number): void;
  /** 카메라만 옮긴다(이펙트가 카메라 위치를 쓰기 전에 부른다) */
  setPose(pose: CameraPose, fovY: number): void;
  /** 맵을 바꾼다(메뉴에서 모드를 고를 때) */
  setMap(map: MapData): void;
  /**
   * 월드를 그리고, 줌 중이면 화면 가운데 원(스코프) 안에만 확대한 화면을 덧그린 뒤,
   * overlay(1인칭 무기)를 깊이를 비우고 덧그린다
   */
  render(overlay?: { scene: THREE.Scene; camera: THREE.Camera }, scope?: ScopeView | null): void;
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

  let mapGroup = buildMapView(map);
  scene.add(mapGroup);

  // 스코프: 같은 위치·방향에서 좁은 시야각으로 렌더 타깃에 그린 뒤 원 모양으로 붙인다
  const scopeCam = new THREE.PerspectiveCamera(VIEW.fovY, 1, 0.05, 300);
  let scopeTarget: THREE.WebGLRenderTarget | null = null;
  const scopeMat = new THREE.MeshBasicMaterial();
  const scopeCircle = new THREE.Mesh(new THREE.CircleGeometry(1, 72), scopeMat);
  const scopeRim = new THREE.Mesh(new THREE.RingGeometry(1, 1.035, 72), new THREE.MeshBasicMaterial({ color: 0x0b0b0b }));
  const scopeScene = new THREE.Scene();
  scopeScene.add(scopeCircle, scopeRim);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  let viewW = 1;
  let viewH = 1;

  return {
    renderer,
    scene,
    camera,
    resize(width, height) {
      viewW = width;
      viewH = height;
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    },
    setMap(next) {
      if (mapGroup.name === `map:${next.id}`) return;
      scene.remove(mapGroup);
      mapGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      mapGroup = buildMapView(next);
      scene.add(mapGroup);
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
    render(overlay, scope) {
      renderer.autoClear = true;
      renderer.render(scene, camera);
      if (scope) {
        const dCss = scope.size * viewH;
        const px = Math.max(16, Math.round(dCss * renderer.getPixelRatio()));
        if (!scopeTarget || scopeTarget.width !== px) {
          scopeTarget?.dispose();
          scopeTarget = new THREE.WebGLRenderTarget(px, px);
          scopeMat.map = scopeTarget.texture;
          scopeMat.needsUpdate = true;
        }
        scopeCam.position.copy(camera.position);
        scopeCam.quaternion.copy(camera.quaternion);
        const half = Math.atan((Math.tan((camera.fov * Math.PI) / 360) * scope.size) / scope.zoom);
        scopeCam.fov = (half * 360) / Math.PI;
        scopeCam.updateProjectionMatrix();
        scopeCam.updateMatrixWorld();
        renderer.setRenderTarget(scopeTarget);
        renderer.render(scene, scopeCam);
        renderer.setRenderTarget(null);
        ortho.left = -viewW / 2;
        ortho.right = viewW / 2;
        ortho.top = viewH / 2;
        ortho.bottom = -viewH / 2;
        ortho.updateProjectionMatrix();
        scopeCircle.scale.setScalar(dCss / 2);
        scopeRim.scale.setScalar(dCss / 2);
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(scopeScene, ortho);
      }
      if (overlay) {
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(overlay.scene, overlay.camera);
      }
    },
  };
}
