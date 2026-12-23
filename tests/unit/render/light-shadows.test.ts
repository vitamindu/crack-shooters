import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { lightenShadows } from '../../../src/render/light-shadows';

describe('그림자 읽기 줄이기', () => {
  it('해 그림자를 점마다 한 번만 읽는다(three를 올려 셰이더가 바뀌면 여기서 걸린다)', () => {
    const before = THREE.ShaderChunk.shadowmap_pars_fragment;
    expect(lightenShadows()).toBe(true);
    const after = THREE.ShaderChunk.shadowmap_pars_fragment;
    expect(after).not.toBe(before);
    const body = after.slice(after.indexOf('float getShadow( sampler2DShadow'), after.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )'));
    expect(body.match(/texture\(/g)).toHaveLength(1);
    expect(lightenShadows()).toBe(true);
  });
});
