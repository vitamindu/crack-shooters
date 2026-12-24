import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// 질감은 캔버스가 필요하다(테스트 환경에는 없다): 빈 캔버스로 대신한다
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) });
const { buildOperator, setHitFlash } = await import('../../../src/render/models/operator');
const { HITBOX } = await import('../../../src/data/hitbox');

const meshesOf = (r: { root: THREE.Group }): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  r.root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};

describe('캐릭터 모델 "실사 특수부대"', () => {
  it('관절(상체·머리·팔·고관절·무릎)이 모두 있고 무릎은 고관절 아래에 붙는다', () => {
    const r = buildOperator('us');
    for (const g of [r.body, r.upper, r.headGroup, r.arms, r.legL.hip, r.legL.knee, r.legR.hip, r.legR.knee]) expect(g).toBeInstanceOf(THREE.Group);
    expect(r.legL.knee.parent).toBe(r.legL.hip);
    expect(r.headGroup.position.y).toBeCloseTo(HITBOX.head.center[1]);
  });

  it('겉모습이 히트박스 범위를 크게 벗어나지 않는다(바닥에 서고 키가 같다)', () => {
    const r = buildOperator('them');
    r.root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const geo = meshesOf(r)[0]!.geometry;
    const pos = geo.getAttribute('position');
    const joint = geo.getAttribute('joint');
    const v = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      const g = r.joints[Math.round(joint.getX(k))]!;
      // 팔·총은 빼고 몸통·머리·다리만 본다
      if (g !== r.arms) box.expandByPoint(v.fromBufferAttribute(pos, k).applyMatrix4(g.matrixWorld));
    }
    expect(box.min.y).toBeGreaterThan(-0.02);
    expect(box.min.y).toBeLessThan(0.03);
    const top = HITBOX.head.center[1] + HITBOX.head.radius;
    expect(box.max.y).toBeGreaterThan(top - 0.02);
    expect(box.max.y).toBeLessThan(top + 0.2);
  });

  it('캐릭터 하나가 메시 하나·재질 하나다: 한 번에 그린다(많아도 끊기지 않게)', () => {
    const r = buildOperator('us');
    expect(meshesOf(r)).toHaveLength(1);
    expect(r.mats).toEqual([meshesOf(r)[0]!.material]);
    const geo = meshesOf(r)[0]!.geometry;
    // 색은 꼭짓점 색으로, 움직임은 관절 번호로
    expect(geo.getAttribute('color')).toBeTruthy();
    expect(new Set(geo.getAttribute('joint').array)).toEqual(new Set([0, 1, 2, 3, 4, 5, 6]));
    // 도형은 모두 같이 쓴다
    expect(meshesOf(buildOperator('them'))[0]!.geometry).toBe(geo);
  });

  it('밝은 고글은 얼굴 앞에만 있어 보는 방향이 구분된다', () => {
    const geo = meshesOf(buildOperator('us'))[0]!.geometry;
    const [pos, joint, color] = ['position', 'joint', 'color'].map((n) => geo.getAttribute(n)!) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    let goggle = 0;
    for (let k = 0; k < pos.count; k++) {
      if (joint.getX(k) !== 1 || color.getX(k) < 0.6) continue;
      goggle++;
      expect(pos.getZ(k)).toBeLessThan(0);
    }
    expect(goggle).toBeGreaterThan(0);
  });

  it('AGENT H는 머리만 다르다: 그래도 메시 하나, 머리는 판정 근처에 있고 고글은 앞에만 있다', () => {
    const soldier = meshesOf(buildOperator('us'))[0]!.geometry;
    const r = buildOperator('them', 'h');
    expect(meshesOf(r)).toHaveLength(1);
    const geo = meshesOf(r)[0]!.geometry;
    expect(geo).not.toBe(soldier);
    expect(meshesOf(buildOperator('us', 'h'))[0]!.geometry).toBe(geo);
    const [pos, joint, color] = ['position', 'joint', 'color'].map((n) => geo.getAttribute(n)!) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    const head = new THREE.Box3();
    const v = new THREE.Vector3();
    let goggle = 0;
    for (let k = 0; k < pos.count; k++) {
      if (joint.getX(k) !== 1) continue;
      head.expandByPoint(v.fromBufferAttribute(pos, k));
      // 노란 렌즈: 빨강이 가득하고 파랑이 거의 없다
      if (color.getX(k) > 0.95 && color.getZ(k) < 0.1) {
        goggle++;
        expect(pos.getZ(k)).toBeLessThan(0);
      }
    }
    expect(goggle).toBeGreaterThan(0);
    const reach = HITBOX.head.radius + 0.04;
    expect(head.max.x).toBeLessThan(reach);
    expect(head.min.x).toBeGreaterThan(-reach);
    expect(head.max.y).toBeLessThan(reach + 0.03);
    // 대원보다 무겁지 않다
    expect(geo.index!.count).toBeLessThan(soldier.index!.count * 1.1);
  });

  it('그리기 직전에 관절 자세가 캐릭터 기준으로 담긴다(걷기·쓰러짐이 셰이더로 간다)', () => {
    const r = buildOperator('us');
    r.root.position.set(5, 0, -3);
    r.root.rotation.y = 1;
    r.legL.knee.rotation.x = -0.8;
    r.root.updateMatrixWorld(true);
    (meshesOf(r)[0]!.onBeforeRender as () => void)();
    const knee = new THREE.Vector3(0, -0.2, 0);
    const want = knee.clone().applyMatrix4(r.legL.knee.matrixWorld);
    const got = knee.clone().applyMatrix4(r.pose.value[4]!).applyMatrix4(r.root.matrixWorld);
    expect(got.distanceTo(want)).toBeLessThan(1e-5);
  });

  it('봇마다 재질이 따로라 한 봇의 피격 번쩍임이 다른 봇에 번지지 않고, 끄면 원래 발광색으로 돌아간다', () => {
    const a = buildOperator('us');
    const b = buildOperator('us');
    expect(a.mats.some((m) => b.mats.includes(m))).toBe(false);
    const base = a.mats.map((m) => m.emissive.getHex());
    setHitFlash(a.mats, true);
    expect(a.mats.every((m) => m.emissive.getHex() === 0x553333)).toBe(true);
    expect(b.mats.every((m) => m.emissive.getHex() !== 0x553333)).toBe(true);
    setHitFlash(a.mats, false);
    expect(a.mats.map((m) => m.emissive.getHex())).toEqual(base);
  });
});

describe('적 테두리 빛', () => {
  it('켜면 껍데기 한 겹(메시 하나)이 붙고, 색을 바꾸거나 끌 수 있다', async () => {
    const { setOutline, OUTLINE_HEX } = await import('../../../src/render/models/operator');
    const r = buildOperator('them');
    setOutline(r, 'yellow');
    const hulls: THREE.Mesh[] = [];
    r.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.userData.outline) hulls.push(o as THREE.Mesh);
    });
    expect(hulls.length).toBe(1);
    const color = () => ((hulls[0]!.material as THREE.ShaderMaterial).uniforms.uColor!.value as THREE.Color).getHex();
    expect(color()).toBe(OUTLINE_HEX.yellow);
    setOutline(r, 'purple');
    expect(color()).toBe(OUTLINE_HEX.purple);
    setOutline(r, null);
    expect(hulls.every((h) => !h.visible)).toBe(true);
    // 껍데기 재질은 피격 번쩍임 목록에 없다
    expect(r.mats.some((m) => hulls.some((h) => h.material === m))).toBe(false);
  });
});
