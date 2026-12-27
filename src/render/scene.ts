import * as THREE from 'three';
import { lightenShadows } from './light-shadows';
import { VIEW } from '../data/controls';
import type { MapData } from '../game/map';
import { buildMapView } from './map-view';
import { Sky } from './sky';
import { SUN_POS, SunBaker, setSunShade, syncSunLights } from './sun-bake';

/** 화면 색감: 밝기·그늘·채도·대비를 물체를 칠할 때 함께 계산한다(화면을 한 번 더 그리지 않는다) */
interface Look { exposure: number; ambient: number; fill: number; sun: number; sky: number }
/** 어둡고 선명하게(v1.7.1): 그늘을 짙게, 안개는 멀리 */
const LOOK: Look = { exposure: 0.72, ambient: 0.7, fill: 0.8, sun: 1.1, sky: 0.62 };
/** 원래 어두운 맵은 더 어둡게 하지 않고 선명하게만 한다 */
const MAP_LOOK: Partial<Record<string, Look>> = {
  cinderforge: { exposure: 1.05, ambient: 1.15, fill: 1.1, sun: 1.15, sky: 0.9 },
};
const HAZE = 1.6;
const GRADE = { sat: 1.08, contrast: 0.42 };
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\( vec3 color \) \{[^}]*\}/, `vec3 CustomToneMapping( vec3 color ) {
  color = ACESFilmicToneMapping( color );
  color = max( mix( vec3( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ), color, ${GRADE.sat.toFixed(3)} ), 0.0 );
  vec3 c = sqrt( min( color, 1.0 ) );
  c = mix( c, c * c * ( 3.0 - 2.0 * c ), ${GRADE.contrast.toFixed(3)} );
  return c * c;
}`);

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** 옆으로 기울기(라디안, 사망 연출) */
  roll?: number;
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
  /** 맵 그림·모델을 새로 받았을 때 지금 맵을 다시 만든다 */
  refreshMap(): void;
  /**
   * 월드를 그리고, 줌 중이면 화면 가운데 원(스코프) 안에만 확대한 화면을 덧그린 뒤,
   * overlay(1인칭 무기)를 깊이를 비우고 덧그린다
   */
  render(overlay?: { scene: THREE.Scene; camera: THREE.Camera }, scope?: ScopeView | null): void;
  /**
   * 셰이더를 미리 만든다(숨은 물체 포함). 경기를 시작할 때 한 번 부른다.
   * 안 하면 처음 총을 쏘고 맞는 순간(=교전 시작) 셰이더 컴파일로 화면이 멈춘다.
   */
  warm(overlay?: { scene: THREE.Scene; camera: THREE.Camera }): void;
  /** 맵만 하늘에서 비스듬히 내려다본 모습을 화면에 한 번 그린다(로딩 화면 배경) */
  renderAerial(map: MapData): void;
  /** 그래픽 품질(§F-2 F2-8): 해상도 배율·그림자. 그림자를 바꾸면 재질을 다시 만든다 */
  setQuality(pixelRatio: number, shadows: boolean): void;
}

export function createGameView(canvas: HTMLCanvasElement, map: MapData, antialias = true): GameView {
  // stencil: 적 테두리 빛이 몸 바깥(실루엣)에만 그려지게 몸이 그린 자리를 표시한다(models/operator.ts)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias, stencil: true, powerPreference: 'high-performance' });
  // 2560×1600 화면에서 픽셀비 2 그대로는 무겁다. 상한을 두고 3단계에서 측정해 조정한다.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = 1.06;
  lightenShadows();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  interface Atmosphere {
    sky: number;
    fog: number;
    fogNear: number;
    fogFar: number;
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
    sunColor: number;
    sunInt: number;
    fillColor: number;
    fillInt: number;
  }
  const DEFAULT_ATMO: Atmosphere = {
    sky: 0x9fc5e2, fog: 0xd8ccb8, fogNear: 48, fogFar: 138,
    hemiSky: 0xd7ebff, hemiGround: 0x9b7956, hemiInt: 0.95,
    sunColor: 0xfff0d4, sunInt: 2.35, fillColor: 0x9bc4ec, fillInt: 0.45,
  };
  const MAP_ATMO: Partial<Record<string, Atmosphere>> = {
    dunegate: {
      sky: 0xa4cae6, fog: 0xe2cfa6, fogNear: 52, fogFar: 165,
      hemiSky: 0xdfeeff, hemiGround: 0xb68a58, hemiInt: 1.0,
      sunColor: 0xfff0c8, sunInt: 2.45, fillColor: 0xa8c8e8, fillInt: 0.42,
    },
    sunshrine: {
      sky: 0x8fc4c8, fog: 0xc4d6be, fogNear: 46, fogFar: 160,
      hemiSky: 0xd6f4ea, hemiGround: 0x6f7c54, hemiInt: 1.0,
      sunColor: 0xffecc0, sunInt: 2.35, fillColor: 0x8ec9c2, fillInt: 0.48,
    },
    tideworks: {
      sky: 0x88bce2, fog: 0xc2d8e8, fogNear: 44, fogFar: 140,
      hemiSky: 0xdaf0ff, hemiGround: 0x5c7a8c, hemiInt: 1.02,
      sunColor: 0xf4f9ff, sunInt: 2.25, fillColor: 0x8ec4eb, fillInt: 0.52,
    },
    cinderforge: {
      sky: 0x4e322c, fog: 0x734434, fogNear: 40, fogFar: 138,
      hemiSky: 0xc2907e, hemiGround: 0xa44b24, hemiInt: 1.25,
      sunColor: 0xffd0a6, sunInt: 2.55, fillColor: 0xff925c, fillInt: 0.72,
    },
  };

  const scene = new THREE.Scene();
  const bgColor = new THREE.Color(DEFAULT_ATMO.sky);
  const fog = new THREE.Fog(DEFAULT_ATMO.fog, DEFAULT_ATMO.fogNear, DEFAULT_ATMO.fogFar);
  scene.background = bgColor;
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(VIEW.fovY, 16 / 10, 0.05, 300);
  camera.rotation.order = 'YXZ';

  // 시원한 하늘빛 + 지면 반사광
  const hemi = new THREE.HemisphereLight(DEFAULT_ATMO.hemiSky, DEFAULT_ATMO.hemiGround, DEFAULT_ATMO.hemiInt);
  scene.add(hemi);

  // 태양광 + 고해상도 정적 그림자(맵 변경 시 1회만 굽는다)
  const sun = new THREE.DirectionalLight(DEFAULT_ATMO.sunColor, DEFAULT_ATMO.sunInt);
  sun.position.set(...SUN_POS);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 130;
  sun.shadow.camera.left = -44;
  sun.shadow.camera.right = 44;
  sun.shadow.camera.top = 38;
  sun.shadow.camera.bottom = -38;
  /** 그림자 범위를 맵 크기에 맞춘다(TWINROOF 기준값에서 넓은 맵만 키운다) */
  const fitShadow = (m: MapData): void => {
    let r = 0;
    for (const b of m.boxes) {
      for (const x of [b.min[0], b.max[0]]) for (const z of [b.min[2], b.max[2]]) r = Math.max(r, Math.hypot(x, z));
    }
    const s = Math.max(1, r / 43);
    const c = sun.shadow.camera;
    c.left = -44 * s;
    c.right = 44 * s;
    c.top = 38 * s;
    c.bottom = -38 * s;
    c.far = 130 * s;
    c.updateProjectionMatrix();
  };
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);

  // 그림자 면이 너무 어둡지 않도록 부드러운 반대편 채움광
  const fill = new THREE.DirectionalLight(DEFAULT_ATMO.fillColor, DEFAULT_ATMO.fillInt);
  fill.position.set(-24, 16, -20);
  scene.add(fill);

  const applyAtmosphere = (id: string): void => {
    const a = MAP_ATMO[id] ?? DEFAULT_ATMO;
    const look = MAP_LOOK[id] ?? LOOK;
    renderer.toneMappingExposure = 1.06 * look.exposure;
    bgColor.setHex(a.sky).multiplyScalar(look.sky);
    fog.color.setHex(a.fog).multiplyScalar(look.sky);
    fog.near = a.fogNear * HAZE;
    fog.far = a.fogFar * HAZE;
    hemi.color.setHex(a.hemiSky);
    hemi.groundColor.setHex(a.hemiGround);
    hemi.intensity = a.hemiInt * look.ambient;
    sun.color.setHex(a.sunColor);
    sun.intensity = a.sunInt * look.sun;
    fill.color.setHex(a.fillColor);
    fill.intensity = a.fillInt * look.fill;
    syncSunLights({ sun, fill, hemi });
  };
  applyAtmosphere(map.id);
  const sky = new Sky();
  sky.setMap(map.id);
  scene.add(sky.mesh);

  let mapNow = map;
  let mapGroup = buildMapView(map);
  scene.add(mapGroup);

  // 맵 빛 굽기: 맵이 바뀐 뒤 처음 그리기 직전에 한 번
  const baker = new SunBaker();
  let bakeNeeded = true;
  const ensureBaked = (): void => {
    if (!bakeNeeded || !renderer.shadowMap.enabled) return;
    bakeNeeded = false;
    baker.bake(renderer, scene, mapGroup, mapNow.boxes);
    setSunShade(true);
  };
  // 그래픽 장치가 끊겼다 돌아오면 구운 그림도 사라지므로 다시 굽는다
  canvas.addEventListener('webglcontextrestored', () => {
    bakeNeeded = true;
  });

  // 스코프: 같은 위치·방향에서 좁은 시야각으로 렌더 타깃에 그린 뒤 원 모양으로 붙인다
  const scopeCam = new THREE.PerspectiveCamera(VIEW.fovY, 1, 0.05, 300);
  let scopeTarget: THREE.WebGLRenderTarget | null = null;
  // 처음부터 그림이 붙은 셰이더로 만든다(처음 줌할 때 새로 만들면 멈칫한다)
  const scopeMat = new THREE.MeshBasicMaterial({ map: new THREE.WebGLRenderTarget(16, 16).texture });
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
      mapNow = next;
      mapGroup = buildMapView(next);
      scene.add(mapGroup);
      applyAtmosphere(next.id);
      sky.setMap(next.id);
      fitShadow(next);
      bakeNeeded = true;
    },
    refreshMap() {
      const now = mapNow;
      mapGroup.name = '';
      this.setMap(now);
    },
    setPose(pose, fovY) {
      camera.position.set(pose.x, pose.y, pose.z);
      camera.rotation.set(pose.pitch, pose.yaw, pose.roll ?? 0);
      if (camera.fov !== fovY) {
        camera.fov = fovY;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
    },
    setQuality(pixelRatio, shadows) {
      const pr = Math.min(window.devicePixelRatio, pixelRatio);
      if (renderer.getPixelRatio() !== pr && viewW > 1) {
        renderer.setPixelRatio(pr);
        renderer.setSize(viewW, viewH, false);
      }
      if (renderer.shadowMap.enabled !== shadows) {
        renderer.shadowMap.enabled = shadows;
        setSunShade(shadows);
        bakeNeeded = true;
        scene.traverse((o) => {
          const m = (o as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((x) => (x.needsUpdate = true));
          else if (m) m.needsUpdate = true;
        });
      }
    },
    warm(overlay) {
      ensureBaked();
      renderer.compile(scene, camera);
      if (overlay) renderer.compile(overlay.scene, overlay.camera);
      renderer.compile(scopeScene, ortho);
      // 화면 밖 물체(처음 보는 적 등)의 지오메트리도 지금 GPU에 올린다: 시야 밖 거르기를 잠깐 끄고 1×1에 한 번 그린다
      // 1인칭 총도 같이 올린다(처음 바꿔 드는 총에서 멈칫하지 않게)
      const unculled: THREE.Object3D[] = [];
      const uncull = (o: THREE.Object3D): void => {
        if (o.frustumCulled && (o as THREE.Mesh).isMesh) {
          o.frustumCulled = false;
          unculled.push(o);
        }
      };
      scene.traverse(uncull);
      // 아직 숨어 있는 것(폭발·폭탄 불빛 등)의 그림도 지금 올린다
      scene.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | THREE.Material[] | undefined;
        if (mat && !Array.isArray(mat) && mat.map) renderer.initTexture(mat.map);
      });
      overlay?.scene.traverse(uncull);
      const tiny = new THREE.WebGLRenderTarget(1, 1);
      renderer.setRenderTarget(tiny);
      renderer.render(scene, camera);
      if (overlay) renderer.render(overlay.scene, overlay.camera);
      renderer.setRenderTarget(null);
      tiny.dispose();
      for (const o of unculled) o.frustumCulled = true;
    },
    renderAerial(m) {
      ensureBaked();
      const box = new THREE.Box3();
      for (const b of m.boxes) box.expandByPoint(new THREE.Vector3(...b.min)).expandByPoint(new THREE.Vector3(...b.max));
      const mid = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const cam = new THREE.PerspectiveCamera(32, camera.aspect, 1, 600);
      // 맵이 화면을 꽉 채우는 거리. 모서리가 조금 잘려도 빈 하늘이 안 보이는 쪽이 낫다
      const reach = Math.max(size.x / camera.aspect, size.z * 0.82) / (2 * Math.tan((32 * Math.PI) / 360));
      cam.position.set(mid.x + reach * 0.36, reach * 1.05, mid.z + reach * 0.66);
      cam.lookAt(mid.x, 0, mid.z);
      const hidden = scene.children.filter((o) => o !== mapGroup && !(o as THREE.Light).isLight && o.visible);
      for (const o of hidden) o.visible = false;
      const { near, far } = fog;
      fog.near = 500;
      fog.far = 900;
      renderer.render(scene, cam);
      fog.near = near;
      fog.far = far;
      for (const o of hidden) o.visible = true;
    },
    render(overlay, scope) {
      ensureBaked();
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
