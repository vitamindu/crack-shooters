/**
 * MR. PIG의 머리: 둥근 볼, 이마 가운데가 살짝 드러난 앞머리, 크고 동그란 가는 안경(은색 다리), 이가 보이는 웃음(§P). 도구는 face-kit.ts.
 */
import type * as THREE from 'three';
import { Faces, HeadShape, curtainHair, ears, edgeOf, glasses, goggles, lips, mole, narrowEyes, neck, nose, shadeOf, skull, type P2 } from './face-kit';

const SCALE = 0.094;

const shape = new HeadShape([
  [0.02, 0.5, 0.72, -0.05], [0.12, 0.76, 0.87, 0.18], [0.36, 0.99, 0.95, 0.46], [0.7, 1.09, 0.98, 0.7], [1.1, 1.09, 0.98, 0.9],
  [1.5, 1.04, 0.95, 1], [1.95, 1, 0.95, 1.08], [2.4, 0.95, 0.92, 1.08], [2.75, 0.84, 0.78, 0.98], [3, 0.56, 0.46, 0.7], [3.1, 0.02, 0.02, 0.02],
]);
const volume = new HeadShape([
  [0.8, 1.02, 0.95, 0.94], [1.3, 1.07, 1, 1.08], [1.7, 1.14, 1.05, 1.18], [2.05, 1.21, 1.12, 1.25], [2.45, 1.2, 1.14, 1.25],
  [2.8, 1.06, 1.02, 1.14], [3.06, 0.82, 0.78, 0.9], [3.22, 0.5, 0.46, 0.55], [3.3, 0.05, 0.05, 0.05],
]);
const collar = new HeadShape([[-1, 1.02, 1.08, 0.84], [0.2, 0.8, 0.98, 0.66]]);
const shade = shadeOf(0xe2ab88);

/** 크고 동그란 렌즈 */
const RIM: P2 = Array.from({ length: 14 }, (_, i) => [Math.sin((i * Math.PI) / 7) * 0.35, Math.cos((i * Math.PI) / 7) * 0.345] as const);

const EDGE: P2 = [
  [0, 2.52], [0.21, 2.46], [0.36, 2.26], [0.63, 2.12], [0.84, 1.98], [1.05, 1.8], [1.25, 1.42], [1.4, 1.6], [1.62, 1.72], [1.9, 1.45], [2.3, 0.95], [3.15, 0.8],
];
const LOCKS = [
  [-0.3, 2.44, -0.34, 2.02, 0.08], [-0.46, 2.34, -0.52, 1.98, 0.09], [-0.18, 2.5, -0.17, 2.08, 0.05],
  [0.04, 2.5, 0.09, 2.2, 0.03], [0.3, 2.46, 0.36, 2.04, 0.07], [0.48, 2.34, 0.6, 1.98, 0.09], [-0.66, 2.2, -0.76, 1.88, 0.09], [0.68, 2.2, 0.8, 1.86, 0.09],
] as const;

/** MR. PIG 머리 조각(머리 중심 기준 m, 앞 -z) */
export function headPig(part: (color: number) => THREE.Material): THREE.Mesh[] {
  const f = new Faces();
  skull(f, shape, shade, 3, 0xe98f80);
  nose(f, shape, shade, 0.02, 1.08);
  narrowEyes(f, shape, shade, { y: 1.62, open: 1.05, brow: -0.03 });
  // 입꼬리가 올라간 웃음
  lips(f, shape, {
    half: 0.4, line: [0.735, 0.74, 0.765, 0.815], upper: [0.845, 0.855, 0.845, 0.825], lower: [0.62, 0.625, 0.665, 0.8], under: [0.555, 0.562, 0.615, 0.79],
    colors: [0xc4776b, 0xd98580, 0xbf7065], gap: 0.055,
  });
  curtainHair(f, { shape, volume, edge: edgeOf(EDGE), part: 0, colors: [0x1f1b1b, 0x352d2c, 0x292323], locks: LOCKS });
  glasses(f, { cx: 0.485, cy: 1.6, rim: RIM, frame: 0x2a2438, metal: 0xb9bcc2 });
  goggles(f, collar, -2.78, 0);
  ears(f, 0xd68f78, 1.16, 1.24, 1.95);
  mole(f, shape, 0.6, 0.62);
  neck(f, 0xcf9874);
  return f.meshes(part, SCALE);
}
