import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { hookPose, karambitHand } from '../../../src/render/models/arms';
import { fingerPoints, handGeometry, type HandPose } from '../../../src/render/models/hand';

const FIST: HandPose = {
  index: [16, 26, 30], middle: [78, 98, 62], ring: [80, 100, 64], pinky: [82, 98, 62],
  thumb: [[-0.041, 0.05, -0.02], [-0.036, 0.083, -0.034], [-0.018, 0.1, -0.044]],
};

describe('손 모양(O-15)', () => {
  const g = handGeometry(FIST, { fingerless: false });
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const idx = g.getIndex()!;

  it('면이 바깥을 향한다: 부피가 양수이고 면 방향이 법선과 같다', () => {
    let vol = 0;
    let same = 0;
    for (let i = 0; i < idx.count; i += 3) {
      const [a, b, c] = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
      const u = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)] as const;
      const v = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)] as const;
      const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
      vol += (p.getX(a) * f[0] + p.getY(a) * f[1] + p.getZ(a) * f[2]) / 6;
      if (f[0] * n.getX(a) + f[1] * n.getY(a) + f[2] * n.getZ(a) > 0) same++;
    }
    expect(vol).toBeGreaterThan(0.0002);
    expect(vol).toBeLessThan(0.0008);
    expect(same / (idx.count / 3)).toBeGreaterThan(0.97);
  });

  it('실제 손 크기이고 삼각형이 너무 많지 않다', () => {
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.max.x - b.min.x).toBeGreaterThan(0.07);
    expect(b.max.x - b.min.x).toBeLessThan(0.12);
    expect(idx.count / 3).toBeLessThan(11_000);
  });

  it('카람빗: 집게손가락이 고리를 바깥(앞)에서 몸 쪽으로 지난다', () => {
    const g2 = new THREE.Group();
    const ring = new THREE.Vector3(0, 0.08, 0);
    karambitHand(g2, ring);
    g2.updateMatrixWorld(true);
    const hand = g2.children[0]!;
    const [, p1, p2, tip] = fingerPoints('index', hookPose(1).index).map((p) => new THREE.Vector3(...p).applyMatrix4(hand.matrixWorld));
    // +Z = 몸 쪽: 둘째 관절은 고리 너머, 손가락 끝은 고리보다 몸 쪽
    expect(p1!.z).toBeLessThan(ring.z);
    expect(tip!.z).toBeGreaterThan(ring.z);
    expect(tip!.z).toBeGreaterThan(p2!.z);
    // 가운데 마디가 고리 구멍(반지름 약 0.016) 안을 지난다
    const seg = new THREE.Line3(p1!, p2!);
    expect(seg.closestPointToPoint(ring, true, new THREE.Vector3()).distanceTo(ring)).toBeLessThan(0.006);
  });
});
