import { expect, test } from '@playwright/test';
import { enter } from './helpers/login';
import { loaded, lockAgent, openPlay } from './helpers/menu';

test('맵 선택: 메뉴에서 SUNSHRINE을 고르면 그 맵으로 경기가 시작되고, 다시 열어도 기억한다 (§G-1-2)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await enter(page);
  await openPlay(page);
  await page.locator('.play-chip[data-map="sunshrine"]').tap();
  await expect(page.locator('.play-chip.on[data-map]')).toHaveAttribute('data-map', 'sunshrine');
  await page.locator('.play-chip[data-size="1"]').tap();
  await page.locator('.play-start-btn').tap();
  await expect(page.locator('#menu')).toBeHidden();
  await lockAgent(page, 'soldier');
  await expect.poll(() => page.evaluate(() => window.__cs!.match()?.bots.length)).toBe(1);
  // 공격 스폰(남쪽 입구 통로 z=29)에서 시작
  expect(await page.evaluate(() => window.__cs!.player().z)).toBeGreaterThan(28);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/sunshrine-start.png' });
  // 지도: A·B 지점
  await page.locator('.map-btn').tap();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/sunshrine-map.png' });
  await page.locator('.map-btn').tap();

  await page.reload();
  await enter(page);
  await openPlay(page);
  await expect(page.locator('.play-chip[data-map="sunshrine"]')).toHaveClass(/on/);
  expect(errors).toEqual([]);
});

test('새 맵: 데스매치 전용 맵은 폭파에서 숨고, 세 맵 모두 경기가 시작된다 (§G-1-2 v0.10.0)', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await enter(page);
  await openPlay(page);
  // 폭파: TIDEWORKS·CINDERFORGE 칩이 없다, SUNSHRINE은 있다
  await page.locator('.play-mode-card[data-choice="bomb-attack"]').tap();
  await expect(page.locator('.play-chip[data-map="tideworks"]')).toBeHidden();
  await expect(page.locator('.play-chip[data-map="cinderforge"]')).toBeHidden();
  await expect(page.locator('.play-chip[data-map="sunshrine"]')).toBeVisible();
  // 데스매치: 보인다. 고른 뒤 폭파로 돌아가면 기본 맵으로 바뀐다
  await page.locator('.play-mode-card[data-choice="tdm"]').tap();
  await page.locator('.play-chip[data-map="tideworks"]').tap();
  await expect(page.locator('.play-chip.on[data-map]')).toHaveAttribute('data-map', 'tideworks');
  await page.locator('.play-mode-card[data-choice="bomb-defend"]').tap();
  await expect(page.locator('.play-chip.on[data-map]')).toHaveAttribute('data-map', 'twinroof');
  await expect(page.locator('.play-chip[data-map="twinroof"]')).toHaveClass(/on/);

  const shots: { choice: 'tdm' | 'bomb-attack'; map: string; look: [number, number, number, number] }[] = [
    { choice: 'tdm', map: 'tideworks', look: [-20, 0, 6, -1.28] },
    { choice: 'tdm', map: 'cinderforge', look: [-17, 0, 6, -1.2] },
    { choice: 'bomb-attack', map: 'sunshrine', look: [0, 0, 12, 0] },
  ];
  for (const s of shots) {
    if (s.map === 'tideworks') {
      await page.locator('.play-mode-card[data-choice="tdm"]').tap();
      await page.locator(`.play-chip[data-map="${s.map}"]`).tap();
      await page.locator('.play-chip[data-size="1"]').tap();
      await page.locator('.play-start-btn').tap();
      await expect(page.locator('#menu')).toBeHidden();
      await lockAgent(page, 'soldier');
    } else {
      await page.evaluate(([c, m]) => window.__cs!.start(c as 'tdm', { teamSize: 1, difficulty: 'normal', map: m as 'tideworks' }), [s.choice, s.map]);
    }
    await loaded(page);
    await expect.poll(() => page.evaluate(() => window.__cs!.match()?.bots.length)).toBe(1);
    expect(await page.evaluate(() => window.__cs!.mapId())).toBe(s.map);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-results/${s.map}-spawn.png` });
    // 맵 안쪽을 둘러본 모습
    await page.evaluate(([x, y, z, yaw]) => {
      Object.assign(window.__cs!.player(), { x, y, z, yaw, pitch: -0.05, vx: 0, vy: 0, vz: 0 });
    }, s.look);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test-results/${s.map}-inside.png` });
  }
  expect(errors).toEqual([]);
});
