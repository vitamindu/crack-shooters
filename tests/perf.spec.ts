import { expect, test } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

/**
 * 캐릭터가 많아도 끊기지 않게(사용자 보고: 화면에 많이 나오면 끊김).
 * 5대5에서 봇 9명을 한 화면에 세우고, 월드 한 번 그리기의 그리기 호출·삼각형이 상한 안인지 본다.
 * 캐릭터 하나 = 관절 7개(재질 하나), 적은 테두리 껍데기 2겹이 더해진다.
 */
test('캐릭터 9명이 한 화면에 있어도 그리기 호출·삼각형이 상한 안이다', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await play(page, 'tdm', { size: 5 });
  await page.waitForTimeout(1500);
  const line = () => page.evaluate(() => {
    const cs = window.__cs!;
    Object.assign(cs.player(), { x: 0, y: 0, z: 21, yaw: 0, pitch: 0, invulnerable: 99 });
    cs.match()!.bots.forEach((b, i) => {
      Object.assign(b.p, { x: -6 + (i % 5) * 3, y: 0, z: 12 - Math.floor(i / 5) * 6, vx: 0, vz: 0, invulnerable: 99, alive: true, health: 100 });
    });
  });
  await line();
  await page.waitForTimeout(300);
  await line();
  await page.waitForTimeout(100);
  const g = await page.evaluate(() => window.__cs!.gpu());
  await page.screenshot({ path: 'test-results/perf-9-characters.png' });
  // 바꾸기 전(조각 28개·테두리 56개): 호출 약 560, 삼각형 약 25만
  expect(g.calls).toBeLessThan(220);
  expect(g.triangles).toBeLessThan(200_000);
});
