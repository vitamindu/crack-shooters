import { expect, test } from '@playwright/test';

test('빈 3D 장면이 태블릿 크기에서 뜬다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto('/');
  await expect(page.locator('#boot-title')).toHaveText('CRACK SHOOTERS');
  await expect(page.locator('.boot-hint')).toBeVisible();

  // 첫 터치로 시작 오버레이가 사라진다
  await page.locator('#boot').tap();
  await expect(page.locator('#boot')).toBeHidden();

  // 시작 메뉴: 폭파(공격·수비), 팀 데스매치, 연습장(D2-4), 온라인(J-2)
  await expect(page.locator('#menu .menu-item')).toHaveCount(5);
  await page.locator('.menu-item[data-choice="practice"]').tap();
  await expect(page.locator('#menu')).toBeHidden();

  // WebGL 캔버스가 화면 전체를 채운다
  const box = await page.locator('#game').boundingBox();
  expect(box?.width).toBe(1280);
  expect(box?.height).toBe(800);
  const hasGl = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  });
  expect(hasGl).toBe(true);

  // 렌더 루프가 돈다(FPS 표시가 갱신됨)
  await expect(page.locator('#hud-fps')).toHaveText(/^\d+ FPS$/, { timeout: 5000 });

  // 폰트가 로드된다
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      rajdhani: document.fonts.check('700 20px Rajdhani'),
      noto: document.fonts.check('700 20px "Noto Sans KR"', '가'),
    };
  });
  expect(fonts.rajdhani).toBe(true);
  expect(fonts.noto).toBe(true);

  // 매니페스트가 연결되어 있다(PWA)
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);

  await page.screenshot({ path: 'test-results/smoke-1280x800.png' });
  expect(errors).toEqual([]);
});
