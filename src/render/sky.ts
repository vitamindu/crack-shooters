/**
 * 하늘(v1.8.2): 구름과 해를 그린 그림 한 장(tools/blender/sky.py)을 카메라를 따라다니는 공 안쪽에 붙인다.
 * 맨 뒤에, 다른 물체가 가리지 않은 점에만 칠하므로 그리기 한 번에 그림을 한 번 읽는 값만 든다.
 */
import * as THREE from 'three';
import { mapTexture, type MapTexture } from './map-art';

const SKIES: Partial<Record<string, MapTexture>> = {
  dunegate: 'skyDesert', sunshrine: 'skyTemple', tideworks: 'skyTide', cinderforge: 'skyForge',
};

function domeGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(10, 48, 32);
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    // 세로는 고도에 비례(0 = 지평선, 1 = 머리 위). 지평선 아래는 맨 아랫줄 색이 이어진다
    uv.setY(i, Math.asin(THREE.MathUtils.clamp(pos.getY(i) / 10, -1, 1)) / (Math.PI / 2));
  }
  return g;
}

export class Sky {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor() {
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    blank.needsUpdate = true;
    // 색은 이미 화면에 보일 그대로 그려 두었다(색감 보정·안개 없음)
    const mat = new THREE.MeshBasicMaterial({ map: blank, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
    mat.onBeforeCompile = (sh) => {
      // 언제나 가장 먼 곳에 있는 것으로 친다
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.w * 0.999999;');
    };
    mat.customProgramCacheKey = () => 'sky';
    this.mesh = new THREE.Mesh(domeGeometry(), mat);
    this.mesh.name = 'sky';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 0.5;
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (_r, _s, cam) => {
      this.mesh.matrixWorld.makeTranslation(cam.matrixWorld.elements[12]!, cam.matrixWorld.elements[13]!, cam.matrixWorld.elements[14]!);
    };
  }

  /** 맵에 맞는 하늘로 바꾼다. 그림을 아직 못 받았으면 예전처럼 한 가지 색 하늘 */
  setMap(id: string): void {
    const tex = mapTexture(SKIES[id] ?? 'skyDay');
    this.mesh.visible = tex !== null;
    if (!tex) return;
    if (this.mesh.material.map !== tex) {
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
    }
    this.mesh.material.map = tex;
  }
}
