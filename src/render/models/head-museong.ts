/**
 * MUSEONG의 머리: 이마를 덮고 옆이 부푼 앞머리, 짙고 두꺼운 눈썹, 크고 둥근 갈색 뿔테, 갸름한 턱(§P).
 * 도구는 face-kit.ts.
 */
import type * as THREE from 'three';
import { Faces, HeadShape, curtainHair, ears, edgeOf, glasses, goggles, lips, mole, narrowEyes, neck, nose, shadeOf, skull, type P2 } from './face-kit';

const SCALE = 0.092;

const shape = new HeadShape([
  [0.0, 0.36, 0.72, -0.1], [0.1, 0.56, 0.87, 0.1], [0.34, 0.76, 0.93, 0.38], [0.7, 0.9, 0.95, 0.64], [1.1, 0.97, 0.96, 0.87],
  [1.5, 0.98, 0.94, 1], [1.95, 0.97, 0.95, 1.06], [2.4, 0.92, 0.92, 1.06], [2.75, 0.82, 0.78, 0.98], [3, 0.55, 0.46, 0.7], [3.1, 0.02, 0.02, 0.02],
]);
const volume = new HeadShape([
  [0.9, 0.96, 0.95, 0.92], [1.3, 1.04, 1, 1.08], [1.7, 1.2, 1.06, 1.18], [2.05, 1.29, 1.14, 1.26], [2.45, 1.27, 1.18, 1.28],
  [2.85, 1.14, 1.08, 1.18], [3.14, 0.89, 0.84, 0.93], [3.32, 0.54, 0.5, 0.58], [3.4, 0.05, 0.05, 0.05],
]);
const collar = new HeadShape([[-1, 0.95, 1.02, 0.8], [0.2, 0.72, 0.92, 0.62]]);
const shade = shadeOf(0xd9a47f);
const HAIR = [0x1d1a1c, 0x332e31, 0x272225] as const;

/** 크고 둥근 테 */
const RIM: P2 = Array.from({ length: 14 }, (_, i) => {
  const a = Math.PI - (i * Math.PI * 2) / 14;
  return [Math.cos(a) * 0.385, Math.sin(a) * 0.35 - 0.05] as const;
});

/** 앞머리 끝: 이마를 거의 덮고 눈썹 바로 위에서 들쭉날쭉하게 끝난다 */
const EDGE: P2 = [
  [-3.15, 0.85], [-2.3, 1], [-1.9, 1.4], [-1.6, 1.45], [-1.35, 1.55], [-1.12, 1.86], [-0.86, 2.02], [-0.6, 2], [-0.36, 2.08], [-0.16, 2.05],
  [0.05, 2.26], [0.2, 2.12], [0.42, 2.04], [0.63, 2.08], [0.86, 2.02], [1.12, 1.86], [1.35, 1.55], [1.6, 1.45], [1.9, 1.4], [2.3, 1], [3.15, 0.85],
];
const LOCKS = [
  [-0.62, 2.3, -0.72, 1.93, 0.1], [-0.42, 2.3, -0.42, 1.95, 0.1], [-0.24, 2.3, -0.18, 1.88, 0.08], [0.05, 2.42, 0.08, 1.76, 0.05],
  [0.26, 2.3, 0.22, 1.93, 0.07], [0.46, 2.26, 0.46, 1.93, 0.09], [0.66, 2.26, 0.76, 1.92, 0.09],
] as const;

/** MUSEONG 머리 조각(머리 중심 기준 m, 앞 -z) */
export function headMuseong(part: (color: number) => THREE.Material): THREE.Mesh[] {
  const f = new Faces();
  skull(f, shape, shade, 3, 0xdc9079);
  nose(f, shape, shade, -0.04, 1.2);
  narrowEyes(f, shape, shade, { y: 1.5, open: 0.95, brow: null });
  // 짙고 두꺼운 눈썹: 바깥쪽이 살짝 올라가고 안쪽은 옅다
  for (const s of [-1, 1]) {
    const on = (l: P2, g: number) => l.map(([x, y]) => shape.face(s * x, y, g));
    f.strip(0x2a2223, on([[0.17, 1.77], [0.34, 1.8], [0.5, 1.83], [0.66, 1.84], [0.84, 1.76]], 0.03), on([[0.18, 1.86], [0.34, 1.92], [0.5, 1.96], [0.67, 1.96], [0.86, 1.83]], 0.045));
  }
  lips(f, shape, {
    half: 0.36, line: [0.655, 0.665, 0.668, 0.675], upper: [0.76, 0.78, 0.735, 0.685], lower: [0.585, 0.59, 0.61, 0.668], under: [0.535, 0.54, 0.57, 0.662],
    colors: [0xb4766a, 0xcb8580, 0xb06a62],
  });
  curtainHair(f, { shape, volume, edge: edgeOf(EDGE), part: 1, colors: HAIR, locks: LOCKS });
  glasses(f, { cx: 0.5, cy: 1.47, rim: RIM, frame: 0x6b3a22, metal: 0x5a2f1d });
  goggles(f, collar, -2.78, 0);
  ears(f, 0xcf8870, 1.05, 1.3, 1.95);
  mole(f, shape, -0.66, 0.92, 0.014, 0x7c4f3b);
  mole(f, shape, 0.32, 1.3, 0.011, 0x5a3a30);
  neck(f, 0xc68f6b);
  return f.meshes(part, SCALE);
}
