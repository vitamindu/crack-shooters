import { expect, test } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

/** 새 무기 4종(§E-1, v0.8.5): 연습에서 골라 쏘면 탄이 줄고, 1인칭 모델이 보인다 */
test('새 무기: 스캐터·호넷·팔콘·블리츠를 골라 쏜다', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await enter(page);
  // 컬렉션(무기 창고)에 새 무기가 보인다
  await page.locator('[data-action="collection"]').tap();
  for (const name of ['스캐터', '호넷', '팔콘', '블리츠']) await expect(page.getByRole('img', { name: `${name} 기본 지급` })).toBeVisible();
  await page.screenshot({ path: 'test-results/weapons-collection.png' });
  await page.goto('/');
  await enter(page);
  await play(page, 'practice');
  const cdp = await page.context().newCDPSession(page);

  for (const [name, mag] of [['스캐터', 2], ['호넷', 13], ['팔콘', 5], ['블리츠', 30]] as const) {
    await page.locator('.weapon-menu-btn').tap();
    await page.locator('.weapon-choice', { has: page.locator('.wc-name', { hasText: name }) }).tap();
    await expect(page.locator('.ammo-main')).toHaveText(String(mag), { timeout: 5000 });
    await page.waitForTimeout(900); // 꺼내는 시간
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 1110, y: 500, id: 1 }] });
    await page.waitForTimeout(250);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => Number(await page.locator('.ammo-main').textContent())).toBeLessThan(mag);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `test-results/weapon-${mag}-${name}.png` });
  }
  expect(errors).toEqual([]);
});
