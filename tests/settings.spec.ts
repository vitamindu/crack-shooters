import { expect, test, type Page } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

/** 범위 입력에 값을 넣는다(터치로 막대를 끄는 것과 같은 input 이벤트) */
async function setSlider(page: Page, key: string, value: number): Promise<void> {
  await page.locator(`.set-row[data-key="${key}"] input`).evaluate((el, v) => {
    const i = el as HTMLInputElement;
    i.value = String(v);
    i.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test('설정: 감도·조준선·소리를 바꾸면 바로 적용되고 다시 켜도 남는다 (§F-2)', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await enter(page);
  await page.locator('.menu-settings:not(.menu-fullscreen)').tap();
  await expect(page.locator('#settings')).toBeVisible();

  await setSlider(page, 'sensX', 0.35);
  await expect(page.locator('.set-row[data-key="sensX"] .set-value')).toHaveText('0.35');
  expect(await page.evaluate(() => window.__cs!.controls.sensX)).toBeCloseTo(0.35);
  // 에임 어시스트 끄기
  await page.locator('.set-row[data-key="aimAssist"] .set-switch').tap();
  await expect(page.locator('.set-row[data-key="aimAssist"] .set-switch')).not.toHaveClass(/on/);

  await page.locator('.set-tab[data-tab="crosshair"]').tap();
  await page.locator('.set-row[data-key="color"] .set-chip[data-value="yellow"]').tap();
  await setSlider(page, 'length', 16);
  await page.locator('.set-row[data-key="dot"] .set-switch').tap();
  await page.screenshot({ path: 'test-results/settings-crosshair.png' });

  await page.locator('.set-tab[data-tab="graphics"]').tap();
  await page.locator('.set-row[data-key="showFps"] .set-switch').tap();
  await expect(page.locator('#hud-fps')).toHaveClass(/hidden/);
  // 적 테두리 색(F2-12)
  await page.locator('.set-row[data-key="enemyOutline"] .set-chip[data-value="purple"]').tap();
  await expect(page.locator('.set-row[data-key="enemyOutline"] .set-chip[data-value="purple"]')).toHaveClass(/on/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cs.settings.v1') ?? '{}').enemyOutline)).toBe('purple');
  await page.screenshot({ path: 'test-results/settings-graphics.png' });
  await page.locator('.set-close').tap();
  await expect(page.locator('#settings')).toBeHidden();

  // 경기 안 조준선에 적용
  await play(page, 'practice');
  await expect(page.locator('.crosshair2 .cl-l')).toHaveCSS('background-color', 'rgb(255, 225, 77)');
  await expect(page.locator('.crosshair2 .cl-l')).toHaveCSS('width', '16px');
  await expect(page.locator('.crosshair2 .cl-dot')).toBeVisible();

  // 다시 켜도 남는다
  await page.reload();
  await enter(page);
  await page.locator('.menu-settings:not(.menu-fullscreen)').tap();
  await expect(page.locator('.set-row[data-key="sensX"] .set-value')).toHaveText('0.35');
  await expect(page.locator('.set-row[data-key="aimAssist"] .set-switch')).not.toHaveClass(/on/);
  // 기본값으로
  await page.locator('.set-reset').tap();
  await expect(page.locator('.set-row[data-key="sensX"] .set-value')).toHaveText('0.20');
  expect(errors).toEqual([]);
});

test('경기 중 톱니 → 버튼 배치 편집: 끌어 옮기고 크기를 바꿔 저장하면 그 자리에서 눌린다 (F2-11)', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await enter(page);
  await play(page, 'practice');
  await page.locator('.settings-btn').tap();
  await page.locator('.set-tab[data-tab="buttons"]').tap();
  await page.locator('.set-edit').tap();
  await expect(page.locator('#button-editor')).toBeVisible();

  // 점프(1200, 660)를 왼쪽 위(1000, 300)로 끌기. 화면이 1280×800이라 설계 좌표 = 화면 좌표
  await page.mouse.move(1200, 660);
  await page.mouse.down();
  await page.mouse.move(1100, 480, { steps: 4 });
  await page.mouse.move(1000, 300, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.be-name')).toHaveText('고른 버튼: 점프');
  await page.locator('.be-slider').evaluate((el) => {
    const i = el as HTMLInputElement;
    i.value = '1.4';
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('.be-value')).toHaveText('140%');
  await page.screenshot({ path: 'test-results/button-editor.png' });
  await page.locator('.be-save').tap();
  await expect(page.locator('#button-editor')).toBeHidden();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cs.settings.v1')!).buttons.jump);
  expect(saved).toEqual({ x: 1000, y: 300, scale: 1.4 });
  await expect(page.locator('.btn-jump')).toHaveCSS('left', '948px');
  // 새 자리에서 누르면 점프한다
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 1000, y: 300, id: 1 }] });
  await expect.poll(() => page.evaluate(() => window.__cs!.player().vy > 0 || !window.__cs!.player().grounded)).toBe(true);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
});
