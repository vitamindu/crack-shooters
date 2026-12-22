import { expect, test } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

test('1.0.0 화면 효과: 회복·섬광·폭발, 부활 방향, 이름표·실루엣 (§O)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await enter(page);
  await play(page, 'tdm');
  await page.waitForTimeout(800);

  // 부활 방향: 상대 스폰 쪽을 본다(상대 봇은 아직 자기 스폰 근처)
  const off = await page.evaluate(() => {
    const cs = window.__cs!;
    const p = cs.player();
    const foes = cs.bots().filter((b) => b.team === 'them');
    const x = foes.reduce((a, b) => a + b.p.x, 0) / foes.length;
    const z = foes.reduce((a, b) => a + b.p.z, 0) / foes.length;
    const d = Math.atan2(-(x - p.x), -(z - p.z)) - cs.controls.yaw;
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  });
  expect(off).toBeLessThan(0.45);

  // 회복: 연두색 효과가 나왔다 사라진다
  await expect(page.locator('.heal-fx')).toBeHidden();
  await page.evaluate(() => window.__cs!.emit({ type: 'heal', id: 0, pack: 1 }));
  await expect(page.locator('.heal-fx')).toBeVisible();
  await page.screenshot({ path: 'test-results/v1-heal.png' });
  await expect(page.locator('.heal-fx')).toBeHidden({ timeout: 5000 });

  // 적은 연막 너머, 아군은 하나는 벽 너머(20m 앞)·하나는 연막 너머
  await page.evaluate(() => {
    const cs = window.__cs!;
    const p = cs.player();
    const yaw = cs.controls.yaw;
    const at = (d: number, side: number): [number, number] => [p.x - Math.sin(yaw) * d + Math.cos(yaw) * side, p.z - Math.cos(yaw) * d - Math.sin(yaw) * side];
    const [sx, sz] = at(6, 0);
    cs.state().smokes = [{ id: 900, x: sx, y: 0, z: sz, radius: 3, left: 14 }];
    const us = cs.bots().filter((b) => b.team === 'us');
    const them = cs.bots().filter((b) => b.team === 'them');
    const hold = (): void => {
      p.health = 100;
      const put = (b: (typeof us)[number] | undefined, d: number, side: number): void => {
        if (!b) return;
        [b.p.x, b.p.z] = at(d, side);
        b.p.y = 0;
      };
      put(us[0], 45, -7);
      put(us[1], 11, 1.2);
      put(them[0], 11, -1.2);
      put(them[1], 9, 5);
      requestAnimationFrame(hold);
    };
    hold();
  });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: 'test-results/v1-smoke.png' });
  await page.evaluate(() => (window.__cs!.state().smokes = []));
  await page.waitForTimeout(300);

  // 폭발과 섬광이 오류 없이 그려진다
  await page.evaluate(() => {
    const p = window.__cs!.player();
    const yaw = window.__cs!.controls.yaw;
    window.__cs!.emit({ type: 'explode', id: 1, pos: [p.x - Math.sin(yaw) * 9, 0.1, p.z - Math.cos(yaw) * 9] });
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const cs = window.__cs!;
    const p = cs.player();
    const yaw = cs.controls.yaw + 0.35;
    cs.state().flashLeft = 3;
    cs.emit({ type: 'flash', id: 2, pos: [p.x - Math.sin(yaw) * 9, 3, p.z - Math.cos(yaw) * 9], duration: 3 });
  });
  await expect.poll(() => page.locator('.flash-overlay').evaluate((e) => Number(getComputedStyle(e).opacity))).toBe(1);
  await expect(page.locator('.flash-sun')).toHaveClass(/go/);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/v1-flash.png' });
  expect(errors).toEqual([]);
});
