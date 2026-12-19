import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { enter } from './helpers/login';

async function touch(cdp: CDPSession, type: 'touchStart' | 'touchEnd', points: { x: number; y: number; id: number }[]): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 4, radiusY: 4, force: 1 })),
  });
}

async function aimAtFirstDummy(page: Page): Promise<void> {
  await page.evaluate(() => {
    const cs = window.__cs!;
    const p = cs.player();
    const d = cs.state().dummies[0]!;
    const dx = d.x - p.x;
    const dz = d.z - p.z;
    cs.controls.setView(Math.atan2(-dx, -dz), Math.atan2(1.2 - 1.62, Math.hypot(dx, dz)));
  });
}

test('피격 입자·탄피·재장전·교체 동작이 오류 없이 돈다 (§H-1)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await enter(page);
  await page.locator('.menu-item[data-choice="practice"]').tap();
  const cdp = await page.context().newCDPSession(page);
  await page.waitForTimeout(800);
  await aimAtFirstDummy(page);

  // 연사: 맞힌 자리에 피격 입자, 오른쪽으로 탄피
  await touch(cdp, 'touchStart', [{ x: 1110, y: 500, id: 1 }]);
  await expect.poll(() => page.evaluate(() => window.__cs!.state().dummies[0]!.health), { timeout: 5000 }).toBeLessThan(100);
  await page.screenshot({ path: 'test-results/fx-firing.png' });
  await touch(cdp, 'touchEnd', []);

  // 재장전: 탄창이 빠진 순간
  await touch(cdp, 'touchStart', [{ x: 1222, y: 388, id: 2 }]);
  await touch(cdp, 'touchEnd', []);
  await expect(page.locator('.hud-reload')).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'test-results/fx-reload.png' });
  await expect(page.locator('.hud-reload')).toBeHidden({ timeout: 8000 });

  // 교체: 롱샷으로 바꾸고 쏜 뒤 볼트 당기기
  await page.locator('.weapon-menu-btn').tap();
  await page.locator('.weapon-choice[data-weapon="longshot"]').tap();
  await expect(page.locator('.hud-weapon')).toHaveText('롱샷');
  await page.waitForTimeout(1500);
  await aimAtFirstDummy(page);
  await touch(cdp, 'touchStart', [{ x: 1110, y: 500, id: 3 }]);
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'test-results/fx-bolt.png' });
  expect(errors).toEqual([]);
});

test('내가 죽으면 화면이 기울고 검붉어진다 (§H1-4)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await enter(page);
  await page.locator('#menu .menu-chip[data-size="1"]').tap();
  await page.locator('.menu-item[data-choice="bomb-attack"]').tap();
  await expect(page.locator('#menu')).toBeHidden();
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const p = window.__cs!.player();
    p.health = 0;
    p.alive = false;
  });
  await expect.poll(async () => Number(await page.locator('#hud-death-fx').evaluate((e) => getComputedStyle(e).opacity)), { timeout: 10_000 }).toBeGreaterThan(0.5);
  expect(await page.evaluate(() => window.__cs!.cameraRoll())).toBeGreaterThan(0.1);
  await page.screenshot({ path: 'test-results/fx-death.png' });
  expect(errors).toEqual([]);
});
