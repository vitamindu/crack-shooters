import { expect, test, type Page } from '@playwright/test';
import { enter } from './helpers/login';
import { lockAgent, openPlay, play } from './helpers/menu';

async function boot(page: Page): Promise<void> {
  await page.goto('/');
  await enter(page);
  await expect(page.locator('#menu')).toBeVisible();
}

test('메뉴: 플레이 패널에서 인원·난이도를 고르면 그대로 경기가 만들어지고, 다시 열어도 기억한다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await boot(page);
  await openPlay(page);
  await page.locator('.play-mode-card[data-choice="bomb-defend"]').tap();
  await page.locator('.play-chip[data-size="3"]').tap();
  await page.locator('.play-chip[data-difficulty="hard"]').tap();
  await expect(page.locator('.play-chip[data-size="3"]')).toHaveClass(/on/);
  await expect(page.locator('.play-chip[data-difficulty="hard"]')).toHaveClass(/on/);
  await page.screenshot({ path: 'test-results/play-panel.png' });
  await page.locator('.play-start-btn').tap();
  await expect(page.locator('#menu')).toBeHidden();
  await lockAgent(page, 'soldier');
  const info = await page.evaluate(() => {
    const m = window.__cs!.match()!;
    return { opts: m.opts, us: m.bots.filter((b) => b.team === 'us').length, them: m.bots.filter((b) => b.team === 'them').length };
  });
  expect(info).toMatchObject({ opts: { teamSize: 3, difficulty: 'hard' }, us: 2, them: 3 });
  await expect(page.locator('.sb-pips.us .pip')).toHaveCount(3);
  await expect(page.locator('.sb-pips.them .pip')).toHaveCount(3);

  await page.reload();
  await enter(page);
  await openPlay(page);
  await expect(page.locator('.play-chip[data-size="3"]')).toHaveClass(/on/);
  await expect(page.locator('.play-chip[data-difficulty="hard"]')).toHaveClass(/on/);
  expect(errors).toEqual([]);
});

test('봇이 나를 보면 쏜다: 체력이 줄고 피격 방향이 뜬다', async ({ page }) => {
  await boot(page);
  await play(page, 'tdm', { size: 1, difficulty: 'hard' });
  // 남쪽 열린 곳: 나는 (0, 21)에서 북쪽을 보고, 적 봇은 왼쪽 10m에서 나를 본다
  const place = () => page.evaluate(() => {
    const cs = window.__cs!;
    Object.assign(cs.player(), { x: 0, y: 0, z: 21, vx: 0, vz: 0, invulnerable: 0 });
    const e = cs.match()!.bots[0]!;
    Object.assign(e.p, { x: -10, y: 0, z: 21, vx: 0, vz: 0, invulnerable: 0 });
    e.brain.yaw = -Math.PI / 2;
  });
  await place();
  await expect.poll(() => page.evaluate(() => window.__cs!.player().health), { timeout: 10000 }).toBeLessThan(100);
  const shown = await page.evaluate(() => Array.from(document.querySelectorAll('.dmg-dir')).some((d) => Number((d as HTMLElement).style.opacity) > 0));
  expect(shown).toBe(true);
});

test('폭파: 내가 죽으면 살아 있는 아군 봇을 관전한다', async ({ page }) => {
  await boot(page);
  await play(page, 'bomb-attack', { size: 3 });
  await expect(page.locator('.spectate-label')).toBeHidden();
  await page.evaluate(() => {
    const p = window.__cs!.player();
    p.health = 0;
    p.alive = false;
  });
  await expect(page.locator('.spectate-label')).toBeVisible({ timeout: 8000 });
  await expect(page.locator('.spectate-label')).toContainText('관전 중');
});
