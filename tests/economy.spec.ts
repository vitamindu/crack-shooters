import { expect, test, type Page } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

async function startBomb(page: Page): Promise<void> {
  await page.goto('/');
  await enter(page);
  await expect(page.locator('#menu')).toBeVisible();
  await play(page, 'bomb-attack', { size: 1 });
}

test('구매 창: 돈으로 사고 되팔기, 버리기·줍기·폭탄 버리기 작은 버튼 (§E-2)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startBomb(page);
  // 화면 없는 브라우저는 느려서 구매 단계를 늘려 둔다
  await page.evaluate(() => { const m = window.__cs!.match()!; m.wallet.money = 5000; m.phaseLeft = 999; });

  // 무기 선택 창 대신 구매 버튼
  await expect(page.locator('.weapon-menu-btn')).toBeHidden();
  await expect(page.locator('.hud-money')).toHaveText('돈 5000');
  await page.locator('.shop-btn').tap();
  await expect(page.locator('.shop-panel')).toBeVisible();
  await page.locator('.shop-item[data-item="lancer"]').tap();
  await expect.poll(() => page.evaluate(() => window.__cs!.player() && window.__cs!.match()!.loadout.primary?.id)).toBe('lancer');
  await expect(page.locator('.hud-money')).toHaveText('돈 2100');
  await page.locator('.shop-item[data-item="heavy"]').tap();
  await expect(page.locator('.hud-armor')).toHaveText('방어 50');
  await page.locator('.shop-item[data-item="flash"]').tap();
  await page.locator('.shop-item[data-item="flash"]').tap();
  await expect(page.locator('.shop-item[data-item="flash"] .shop-sub')).toHaveText('2 / 2개');
  await expect(page.locator('.shop-item[data-item="flash"]')).toHaveClass(/owned/);
  await page.screenshot({ path: 'test-results/shop-gear.png' });
  // 되팔기
  await page.locator('.shop-item[data-item="heavy"] .shop-sell').tap();
  await expect(page.locator('.hud-armor')).toBeHidden();
  await expect(page.locator('.hud-money')).toHaveText('돈 1700');
  // 종류별 세로 줄, 줄 안은 값싼 것부터(§E-2 E2-10)
  await expect(page.locator('.shop-col-head')).toHaveText(['권총', '기관단총', '산탄총', '소총', '저격총', '장비']);
  await expect(page.locator('.shop-col[data-col="pistol"] .shop-item')).toHaveCount(4);
  await expect(page.locator('.shop-col[data-col="sniper"] .shop-name')).toHaveText(['팔콘', '롱샷']);
  await expect(page.locator('.shop-item[data-item="lancer"] .shop-sell')).toBeVisible();
  await page.screenshot({ path: 'test-results/shop-primary.png' });
  await page.locator('.shop-close').tap();
  await expect(page.locator('.shop-panel')).toBeHidden();

  // 폭탄을 들고 있으니 폭탄 버리기 버튼, 총을 들고 있으니 버리기 버튼
  await expect(page.locator('.item-dropBomb')).toBeVisible();
  await expect(page.locator('.item-drop')).toBeVisible();
  await page.locator('.item-drop').tap();
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.drops.map((d) => d.weapon.id))).toEqual(['lancer']);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/drop.png' });
  // 칸이 찬 채로 무기 위에 서면 "줍기"
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const d = m.drops[0]!;
    const buzz = { ...d.weapon, id: 'buzz' as const };
    m.loadout.primary = buzz;
    Object.assign(m.player, { x: d.pos[0], y: d.pos[1], z: d.pos[2], vx: 0, vz: 0 });
  });
  await expect(page.locator('.item-pickup')).toBeVisible();
  await expect(page.locator('.item-pickup-name')).toHaveText('줍기 · 랜서');
  await page.screenshot({ path: 'test-results/pickup.png' });
  await page.locator('.item-pickup').tap();
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.loadout.primary?.id)).toBe('lancer');
  await page.locator('.item-dropBomb').tap();
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.bomb.status)).toBe('dropped');
  await expect(page.locator('.item-dropBomb')).toBeHidden();

  // 구매 단계가 끝나면 구매 버튼이 사라진다
  await page.evaluate(() => { window.__cs!.match()!.phaseLeft = 0.1; });
  await expect(page.locator('.shop-btn')).toBeHidden();
  expect(errors).toEqual([]);
});
