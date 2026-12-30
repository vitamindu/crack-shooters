import { expect, test, type Page } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

/** 컴퓨터 조작으로 바꾸고 들어간다(테스트 기기는 터치라 자동이면 터치가 된다) */
async function enterPc(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('cs.settings.v1', JSON.stringify({ input: 'pc' })));
  await page.reload();
  await expect(page.locator('.boot-hint')).toHaveText('클릭해서 시작');
  await enter(page);
}

/** TWINROOF A 지점 설치 자리 */
const SITE = [-26, 0, -11];

/** 마우스가 갇힐 때까지. 자동으로 안 되면 계속하기를 누른다 */
async function lock(page: Page): Promise<void> {
  await expect(async () => {
    if (await page.locator('.pc-pause').isVisible()) await page.locator('.pc-resume').click({ timeout: 1000 }).catch(() => undefined);
    expect(await page.evaluate(() => document.pointerLockElement?.id)).toBe('input');
  }).toPass({ timeout: 15_000 });
}

test('컴퓨터 조작: 키보드·마우스로 이동·시점·발사·무기·능력, 터치 버튼은 없다 (§F-3)', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await enterPc(page);
  await play(page, 'tdm', { agent: 'gangdu', difficulty: 'easy', size: 1 });
  await lock(page);
  for (const s of ['.btn-fire', '.btn-fire2', '.btn-jump', '.btn-crouch', '.btn-reload', '.btn-knife', '.exit-btn', '.settings-btn', '.score-btn']) await expect(page.locator(s)).toBeHidden();
  await expect(page.locator('.btn-skill .keycap')).toHaveText('E');
  await expect(page.locator('.btn-ult .keycap')).toHaveText('X');

  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    m.opts.ai = false;
    m.player.invulnerable = 999;
  });
  // 시점
  const yaw = await page.evaluate(() => window.__cs!.controls.yaw);
  await page.mouse.move(700, 400);
  await page.mouse.move(800, 400);
  await expect.poll(() => page.evaluate(() => window.__cs!.controls.yaw)).toBeLessThan(yaw);
  // 이동·앉기
  const from = await page.evaluate(() => ({ x: window.__cs!.player().x, z: window.__cs!.player().z }));
  await page.keyboard.down('s');
  await page.keyboard.down('c');
  await expect.poll(() => page.evaluate((f) => Math.hypot(window.__cs!.player().x - f.x, window.__cs!.player().z - f.z), from)).toBeGreaterThan(0.3);
  expect(await page.evaluate(() => window.__cs!.controls.crouch)).toBe(true);
  await page.keyboard.up('s');
  await page.keyboard.up('c');
  await expect.poll(() => page.evaluate(() => window.__cs!.controls.crouch)).toBe(false);
  // 무기: B로 주무기를 고르고 1·2·3으로 바꾼다. 같은 숫자를 또 눌러도 그대로
  await page.keyboard.press('b');
  await expect(page.locator('.weapon-panel')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await page.locator('.weapon-choice[data-weapon="falcon"], .weapon-col[data-group="rifle"] .weapon-choice').first().click();
  await lock(page);
  const slot = (): Promise<string> => page.evaluate(() => window.__cs!.state().loadout.current);
  for (const [key, want] of [['3', 'melee'], ['3', 'melee'], ['1', 'primary'], ['2', 'secondary'], ['2', 'secondary'], ['1', 'primary']] as const) {
    await page.keyboard.press(key);
    await page.waitForTimeout(250);
    await expect.poll(slot).toBe(want);
  }
  // 발사
  await page.waitForTimeout(1500);
  const mag = await page.evaluate(() => window.__cs!.state().loadout.primary!.mag);
  await page.mouse.down();
  await expect.poll(() => page.evaluate(() => window.__cs!.state().loadout.primary!.mag)).toBeLessThan(mag);
  await page.mouse.up();
  await page.screenshot({ path: 'test-results/pc-hud.png' });
  // 능력 E
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => window.__cs!.player().dashReady)).toBe(false);
  // 궁극기 X
  await page.evaluate(() => {
    window.__cs!.match()!.wallet.ult = 100;
  });
  await page.keyboard.press('x');
  await expect.poll(() => page.evaluate(() => window.__cs!.state().loadout.ult !== null)).toBe(true);
  // 점수판은 누르는 동안만
  await page.keyboard.down('Tab');
  await expect(page.locator('.score-panel')).toBeVisible();
  await page.keyboard.up('Tab');
  await expect(page.locator('.score-panel')).toBeHidden();
  expect(errors).toEqual([]);
});

test('컴퓨터 조작: 마우스가 풀리면 멈춤 창, 설정·나가기, 폭파 구매·설치 키 (§F-3)', async ({ page }) => {
  test.setTimeout(90_000);
  await enterPc(page);
  await play(page, 'bomb-attack', { agent: 'h', difficulty: 'easy', size: 1 });
  await lock(page);
  await page.keyboard.press('b');
  await expect(page.locator('.shop-panel')).toBeVisible();
  await page.keyboard.press('b');
  await expect(page.locator('.shop-panel')).toBeHidden();
  await lock(page);
  // Esc와 같다: 브라우저가 마우스를 풀어 준다
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.locator('.pc-pause')).toBeVisible();
  const left = await page.evaluate(() => window.__cs!.match()!.phaseLeft);
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__cs!.match()!.phaseLeft)).toBe(left);
  await page.screenshot({ path: 'test-results/pc-pause.png' });
  await page.locator('.pc-settings').click();
  await expect(page.locator('.set-row[data-key="mouseSens"]')).toBeVisible();
  await expect(page.locator('.set-tab[data-tab="buttons"]')).toBeHidden();
  await page.screenshot({ path: 'test-results/pc-settings.png' });
  await page.locator('.set-close').click();
  await lock(page);
  // 폭탄 지점에서 F를 누르고 있으면 설치
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    m.opts.ai = false;
    m.player.invulnerable = 999;
    m.phaseLeft = 0.05;
    m.bomb.carrier = 0;
  });
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.phase)).not.toBe('buy');
  await page.evaluate((c) => Object.assign(window.__cs!.player(), { x: c[0], y: c[1], z: c[2], vx: 0, vy: 0, vz: 0 }), SITE);
  await expect(page.locator('.btn-bomb')).toBeVisible();
  await page.keyboard.down('f');
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.bomb.plantProgress)).toBeGreaterThan(0.3);
  await page.screenshot({ path: 'test-results/pc-plant.png' });
  await page.keyboard.up('f');
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.locator('.pc-pause')).toBeVisible();
  await page.locator('.pc-exit').click();
  await expect(page.locator('#menu')).toBeVisible();
  await expect(page.locator('.pc-pause')).toBeHidden();
});
