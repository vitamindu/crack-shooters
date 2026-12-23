/**
 * 그림자 읽기 줄이기: three의 PCF는 화면의 점마다 그림자 지도를 5번 읽고 그때마다 삼각함수로 자리를 흩뜨린다.
 * 태블릿에서는 이게 화면 전체에 걸려 비싸다. 한 번만 읽는다(GPU가 이웃 4칸을 알아서 섞어 가장자리는 여전히 부드럽다).
 */
import * as THREE from 'three';

const FIVE_TAPS = /float phi = interleavedGradientNoise\([^;]*;\s*shadow = \(\s*texture\( shadowMap, vec3\([\s\S]*?\) \* 0\.2;/;

/** 첫 셰이더를 만들기 전에 부른다. three가 바뀌어 못 찾으면 원래 방식 그대로 둔다(false) */
export function lightenShadows(): boolean {
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const next = src.replace(FIVE_TAPS, 'shadow = texture( shadowMap, shadowCoord.xyz );');
  THREE.ShaderChunk.shadowmap_pars_fragment = next;
  return next !== src || src.includes('shadow = texture( shadowMap, shadowCoord.xyz );');
}
