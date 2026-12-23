import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

interface Pt { x: number; y: number; id: number }

async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', points: Pt[]): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 4, radiusY: 4, force: 1 })),
  });
}

async function tap(cdp: CDPSession, x: number, y: number): Promise<void> {
  await touch(cdp, 'touchStart', [{ x, y, id: 9 }]);
  await touch(cdp, 'touchEnd', []);
}

/** 첫 허수아비(스폰 서쪽 8m, 3m 옆) 몸통을 바라보게 한다 */
async function aimAtFirstDummy(page: Page): Promise<void> {
  await page.evaluate(() => {
    const cs = window.__cs!;
    const p = cs.player();
    const d = cs.state().dummies[0]!;
    const dx = d.x - p.x;
    const dz = d.z - p.z;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(1.2 - 1.62, Math.hypot(dx, dz));
    cs.controls.setView(yaw, pitch);
  });
}

test('발사 버튼으로 허수아비를 쏘면 피해·명중 표시·탄약이 바뀐다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await enter(page);
  await play(page, 'practice');
  const cdp = await page.context().newCDPSession(page);
  await aimAtFirstDummy(page);
  await expect(page.locator('.ammo-main')).toHaveText('30');

  // 피해 숫자는 0.9초만 떠 있고 랜서는 3발이면 쓰러뜨리므로(v0.10.7), 뜨는 순간을 기록해 둔다
  await page.evaluate(() => {
    const w = window as unknown as { __dmgSeen: number };
    w.__dmgSeen = 0;
    new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.classList.contains('dmg-num')) w.__dmgSeen++;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await touch(cdp, 'touchStart', [{ x: 1110, y: 500, id: 1 }]);
  await expect.poll(() => page.evaluate(() => window.__cs!.state().dummies[0]!.health), { timeout: 5000 }).toBeLessThan(100);
  await touch(cdp, 'touchEnd', []);
  expect(await page.evaluate(() => (window as unknown as { __dmgSeen: number }).__dmgSeen)).toBeGreaterThan(0);
  const ammo = Number(await page.locator('.ammo-main').textContent());
  expect(ammo).toBeLessThan(30);
  await page.screenshot({ path: 'test-results/shooting-1280x800.png' });

  // 장전 버튼
  await tap(cdp, 1222, 388);
  await expect(page.locator('.hud-reload')).toBeVisible();
  await expect(page.locator('.ammo-main')).toHaveText('30', { timeout: 8000 });
  expect(errors).toEqual([]);
});

test('조준 버튼: 소총은 화면 전체 줌(빨간 점), SMG는 없음, 롱샷은 원형 스코프 2단', async ({ page }) => {
  test.setTimeout(90_000); // 화면 없는 브라우저는 저격 스코프 그리기가 느리다
  await page.goto('/');
  await enter(page);
  await play(page, 'practice');
  const cdp = await page.context().newCDPSession(page);
  // 연습장 기본 무기 랜서(소총)
  await expect(page.locator('.btn-scope')).toBeVisible();
  await page.waitForTimeout(700);
  await tap(cdp, 985, 585);
  await expect(page.locator('.scope-overlay')).toBeVisible();
  await expect(page.locator('.scope-overlay')).toHaveAttribute('data-style', 'full');
  await tap(cdp, 985, 585);
  await expect(page.locator('.scope-overlay')).toBeHidden();

  await page.locator('.weapon-menu-btn').tap();
  await page.locator('.weapon-choice[data-weapon="buzz"]').tap();
  await expect(page.locator('.btn-scope')).toBeHidden();

  await page.locator('.weapon-menu-btn').tap();
  await page.locator('.weapon-choice[data-weapon="longshot"]').tap();
  await expect(page.locator('.hud-weapon')).toHaveText('롱샷');
  await expect(page.locator('.btn-scope')).toBeVisible();
  await page.waitForTimeout(1000);
  await tap(cdp, 985, 585);
  await expect(page.locator('.scope-overlay')).toBeVisible();
  await expect(page.locator('.scope-overlay')).toHaveAttribute('data-style', 'sniper');
  await page.screenshot({ path: 'test-results/scope-1280x800.png' });
  await tap(cdp, 985, 585);
  await tap(cdp, 985, 585);
  await expect(page.locator('.scope-overlay')).toBeHidden();
});

test('무기 전환: 칼 버튼과 보조무기 키는 한 번 더 누르면 총으로, 투척물을 들면 발사 버튼이 누르면 궤적·떼면 던지기', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await play(page, 'practice');
  // 버튼 정리: 교체·투척·변경 버튼은 없다
  await expect(page.locator('.btn-swap, .btn-throw, .btn-throwCycle')).toHaveCount(0);
  await expect(page.locator('.btn-fire svg')).toBeVisible();
  await expect(page.locator('.btn-reload svg')).toBeVisible();

  await expect(page.locator('.slot-melee')).toHaveCount(0);

  const cdp = await page.context().newCDPSession(page);
  const current = () => page.evaluate(() => window.__cs!.state().loadout.current);
  const knife = page.locator('.btn-knife');
  const swap = page.locator('.slot-secondary');
  await tap(cdp, 1146, 758);
  await expect.poll(current).toBe('melee');
  await expect(knife).toHaveClass(/on/);
  await tap(cdp, 1146, 758);
  await expect.poll(current).toBe('primary');
  await swap.tap();
  await expect.poll(current).toBe('secondary');
  await expect(swap).toHaveClass(/on/);
  await swap.tap();
  await expect.poll(current).toBe('primary');
  // 보조무기를 들다 칼을 꺼냈으면 보조무기로 돌아간다
  await swap.tap();
  await expect.poll(current).toBe('secondary');
  await expect(swap).toHaveClass(/on/);
  await tap(cdp, 1146, 758);
  await expect.poll(current).toBe('melee');
  await tap(cdp, 1146, 758);
  await expect.poll(current).toBe('secondary');

  await page.locator('.slot-grenade').tap();
  await expect(page.locator('.btn-fire')).toHaveClass(/throw-mode/);
  await expect(page.locator('.slot-grenade')).toHaveClass(/on/);
  await touch(cdp, 'touchStart', [{ x: 1110, y: 500, id: 1 }]);
  await expect.poll(() => page.evaluate(() => window.__cs!.state().loadout.throwArmed)).toBe(true);
  await page.screenshot({ path: 'test-results/throw-aim-1280x800.png' });
  await touch(cdp, 'touchEnd', []);
  await expect.poll(() => page.evaluate(() => window.__cs!.state().projectiles.length)).toBe(1);
  // 던지면 총으로 돌아온다
  await expect(page.locator('.btn-fire')).not.toHaveClass(/throw-mode/);
  await expect.poll(() => page.evaluate(() => window.__cs!.state().projectiles.length), { timeout: 8000 }).toBe(0);
});
