/**
 * 맵 빛 미리 굽기(v1.0.12): 벽·바닥은 움직이지 않으므로 햇빛이 닿는 자리를 그림 한 장(R8)에 한 번만 구워 두고 붙인다.
 * 상자 면은 방향이 6가지뿐이라 빛 밝기는 꼭짓점에서 한 번 계산하면 된다 → 화면의 점마다 하던 빛 3개·그림자 지도 계산이 없어진다.
 * 굽는 것도 GPU가 한다: 이미 있는 그림자 지도를 읽어 옮겨 담으므로 그림자 모양은 전과 같다.
 */
import * as THREE from 'three';
import type { Aabb } from '../game/map';

/** 해의 자리(방향). 그림자 지도·굽기가 같이 쓴다 */
export const SUN_POS = [28, 42, 22] as const;

/** 굽는 그림의 가로·세로(칸). 한 칸이 1바이트라 8MB */
export const BAKE_W = 4096;
export const BAKE_H = 2048;
/** 면 사이 여백(칸): 멀리서 줄여 읽어도(2단계까지) 옆 면 그림자가 새지 않게 */
const PAD = 6;
const MAX_LOD = 2;
/** 1m당 칸 수의 상한. 맵이 넓으면 다 들어갈 때까지 낮춘다 */
const MAX_DENSITY = 28;

/** 면 하나가 그림에서 차지하는 자리. u·v는 월드 축 번호(0 x, 1 y, 2 z) */
export interface SunChart {
  x: number;
  y: number;
  w: number;
  h: number;
  u: 0 | 1 | 2;
  v: 0 | 1 | 2;
}

export interface SunLayout {
  density: number;
  /** 상자마다 [x면, y면, z면]. 해를 보는 면만(나머지는 햇빛이 0이라 필요 없다) */
  charts: [SunChart, SunChart, SunChart][];
}

/** 상자마다 해를 보는 세 면을 그림 한 장에 겹치지 않게 놓는다 */
export function layoutSun(boxes: readonly Aabb[]): SunLayout {
  let lo = 0;
  let hi = MAX_DENSITY;
  let best = place(boxes, hi);
  if (best) return { density: hi, charts: best };
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    const got = place(boxes, mid);
    if (got) {
      best = got;
      lo = mid;
    } else hi = mid;
  }
  if (!best) throw new Error('맵 면이 너무 많아 빛 그림에 들어가지 않는다');
  return { density: lo, charts: best };
}

function place(boxes: readonly Aabb[], density: number): SunLayout['charts'] | null {
  const all: SunChart[] = [];
  const cells = (b: Aabb, a: number): number => Math.max(2, Math.ceil((b.max[a]! - b.min[a]!) * density) + 1);
  const charts = boxes.map((b) => [0, 1, 2].map((axis) => {
    const [a, c] = ([0, 1, 2] as const).filter((k) => k !== axis) as [0 | 1 | 2, 0 | 1 | 2];
    // 긴 쪽을 가로로 눕혀 줄 높이를 아낀다
    const [u, v] = cells(b, a) >= cells(b, c) ? [a, c] : [c, a];
    const chart: SunChart = { x: 0, y: 0, w: cells(b, u), h: cells(b, v), u, v };
    all.push(chart);
    return chart;
  }) as [SunChart, SunChart, SunChart]);
  all.sort((p, q) => q.h - p.h || q.w - p.w);
  // 높이가 비슷한 것끼리 줄을 세운다. 앞줄에 남은 자리가 있으면 거기부터 채운다
  const rows: { y: number; h: number; x: number }[] = [];
  let bottom = 0;
  for (const c of all) {
    const w = c.w + PAD * 2;
    const h = c.h + PAD * 2;
    if (w > BAKE_W) return null;
    let row = rows.find((r) => r.x + w <= BAKE_W && r.h >= h);
    if (!row) {
      if (bottom + h > BAKE_H) return null;
      row = { y: bottom, h, x: 0 };
      rows.push(row);
      bottom += h;
    }
    c.x = row.x + PAD;
    c.y = row.y + PAD;
    row.x += w;
  }
  return charts;
}

/** 면 위의 점(월드) → 그림 좌표(0~1). 면의 끝은 끝 칸의 한가운데에 맞춰 바깥 칸을 읽지 않는다 */
export function sunUv(b: Aabb, c: SunChart, p: readonly number[]): [number, number] {
  const at = (axis: number, start: number, n: number, size: number): number => {
    const t = (p[axis]! - b.min[axis]!) / Math.max(1e-6, b.max[axis]! - b.min[axis]!);
    return (start + 0.5 + t * (n - 1)) / size;
  };
  return [at(c.u, c.x, c.w, BAKE_W), at(c.v, c.y, c.h, BAKE_H)];
}

/** 상자 도형(BoxGeometry, 면 순서 +x -x +y -y +z -z)에 그림 좌표를 적는다 */
export function writeSunUv(g: THREE.BufferGeometry, b: Aabb, charts: readonly SunChart[]): void {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const out = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const n = [nor.getX(i), nor.getY(i), nor.getZ(i)];
    const axis = n.findIndex((k) => k > 0.5);
    if (axis < 0) continue;
    out.set(sunUv(b, charts[axis]!, [pos.getX(i), pos.getY(i), pos.getZ(i)]), i * 2);
  }
  g.setAttribute('sunUv', new THREE.BufferAttribute(out, 2));
}

/** 굽기용 도형: 면마다 여백까지 칠하는 3×3칸. 여백은 면 끝의 빛을 그대로 늘린다 */
function bakeGeometry(boxes: readonly Aabb[], layout: SunLayout): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const atlas: number[] = [];
  const index: number[] = [];
  boxes.forEach((b, i) => layout.charts[i]!.forEach((c, axis) => {
    // 칸 경계 → 월드. 첫 칸 한가운데가 면의 시작이므로 경계는 반 칸 바깥이다(굽는 점은 칸 한가운데라 정확히 맞는다)
    const steps = (start: number, n: number, a: number): [number, number][] => {
      const len = b.max[a]! - b.min[a]!;
      const half = (0.5 / (n - 1)) * len;
      return [[start - PAD, b.min[a]!], [start, b.min[a]! - half], [start + n, b.max[a]! + half], [start + n + PAD, b.max[a]!]];
    };
    const us = steps(c.x, c.w, c.u);
    const vs = steps(c.y, c.h, c.v);
    const quad = (u0: [number, number], u1: [number, number], v0: [number, number], v1: [number, number]): void => {
      const n = pos.length / 3;
      for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const) {
        const p = [0, 0, 0];
        p[axis] = b.max[axis]!;
        p[c.u] = u[1];
        p[c.v] = v[1];
        pos.push(...p);
        nor.push(axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0);
        atlas.push(u[0] / BAKE_W, v[0] / BAKE_H);
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    const flat = (s: [number, number][], k: number): [[number, number], [number, number]] => {
      if (k === 1) return [s[1]!, s[2]!];
      const edge = k === 0 ? s[0]![1] : s[3]![1];
      return k === 0 ? [[s[0]![0], edge], [s[1]![0], edge]] : [[s[2]![0], edge], [s[3]![0], edge]];
    };
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) quad(...flat(us, x), ...flat(vs, y));
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('atlas', new THREE.Float32BufferAttribute(atlas, 2));
  g.setIndex(index);
  return g;
}

/** 구운 맵 재질이 같이 쓰는 값(맵 하나만 화면에 있으므로 한 벌이면 된다) */
const shared = {
  sunMap: { value: null as THREE.Texture | null },
  /** 1 = 구운 그림자 사용, 0 = 그림자 끔(그래픽 '낮음') */
  sunShade: { value: 0 },
  sunDir: { value: new THREE.Vector3(...SUN_POS).normalize() },
  sunColor: { value: new THREE.Color() },
  fillDir: { value: new THREE.Vector3(0, 1, 0) },
  fillColor: { value: new THREE.Color() },
  hemiSky: { value: new THREE.Color() },
  hemiGround: { value: new THREE.Color() },
};

const baked = new Map<THREE.MeshLambertMaterial, THREE.MeshBasicMaterial>();

/** 빛을 받는 재질(src)과 똑같아 보이는, 구운 빛을 붙이는 재질 */
export function bakedMaterial(src: THREE.MeshLambertMaterial): THREE.MeshBasicMaterial {
  const hit = baked.get(src);
  if (hit) {
    // 그림을 늦게 받았으면 갈아 끼운다
    hit.map = src.map;
    hit.color.copy(src.color);
    return hit;
  }
  const mat = new THREE.MeshBasicMaterial({ map: src.map, color: src.color });
  // 스스로 빛나는 재질(용암·물·금)은 같은 그림을 그만큼 더 밝힌다
  const glow = { value: src.emissiveMap ? src.emissiveIntensity : 0 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, { glow });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 sunUv;
        uniform vec3 sunDir, sunColor, fillDir, fillColor, hemiSky, hemiGround;
        varying vec2 vSunUv;
        varying vec3 vSun, vSoft;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSunUv = sunUv;
        vSun = RECIPROCAL_PI * sunColor * max(dot(normal, sunDir), 0.0);
        vSoft = RECIPROCAL_PI * (mix(hemiGround, hemiSky, 0.5 * normal.y + 0.5) + fillColor * max(dot(normal, fillDir), 0.0));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D sunMap;
        uniform float sunShade, glow;
        varying vec2 vSunUv;
        varying vec3 vSun, vSoft;`)
      .replace('vec3 outgoingLight = reflectedLight.indirectDiffuse;', `vec3 outgoingLight = reflectedLight.indirectDiffuse
        * (vSoft + vSun * mix(1.0, texture2D(sunMap, vSunUv).r, sunShade) + glow);`);
  };
  mat.customProgramCacheKey = () => 'baked-map';
  baked.set(src, mat);
  return mat;
}

let propMat: THREE.MeshBasicMaterial | null = null;

/**
 * 움직이지 않는 소품 재질(v1.8.2): 빛을 꼭짓점에서 끝내서 화면의 점마다는 색만 칠한다.
 * color의 네 번째 값 = 햇빛이 닿는 정도(vertexShade)
 */
export function propMaterial(): THREE.MeshBasicMaterial {
  if (propMat) return propMat;
  propMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  propMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec3 sunDir, sunColor, fillDir, fillColor, hemiSky, hemiGround;
        uniform float sunShade;
        varying vec3 vLit;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLit = RECIPROCAL_PI * (sunColor * max(dot(normal, sunDir), 0.0) * mix(1.0, color.a, sunShade)
          + mix(hemiGround, hemiSky, 0.5 * normal.y + 0.5) + fillColor * max(dot(normal, fillDir), 0.0));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLit;')
      .replace('vec3 outgoingLight = reflectedLight.indirectDiffuse;', 'vec3 outgoingLight = reflectedLight.indirectDiffuse * vLit;');
  };
  propMat.customProgramCacheKey = () => 'baked-prop';
  return propMat;
}

/** 어떤 점에 햇빛이 닿는지(1/0). 맵의 충돌 상자로 가려지는지 본다. 가까운 점은 한 번만 계산한다 */
export function sunProbe(boxes: readonly Aabb[]): (x: number, y: number, z: number) => number {
  const len = Math.hypot(...SUN_POS);
  const inv = SUN_POS.map((k) => len / k) as [number, number, number];
  const cache = new Map<string, number>();
  return (x, y, z) => {
    const key = `${Math.round(x * 5)},${Math.round(y * 5)},${Math.round(z * 5)}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    let lit = 1;
    for (const b of boxes) {
      // 해는 세 축 모두 + 쪽에 있다
      const near = Math.max((b.min[0] - x) * inv[0], (b.min[1] - y) * inv[1], (b.min[2] - z) * inv[2], 0);
      const far = Math.min((b.max[0] - x) * inv[0], (b.max[1] - y) * inv[1], (b.max[2] - z) * inv[2]);
      if (far > near) {
        lit = 0;
        break;
      }
    }
    cache.set(key, lit);
    return lit;
  };
}

/** 그림자 지도를 4×4로 촘촘히 읽어 굽는다(경계가 전보다 매끈하다) */
function bakeMaterial(): THREE.ShadowMaterial {
  const mat = new THREE.ShadowMaterial({ transparent: false, blending: THREE.NoBlending, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute vec2 atlas;\nvoid main() {')
      .replace('#include <fog_vertex>', 'gl_Position = vec4(atlas * 2.0 - 1.0, 0.0, 1.0);');
    sh.fragmentShader = sh.fragmentShader.replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', `
      float lit = 1.0;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        DirectionalLightShadow s = directionalLightShadows[ 0 ];
        vec4 du = dFdx(vDirectionalShadowCoord[ 0 ]);
        vec4 dv = dFdy(vDirectionalShadowCoord[ 0 ]);
        lit = 0.0;
        for (int i = 0; i < 16; i++) {
          vec2 o = (vec2(float(i % 4), float(i / 4)) + 0.5) / 4.0 - 0.5;
          lit += getShadow(directionalShadowMap[ 0 ], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, vDirectionalShadowCoord[ 0 ] + du * o.x + dv * o.y) / 16.0;
        }
      #endif
      gl_FragColor = vec4(vec3(lit), 1.0);`);
  };
  return mat;
}

export interface SunLights {
  sun: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
}

/** 빛 색·세기를 구운 재질에 옮긴다(맵마다 분위기가 다르다) */
export function syncSunLights(l: SunLights): void {
  shared.sunColor.value.copy(l.sun.color).multiplyScalar(l.sun.intensity);
  shared.fillColor.value.copy(l.fill.color).multiplyScalar(l.fill.intensity);
  shared.fillDir.value.copy(l.fill.position).normalize();
  shared.hemiSky.value.copy(l.hemi.color).multiplyScalar(l.hemi.intensity);
  shared.hemiGround.value.copy(l.hemi.groundColor).multiplyScalar(l.hemi.intensity);
}

export function setSunShade(on: boolean): void {
  shared.sunShade.value = on ? 1 : 0;
}

/**
 * 그림자 지도를 새로 그리고, 그걸 읽어 맵 빛 그림을 굽는다. 맵이 바뀔 때 한 번만 부른다.
 * 그림자를 켠 상태에서 불러야 한다.
 */
export class SunBaker {
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly mat = bakeMaterial();
  private readonly cam = new THREE.PerspectiveCamera();

  bake(renderer: THREE.WebGLRenderer, scene: THREE.Scene, map: THREE.Group, boxes: readonly Aabb[]): void {
    const layout = map.userData.sunLayout as SunLayout;
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(BAKE_W, BAKE_H, {
        format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false,
        generateMipmaps: true, minFilter: THREE.LinearMipmapNearestFilter, magFilter: THREE.LinearFilter,
      });
    }
    const before = { target: renderer.getRenderTarget(), bg: scene.background, auto: renderer.autoClear };
    const hidden = scene.children.filter((o) => o !== map && !(o as THREE.Light).isLight && o.visible);
    for (const o of hidden) o.visible = false;
    renderer.autoClear = true;
    scene.background = null;

    // 1) 맵만으로 그림자 지도를 그린다
    const tiny = new THREE.WebGLRenderTarget(1, 1);
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(tiny);
    renderer.render(scene, this.cam);

    // 2) 그림자 지도를 면마다 옮겨 담는다
    const mesh = new THREE.Mesh(bakeGeometry(boxes, layout), this.mat);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    map.visible = false;
    scene.add(mesh);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.cam);
    scene.remove(mesh);
    mesh.geometry.dispose();
    tiny.dispose();

    map.visible = true;
    for (const o of hidden) o.visible = true;
    scene.background = before.bg;
    renderer.autoClear = before.auto;
    renderer.setRenderTarget(before.target);
    this.limitMips(renderer);
    shared.sunMap.value = this.target.texture;
  }

  /** 너무 줄인 그림은 옆 면과 섞이므로 읽지 않게 막는다(three에 설정이 없어 직접 넣는다) */
  private limitMips(renderer: THREE.WebGLRenderer): void {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const tex = (renderer.properties.get(this.target!.texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!tex) return;
    renderer.state.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, MAX_LOD);
    renderer.state.unbindTexture();
  }
}
