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

/** 그래픽카드 없는 서버에서 셋을 함께 돌리면 1초에 두세 장만 그려서 차례로 돌린다 */
test.describe.configure({ mode: 'default' });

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
  test.setTimeout(180_000);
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
  await page.keyboard.down('ControlLeft');
  await expect.poll(() => page.evaluate((f) => Math.hypot(window.__cs!.player().x - f.x, window.__cs!.player().z - f.z), from)).toBeGreaterThan(0.3);
  expect(await page.evaluate(() => window.__cs!.controls.crouch)).toBe(true);
  await page.keyboard.up('s');
  await page.keyboard.up('ControlLeft');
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
  test.setTimeout(180_000);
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
  // 폭탄 지점에서 4를 누르고 있으면 설치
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
  await page.keyboard.down('4');
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.bomb.plantProgress), { timeout: 20_000 }).toBeGreaterThan(0.3);
  await page.screenshot({ path: 'test-results/pc-plant.png' });
  await page.keyboard.up('4');
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.locator('.pc-pause')).toBeVisible();
  await page.locator('.pc-exit').click();
  await expect(page.locator('#menu')).toBeVisible();
  await expect(page.locator('.pc-pause')).toBeHidden();
});

test('컴퓨터 조작: 앵커는 E 다음 왼쪽 클릭·회수 F, 폭탄은 4로 들어 왼쪽 클릭 설치·G로 버리기 (§F-3)', async ({ page }) => {
  test.setTimeout(180_000);
  await enterPc(page);
  await play(page, 'bomb-attack', { agent: 'lee', difficulty: 'easy', size: 1 });
  await lock(page);
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    m.opts.ai = false;
    m.player.invulnerable = 999;
    m.phaseLeft = 0.05;
    m.bomb.carrier = 0;
  });
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.phase)).not.toBe('buy');
  await page.waitForTimeout(1200);
  const mag = (): Promise<number> => page.evaluate(() => window.__cs!.state().loadout.secondary!.mag);
  const held = (): Promise<boolean> => page.evaluate(() => window.__cs!.player().anchorHeld);
  const placed = (): Promise<boolean> => page.evaluate(() => window.__cs!.player().anchor !== null);
  const click = async (): Promise<void> => {
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.up();
  };
  const full = await mag();
  // E로 들고, E를 한 번 더 누르면 도로 넣는다
  await page.keyboard.press('e');
  await expect.poll(held).toBe(true);
  await page.keyboard.press('e');
  await expect.poll(held).toBe(false);
  expect(await placed()).toBe(false);
  // E로 들고 왼쪽 클릭이면 설치. 총은 안 나간다
  await page.keyboard.press('e');
  await expect.poll(held).toBe(true);
  await click();
  await expect.poll(placed).toBe(true);
  expect(await mag()).toBe(full);
  // F로 회수
  await expect(page.locator('.btn-recall')).toBeVisible();
  await page.keyboard.press('f');
  await expect.poll(placed).toBe(false);

  // 4: 폭탄을 든다. 지점 밖에서는 클릭해도 아무 일이 없다
  const bomb = page.locator('.slot-bomb');
  await expect(bomb).toBeVisible();
  await page.keyboard.press('4');
  await expect(bomb).toHaveClass(/on/);
  await click();
  expect(await mag()).toBe(full);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/pc-bomb.png' });
  // 총으로 바꾸면 도로 넣는다
  await page.keyboard.press('2');
  await expect(bomb).not.toHaveClass(/on/);
  // 4 다음 G: 폭탄을 버리고 총은 그대로
  await page.keyboard.press('4');
  await page.keyboard.press('g');
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.bomb.status)).toBe('dropped');
  await expect(bomb).toBeHidden();
  expect(await page.evaluate(() => window.__cs!.state().loadout.secondary !== null)).toBe(true);
  // 지점에서 4를 누르고 왼쪽 클릭을 누르고 있으면 설치, 다 되면 총으로 돌아온다
  await page.evaluate((c) => {
    const m = window.__cs!.match()!;
    Object.assign(m.bomb, { status: 'carried', carrier: 0 });
    Object.assign(window.__cs!.player(), { x: c[0], y: c[1], z: c[2], vx: 0, vy: 0, vz: 0 });
  }, SITE);
  await expect(bomb).toBeVisible();
  await page.keyboard.press('4');
  await expect(bomb).toHaveClass(/on/);
  await page.mouse.down();
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.bomb.status), { timeout: 20_000 }).toBe('planted');
  await page.mouse.up();
  await expect(bomb).toBeHidden();
  expect(await mag()).toBe(full);
});

test('화면 비율이 16:9·21:9·4:3이어도 화면을 덮는 효과가 끝까지 닿는다 (§F-3 F3-10)', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.boot-hint')).toBeVisible();
  for (const [width, height] of [[1920, 1080], [2560, 1080], [1024, 768], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => ['.death-fx', '.score-panel', '.match-result', '.match-ending'].filter((s) => {
      const el = document.querySelector<HTMLElement>(s)!;
      // 경기 밖이라 부모까지 숨어 있다. 재는 동안만 보이게 한다
      const hidden: Element[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) if (e.classList.contains('hidden')) hidden.push(e);
      for (const e of hidden) e.classList.remove('hidden');
      const r = el.getBoundingClientRect();
      for (const e of hidden) e.classList.add('hidden');
      return r.left > 0.01 || r.top > 0.01 || r.right < innerWidth - 0.01 || r.bottom < innerHeight - 0.01;
    }))).toEqual([]);
  }
});
