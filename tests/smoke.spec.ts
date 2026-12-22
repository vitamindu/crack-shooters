import { expect, test } from '@playwright/test';
import { E2E_NICK, loginByForm } from './helpers/login';
import { openPlay, play } from './helpers/menu';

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

  // 로그인해야 게임을 할 수 있다: 메뉴 대신 로그인 화면(뒤로 가기 없음)
  await expect(page.locator('#online .on-title')).toHaveText('로그인');
  await expect(page.locator('#online .on-login')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('#online .on-top .on-btn', { hasText: '메뉴' })).toBeHidden();
  await loginByForm(page);
  await expect(page.locator('#menu .lobby-account-name')).toHaveText(E2E_NICK);

  // 시작 메뉴: 플레이(폭파 공격·수비, 팀 데스매치, 연습장), 랭크전, 사용자 설정(온라인), 컬렉션
  await expect(page.locator('#menu .menu-item')).toHaveCount(4);
  await expect(page.locator('#menu .menu-item', { hasText: '랭크전' })).toBeVisible();
  await openPlay(page);
  await expect(page.locator('.play-mode-card')).toHaveCount(4);
  await play(page, 'practice');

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

test('로그인 유지와 로그아웃: 다시 열면 자동 로그인, 메뉴에서 로그아웃하면 로그인 화면', async ({ page }) => {
  test.setTimeout(60_000);
  // 공용 토큰은 다른 테스트가 쓰므로 여기서는 화면으로 새로 로그인한 토큰을 지운다
  await page.goto('/');
  await page.locator('#boot').tap();
  await loginByForm(page);
  await page.reload();
  await page.locator('#boot').tap();
  await expect(page.locator('#menu')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#online .on-login')).toBeHidden();
  await page.locator('#menu .lobby-logout').tap();
  await expect(page.locator('#online .on-login')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#menu')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('cs.token'))).toBeNull();
});
