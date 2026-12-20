import { expect, test } from '@playwright/test';
import { enter } from './helpers/login';
import { openPlay } from './helpers/menu';

test('맵 선택: 메뉴에서 SALTYARD를 고르면 3지점 맵으로 경기가 시작되고, 다시 열어도 기억한다 (§G-1-2)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await enter(page);
  await openPlay(page);
  await page.locator('.play-chip[data-map="saltyard"]').tap();
  await expect(page.locator('#menu .lobby-map-tag')).toHaveText('SALTYARD');
  await page.locator('.play-start-btn').tap();
  await expect(page.locator('#menu')).toBeHidden();
  // 메뉴는 5대5: 1대1로 줄여 다시 시작(같은 맵)
  await page.evaluate(() => window.__cs!.start('bomb-attack', { teamSize: 1, difficulty: 'normal', map: 'saltyard' }));
  await expect.poll(() => page.evaluate(() => window.__cs!.match()?.bots.length)).toBe(1);
  // 공격 스폰(남쪽 z=31)에서 시작
  expect(await page.evaluate(() => window.__cs!.player().z)).toBeGreaterThan(28);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/saltyard-spawn.png' });
  // 지도: A·B·C 지점
  await page.locator('.map-btn').tap();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/saltyard-map.png' });
  await page.locator('.map-btn').tap();

  await page.reload();
  await enter(page);
  await expect(page.locator('#menu .lobby-map-tag')).toHaveText('SALTYARD');
  await openPlay(page);
  await expect(page.locator('.play-chip[data-map="saltyard"]')).toHaveClass(/on/);
  expect(errors).toEqual([]);
});
