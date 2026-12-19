import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { enter } from './helpers/login';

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
  await enter(page);
  await page.locator('.menu-item[data-choice="practice"]').tap();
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
  const jump = { x: 1200, y: 660, id: 3 };
  await touch(cdp, 'touchStart', [joyUp, jump]);
  await page.waitForTimeout(150);
  const air = await state(page);
  expect(air.y).toBeGreaterThan(0.3);
  await touch(cdp, 'touchEnd', [joyUp]);
  await touch(cdp, 'touchEnd', []);

  // 앉기 버튼은 토글
  const crouch = { x: 1060, y: 705, id: 4 };
  await touch(cdp, 'touchStart', [crouch]);
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(100);
  expect((await state(page)).crouched).toBe(true);
  await expect(page.locator('.btn-crouch')).toHaveClass(/on/);

  await page.screenshot({ path: 'test-results/movement-1280x800.png' });
  expect(errors).toEqual([]);
});

test('낙하 피해를 받으면 화면 가장자리가 빨갛게 됐다가 사라진다', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await page.locator('.menu-item[data-choice="practice"]').tap();
  const vignette = page.locator('#damage-vignette');
  expect(Number(await vignette.evaluate((e) => getComputedStyle(e).opacity))).toBe(0);

  // 매 프레임 불투명도 최대값을 기록한다(헤드리스는 프레임이 느려 바깥에서 재면 놓친다)
  await page.evaluate(() => {
    const w = window as unknown as { __maxVignette: number };
    w.__maxVignette = 0;
    const el = document.getElementById('damage-vignette')!;
    const loop = () => {
      w.__maxVignette = Math.max(w.__maxVignette, Number(getComputedStyle(el).opacity));
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });

  // 스폰 위 10m에서 떨어뜨린다(피해 78)
  await page.evaluate(() => {
    const p = window.__cs!.player();
    p.y = 10;
    p.peakY = 10;
    p.grounded = false;
  });
  await expect.poll(() => page.evaluate(() => window.__cs!.player().health)).toBe(22);
  await page.screenshot({ path: 'test-results/damage-1280x800.png' });
  const peak = await page.evaluate(() => (window as unknown as { __maxVignette: number }).__maxVignette);
  expect(peak).toBeGreaterThan(0.6);

  await expect.poll(async () => Number(await vignette.evaluate((e) => getComputedStyle(e).opacity)), { timeout: 5000 }).toBe(0);
});
