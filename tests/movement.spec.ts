import { expect, test, type CDPSession, type Page } from '@playwright/test';

interface Pt { x: number; y: number; id: number }

async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', points: Pt[]): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 4, radiusY: 4, force: 1 })),
  });
}

async function state(page: Page) {
  return page.evaluate(() => {
    const p = window.__cs!.player();
    return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, grounded: p.grounded, crouched: p.crouched };
  });
}

test('터치: 조이스틱 이동 + 시점 드래그 + 점프를 동시에(멀티터치)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.locator('#boot').tap();
  await expect(page.locator('#boot')).toBeHidden();
  const cdp = await page.context().newCDPSession(page);

  const start = await state(page);

  // 왼손: 조이스틱을 위로 끝까지
  const joy = { x: 200, y: 600, id: 1 };
  await touch(cdp, 'touchStart', [joy]);
  const joyUp = { ...joy, y: 500 };
  await touch(cdp, 'touchMove', [joyUp]);
  await page.waitForTimeout(600);
  const moved = await state(page);
  expect(moved.z).toBeLessThan(start.z - 1);
  await expect(page.locator('.joy-base')).toHaveClass(/active/);

  // 오른손: 조이스틱을 누른 채로 시점을 오른쪽으로 드래그
  const look = { x: 900, y: 300, id: 2 };
  await touch(cdp, 'touchStart', [joyUp, look]);
  for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [joyUp, { ...look, x: 900 + i * 20 }]);
  const turned = await state(page);
  expect(turned.yaw).toBeLessThan(start.yaw - 0.2);
  await touch(cdp, 'touchEnd', [joyUp]);

  // 세 번째 손가락: 점프 버튼
  const jump = { x: 1150, y: 620, id: 3 };
  await touch(cdp, 'touchStart', [joyUp, jump]);
  await page.waitForTimeout(150);
  const air = await state(page);
  expect(air.y).toBeGreaterThan(0.3);
  await touch(cdp, 'touchEnd', [joyUp]);
  await touch(cdp, 'touchEnd', []);

  // 앉기 버튼은 토글
  const crouch = { x: 1020, y: 700, id: 4 };
  await touch(cdp, 'touchStart', [crouch]);
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(100);
  expect((await state(page)).crouched).toBe(true);
  await expect(page.locator('.btn-crouch')).toHaveClass(/on/);

  await page.screenshot({ path: 'test-results/movement-1280x800.png' });
  expect(errors).toEqual([]);
});
