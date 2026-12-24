/**
 * DR. WOO의 머리: 눈썹을 다 덮는 숱 많은 일자 앞머리, 눈꼬리가 살짝 올라간 또렷한 눈, 한쪽 입꼬리 미소, 갸름한 턱(§P). 도구는 face-kit.ts.
 */
import type * as THREE from 'three';
import { Faces, HeadShape, curtainHair, ears, edgeOf, goggles, lips, mole, narrowEyes, neck, nose, shadeOf, skull, type P2 } from './face-kit';

const SCALE = 0.091;

const shape = new HeadShape([
  [0, 0.36, 0.68, -0.1], [0.1, 0.56, 0.83, 0.12], [0.34, 0.77, 0.92, 0.4], [0.7, 0.92, 0.95, 0.66], [1.1, 1, 0.96, 0.88],
  [1.5, 1.01, 0.94, 1], [1.95, 1, 0.95, 1.08], [2.4, 0.95, 0.92, 1.08], [2.75, 0.84, 0.78, 0.98], [3, 0.56, 0.46, 0.7], [3.1, 0.02, 0.02, 0.02],
]);
/** 동그랗게 부푼 머리 */
const volume = new HeadShape([
  [0.8, 0.98, 0.95, 0.92], [1.3, 1.02, 1, 1.1], [1.6, 1.1, 1.08, 1.2], [1.9, 1.26, 1.2, 1.29], [2.3, 1.34, 1.27, 1.35],
  [2.7, 1.27, 1.2, 1.29], [3.05, 1.03, 0.97, 1.06], [3.3, 0.68, 0.62, 0.7], [3.44, 0.05, 0.05, 0.05],
]);
const collar = new HeadShape([[-1, 0.95, 1.02, 0.8], [0.2, 0.72, 0.92, 0.62]]);
const shade = shadeOf(0xd9a27c);

const EDGE: P2 = [
  [0, 1.86], [0.42, 1.82], [0.84, 1.8], [1.05, 1.72], [1.25, 1.36], [1.4, 1.6], [1.62, 1.72], [1.9, 1.45], [2.3, 0.95], [3.15, 0.8],
];
const LOCKS = [
  [-0.7, 2.0, -0.76, 1.72, 0.1], [-0.5, 2.04, -0.54, 1.74, 0.11], [-0.28, 2.06, -0.3, 1.72, 0.11], [-0.08, 2.06, -0.06, 1.76, 0.1],
  [0.14, 2.06, 0.18, 1.72, 0.11], [0.36, 2.06, 0.4, 1.75, 0.11], [0.58, 2.02, 0.64, 1.71, 0.11],
] as const;

/** DR. WOO 머리 조각(머리 중심 기준 m, 앞 -z) */
export function headWoo(part: (color: number) => THREE.Material): THREE.Mesh[] {
  const f = new Faces();
  skull(f, shape, shade, 3, 0xdc8a72);
  nose(f, shape, shade, -0.12, 1.12);
  narrowEyes(f, shape, shade, { y: 1.56, tilt: 0.12, open: 1.15, brow: null });
  lips(f, shape, {
    half: 0.38, line: [0.6, 0.605, 0.615, 0.645], upper: [0.7, 0.715, 0.685, 0.655], lower: [0.505, 0.51, 0.54, 0.635], under: [0.45, 0.456, 0.495, 0.625],
    colors: [0xb97a68, 0xc98077, 0xad6a5e],
  });
  curtainHair(f, { shape, volume, edge: edgeOf(EDGE), part: -1, colors: [0x17171b, 0x2b2c34, 0x1f1f25], locks: LOCKS });
  goggles(f, collar, -2.78, 0);
  ears(f, 0xcf8a70, 1.08, 1.28, 1.8);
  mole(f, shape, 0.4, 1.22);
  neck(f, 0xc48d68);
  return f.meshes(part, SCALE);
}
