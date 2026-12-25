import { lockAgent } from './helpers/menu';
import { expect, test, type Browser, type Page } from '@playwright/test';

async function join(browser: Browser, username: string, nickname: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${nickname}] pageerror`, e.message));
  await page.goto('/');
  await page.locator('#boot').tap();
  await expect(page.locator('#online .on-status')).toHaveText('연결됨', { timeout: 15_000 });
  await page.locator('#online .on-tab', { hasText: '가입' }).tap();
  await page.locator('#online input[name="username"]').fill(username);
  await page.locator('#online input[name="password"]').fill('secret1');
  await page.locator('#online input[name="nickname"]').fill(nickname);
  await page.locator('#online .on-login .on-primary').tap();
  await expect(page.locator('#menu .lobby-account-name')).toHaveText(nickname);
  await page.locator('.menu-item[data-choice="ranked"]').tap();
  await expect(page.locator('#ranked .rk-name')).toHaveText('브론즈 1');
  return page;
}

test('랭크전: 1대1 자동 매칭 → 탈주 → 이긴 쪽 점수 상승 → 랭크전 화면으로 (§O O-11~O-14)', async ({ browser }) => {
  test.setTimeout(240_000);
  const tag = String(Date.now() % 100000);
  const a = await join(browser, `ra${tag}`, `가${tag}`);
  const b = await join(browser, `rb${tag}`, `나${tag}`);
  await a.screenshot({ path: 'test-results/ranked-screen.png' });

  // 줄을 서면 버튼이 취소로 바뀌고, 메뉴로 가도 위에 매칭 막대가 보인다
  await a.locator('.rk-size[data-size="1"]').tap();
  await a.locator('.rk-start').tap();
  await expect(a.locator('.rk-start')).toContainText('매칭 취소');
  await expect(a.locator('.rk-start')).toContainText('1/2명');
  await a.screenshot({ path: 'test-results/ranked-waiting.png' });
  await a.locator('.rk-back').tap();
  await expect(a.locator('.queue-bar')).toContainText('1대1 매칭 중');
  await a.screenshot({ path: 'test-results/ranked-bar.png' });

  await b.locator('.rk-size[data-size="1"]').tap();
  await b.locator('.rk-start').tap();
  await lockAgent(a);
  await lockAgent(b);
  await expect(a.locator('.scoreboard')).toBeVisible({ timeout: 20_000 });
  await expect(b.locator('.scoreboard')).toBeVisible({ timeout: 20_000 });
  await expect(a.locator('.queue-bar')).toBeHidden();
  await a.screenshot({ path: 'test-results/ranked-match.png' });

  // a가 나간다(탈주): 두 번 눌러야 해서 자리를 먼저 재고 바로 누른다
  const exit = (await a.locator('.exit-btn').boundingBox())!;
  await expect(async () => {
    if (!(await a.locator('#ranked').isVisible())) {
      await a.touchscreen.tap(exit.x + exit.width / 2, exit.y + exit.height / 2);
      await a.touchscreen.tap(exit.x + exit.width / 2, exit.y + exit.height / 2);
    }
    await expect(a.locator('#ranked')).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 25_000 });
  await expect(a.locator('.rk-note')).toContainText('랭크 점수');

  await expect(b.locator('.match-result')).toBeVisible({ timeout: 15_000 });
  await expect(b.locator('.match-result .rk-change')).toContainText('+75점');
  await b.screenshot({ path: 'test-results/ranked-result.png' });
  await expect(b.locator('#ranked')).toBeVisible({ timeout: 15_000 });
  await expect(b.locator('.rk-into')).toHaveText('75 / 100점');

  // 요원을 고르는 중에 상대가 나가면 취소되고 내 점수는 그대로다(§P P-4)
  for (const p of [a, b]) {
    await p.locator('.rk-size[data-size="1"]').tap();
    await p.locator('.rk-start').tap();
  }
  await expect(b.locator('#agents')).toBeVisible({ timeout: 20_000 });
  await expect(b.locator('.ag-back')).toBeHidden();
  await a.close();
  // 잠깐 끊긴 것일 수 있어서 고르는 시간(20초)이 끝날 때까지는 기다린다(§J-1)
  await expect(b.locator('#agents')).toBeHidden({ timeout: 30_000 });
  await expect(b.locator('#ranked')).toBeVisible();
  await expect(b.locator('.rk-note')).toContainText('취소');
  await expect(b.locator('.rk-into')).toHaveText('75 / 100점');
  await a.context().close();
  await b.context().close();
});
