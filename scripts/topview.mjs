/**
 * 맵 탑뷰 이미지 만들기(docs/00-spec.md G6): 맵 데이터 → SVG → PNG(Playwright).
 * 사용: node scripts/topview.mjs twinroof  → docs/maps/twinroof-top.png
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const id = process.argv[2] ?? 'twinroof';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const mod = await server.ssrLoadModule(`/src/data/maps/${id}.ts`);
await server.close();
const map = Object.values(mod).find((v) => v && typeof v === 'object' && v.id === id);
if (!map) throw new Error(`맵 ${id}를 찾지 못했다`);

const S = 14; // 1m = 14px
const PAD = 40;
let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
for (const b of map.boxes) {
  if (b.max[1] <= 0) continue;
  minX = Math.min(minX, b.min[0]); maxX = Math.max(maxX, b.max[0]);
  minZ = Math.min(minZ, b.min[2]); maxZ = Math.max(maxZ, b.max[2]);
}
const W = (maxX - minX) * S + PAD * 2;
const H = (maxZ - minZ) * S + PAD * 2 + 60;
const px = (x) => (x - minX) * S + PAD;
const pz = (z) => (z - minZ) * S + PAD;

/** 높이 → 색(낮을수록 밝음, 지붕 높이는 진함) */
function color(b) {
  if (b.mat === 'water') return '#4fa9d6';
  if (b.mat === 'lava') return '#ff6a1a';
  if (b.mat === 'gold') return '#d6a93a';
  if (b.mat === 'tank') return '#c9d3d8';
  if (b.thin) return '#b98a52';
  if (b.mat === 'crate') return '#c58a46';
  if (b.mat.startsWith('cargo')) return '#5f8a6a';
  if (b.mat === 'shadeCoral') return '#b86d68';
  if (b.mat === 'shadeSage') return '#4b6359';
  if (b.mat === 'shadeTower') return '#7b8a99';
  const h = b.max[1];
  if (h <= 1.5) return '#9aa3a8';
  if (h <= 3.5) return '#6f8f9e';
  if (h <= 4.5) return '#4f7182';
  return '#2e3a44';
}

const parts = [];
parts.push(`<rect width="${W}" height="${H}" fill="#d9d6cf"/>`);
// 박스(낮은 것부터)
const sorted = [...map.boxes].filter((b) => b.max[1] > 0).sort((a, b) => a.max[1] - b.max[1]);
for (const b of sorted) {
  const isRoof = b.min[1] >= 4 && b.mat !== 'crate' && (b.max[0] - b.min[0]) >= 2 && (b.max[2] - b.min[2]) >= 2;
  if (isRoof) {
    parts.push(`<rect x="${px(b.min[0])}" y="${pz(b.min[2])}" width="${(b.max[0] - b.min[0]) * S}" height="${(b.max[2] - b.min[2]) * S}" fill="${color(b)}" fill-opacity="0.22" stroke="#1c2328" stroke-width="2" stroke-dasharray="6 4"/>`);
    parts.push(`<text x="${px((b.min[0] + b.max[0]) / 2)}" y="${pz(b.min[2]) + 16}" font-size="11" font-weight="700" fill="#1c2328" text-anchor="middle" font-family="sans-serif">지붕</text>`);
    continue;
  }
  parts.push(`<rect x="${px(b.min[0])}" y="${pz(b.min[2])}" width="${(b.max[0] - b.min[0]) * S}" height="${(b.max[2] - b.min[2]) * S}" fill="${color(b)}" stroke="#1c2328" stroke-width="1"/>`);
  const h = b.max[1];
  if ((b.max[0] - b.min[0]) * S > 26 && (b.max[2] - b.min[2]) * S > 18 && h < 7.5 && b.mat !== 'crate') {
    parts.push(`<text x="${px((b.min[0] + b.max[0]) / 2)}" y="${pz((b.min[2] + b.max[2]) / 2) + 5}" font-size="13" fill="#fff" text-anchor="middle" font-family="sans-serif">${+h.toFixed(2)}m</text>`);
  }
}
// 지점(고지대 바닥 위에도 보이도록 박스 뒤에 그린다)
for (const s of map.match?.sites ?? []) {
  parts.push(`<rect x="${px(s.zone.min[0])}" y="${pz(s.zone.min[2])}" width="${(s.zone.max[0] - s.zone.min[0]) * S}" height="${(s.zone.max[2] - s.zone.min[2]) * S}" fill="rgba(255,190,50,0.38)" stroke="#e0a020" stroke-width="3" stroke-dasharray="10 6"/>`);
  parts.push(`<text x="${px((s.zone.min[0] + s.zone.max[0]) / 2)}" y="${pz((s.zone.min[2] + s.zone.max[2]) / 2) + 22}" font-size="64" font-weight="900" fill="rgba(150,90,0,0.85)" text-anchor="middle" font-family="sans-serif">${s.id}</text>`);
}
// 장벽(구매 단계)
for (const [side, list] of Object.entries(map.match?.barriers ?? {})) {
  for (const b of list) {
    parts.push(`<rect x="${px(b.min[0])}" y="${pz(b.min[2]) - 1}" width="${Math.max(3, (b.max[0] - b.min[0]) * S)}" height="${Math.max(3, (b.max[2] - b.min[2]) * S)}" fill="${side === 'attack' ? '#3d8bff' : '#ff5a4a'}" opacity="0.7"/>`);
  }
}
// 사다리·로프
for (const l of map.ladders) {
  if (l.style === 'rope') {
    const cx = px((l.min[0] + l.max[0]) / 2);
    const cz = pz((l.min[2] + l.max[2]) / 2);
    parts.push(`<circle cx="${cx}" cy="${cz}" r="7" fill="#f0c050" stroke="#1c2328" stroke-width="2"/>`);
    parts.push(`<text x="${cx}" y="${cz + 3.5}" font-size="9" font-weight="900" fill="#1c2328" text-anchor="middle" font-family="sans-serif">R</text>`);
  } else {
    parts.push(`<rect x="${px(l.min[0]) - 2}" y="${pz(l.min[2]) - 2}" width="${(l.max[0] - l.min[0]) * S + 4}" height="${(l.max[2] - l.min[2]) * S + 4}" fill="#ffffff" stroke="#000" stroke-width="2"/>`);
  }
}
// 스폰과 적 자리
const dot = (x, z, fill, r = 6) => parts.push(`<circle cx="${px(x)}" cy="${pz(z)}" r="${r}" fill="${fill}" stroke="#000" stroke-width="1.5"/>`);
for (const s of map.match?.spawns.attack ?? []) dot(s.pos[0], s.pos[2], '#3d8bff');
for (const s of map.match?.spawns.defend ?? []) dot(s.pos[0], s.pos[2], '#ff5a4a');
// 봇 길(웨이포인트 연결선)
const navPos = new Map((map.match?.nav.nodes ?? []).map((nd) => [nd.id, nd.pos]));
for (const [a, b] of map.match?.nav.links ?? []) {
  const p = navPos.get(a), q = navPos.get(b);
  if (p && q) parts.push(`<line x1="${px(p[0])}" y1="${pz(p[2])}" x2="${px(q[0])}" y2="${pz(q[2])}" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="4 3"/>`);
}
for (const s of map.match?.sites ?? []) parts.push(`<text x="${px(s.plant[0])}" y="${pz(s.plant[2]) + 5}" font-size="16" text-anchor="middle">✕</text>`);
// 범례
const ly = H - 34;
const legend = [
  ['#3d8bff', '공격 스폰/장벽'], ['#ff5a4a', '수비 스폰/장벽'], ['#6f8f9e', '높은 곳 2~3m'], ['#4f7182', '탑 4m+'],
  ['#2e3a44', '건물'], ['#c58a46', '상자'], ['#ffffff', '사다리'],
  ...(map.boxes.some((b) => b.mat.startsWith('cargo')) ? [['#5f8a6a', '컨테이너 2.6m']] : []),
  ...(map.ladders.some((l) => l.style === 'rope') ? [['#f0c050', '로프']] : []),
  ...(map.boxes.some((b) => b.mat === 'water') ? [['#4fa9d6', '물(장식)']] : []),
  ...(map.boxes.some((b) => b.mat === 'lava') ? [['#ff6a1a', '용암(난간 안)']] : []),
  ...(map.boxes.some((b) => b.mat === 'gold') ? [['#d6a93a', '황금 석상']] : []),
];
legend.forEach(([c, t], i) => {
  const x = PAD + i * ((W - PAD * 2) / legend.length);
  parts.push(`<rect x="${x}" y="${ly - 12}" width="16" height="16" fill="${c}" stroke="#000"/>`);
  parts.push(`<text x="${x + 22}" y="${ly + 1}" font-size="14" font-family="sans-serif">${t}</text>`);
});
parts.push(`<text x="${PAD}" y="28" font-size="20" font-weight="700" font-family="sans-serif">${map.name} 탑뷰 · 위가 북쪽(-Z) · 1칸 = 1m</text>`);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${parts.join('')}</svg>`;
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : undefined);
const pg = await b.newPage({ viewport: { width: Math.ceil(W), height: Math.ceil(H) } });
await pg.setContent(`<html><body style="margin:0">${svg}</body></html>`);
const out = `docs/maps/${id}-top.png`;
writeFileSync(out, await pg.screenshot({ type: 'png' }));
await b.close();
console.log(out);
