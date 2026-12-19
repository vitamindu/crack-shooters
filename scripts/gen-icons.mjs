// public/icons/icon.svg → PNG(192, 512, maskable 512). 아이콘을 바꿨을 때만 `npm run icons`로 다시 만들고 결과를 커밋한다.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const svg = await readFile(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function render(size, padding, out) {
  const inner = size - padding * 2;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:#0b0d10;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">` +
      `<div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`,
  );
  await writeFile(new URL(`../public/icons/${out}`, import.meta.url), await page.screenshot({ type: 'png' }));
  console.log('wrote', out);
}

await render(192, 0, 'icon-192.png');
await render(512, 0, 'icon-512.png');
// maskable은 안전 영역(가운데 80%) 안에 들어오게 여백을 둔다
await render(512, 56, 'icon-maskable-512.png');
await browser.close();
