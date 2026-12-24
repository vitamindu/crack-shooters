/**
 * 컬렉션(총기 저장 창고) · 스킨 선택용 3D 총기 사진 오프스크린 렌더러.
 * 실제 인게임 3D 무기 모델(buildViewModel)을 스튜디오 조명으로 측면 촬영해 PNG Data URL로 캐시한다.
 */
import * as THREE from 'three';
import type { SkinId } from '../data/skins';
import { WEAPONS, type WeaponId } from '../data/weapons';
import { buildViewModel } from './models/weapons';

const cache = new Map<string, string>();
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;

export function ensureStudio(): { renderer: THREE.WebGLRenderer; scene: THREE.Scene } | null {
  if (sharedRenderer && sharedScene) return { renderer: sharedRenderer, scene: sharedScene };
  try {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xdbe8ff, 0.95));

    const key = new THREE.DirectionalLight(0xffffff, 1.55);
    key.position.set(2.2, 3.4, 3.8);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x7cc4ff, 0.95);
    rim.position.set(-2.5, 1.6, -2.2);
    scene.add(rim);

    const fill = new THREE.DirectionalLight(0xffb4c0, 0.45);
    fill.position.set(0.4, -2.0, 2.2);
    scene.add(fill);

    sharedRenderer = renderer;
    sharedScene = scene;
    return { renderer, scene };
  } catch {
    return null;
  }
}

/**
 * 무기 + 스킨 조합의 3D 측면 총기 사진(PNG Data URL)을 반환한다.
 * 같은 (id, skin, width, height) 요청은 메모리 캐시에서 즉시 돌려준다.
 */
export function renderWeaponPhoto(id: WeaponId, skin: SkinId, width = 440, height = 180): string {
  const key = `${id}:${skin}:${width}x${height}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const studio = ensureStudio();
  if (!studio) return '';

  const { renderer, scene } = studio;
  renderer.setSize(width, height, false);

  const def = WEAPONS[id];
  const model = buildViewModel(id, def.cls, skin);
  // 1인칭 손·팔 메시를 제거해 순수 총기만 선명하게 촬영한다
  const toRemove: THREE.Object3D[] = [];
  model.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = obj.material;
      const isHand = Array.isArray(mat) ? mat.some((m) => m.userData?.isHand) : Boolean(mat?.userData?.isHand);
      if (isHand) toRemove.push(obj);
    }
  });
  for (const obj of toRemove) obj.removeFromParent();

  const pivot = new THREE.Group();
  pivot.add(model);

  // 총구(-Z)가 오른쪽(+X)을 향하도록 회전 + 살짝 입체 각도
  pivot.rotation.y = -Math.PI / 2 + 0.14;
  pivot.rotation.x = 0.07;
  pivot.rotation.z = def.cls === 'knife' ? 0.35 : -0.04;
  if (model.userData.karambit) {
    // 카람빗은 원형 칼날 옆면이 정면을 보게(모델 안에서 이미 옆으로 돌아가 있다)
    pivot.rotation.set(0.05, 0.22, 0);
  }

  // 칼바람은 부채꼴이 보이게 정면에서
  if (id === 'blades') pivot.rotation.set(0.35, 0, 0);

  scene.add(pivot);
  pivot.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(pivot);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  pivot.position.sub(center);

  // 왜곡이 적은 직교 투영으로 카드 비율에 딱 맞게 프레이밍
  const aspect = width / height;
  const pad = 1.22;
  const halfH = Math.max(size.y * pad * 0.5, (size.x * pad * 0.5) / aspect, 0.04);
  const halfW = halfH * aspect;
  const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.05, 20);
  cam.position.set(0, 0, 5);
  cam.lookAt(0, 0, 0);

  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(pivot);

  cache.set(key, url);
  return url;
}
