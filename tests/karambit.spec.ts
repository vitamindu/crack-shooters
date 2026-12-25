import { expect, test } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

/** 어둠 카람빗 칼 스킨(v0.10.4): 기본 장착, 칼을 꺼내면 카람빗이 돌고, 무기 창고에 보인다 */
test('어둠 카람빗: 칼 버튼을 누르면 카람빗을 돌리며 꺼낸다', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await enter(page);
  await page.locator('[data-action="collection"]').tap();
  await expect(page.getByRole('img', { name: '칼 어둠 카람빗' })).toBeVisible();
  await page.screenshot({ path: 'test-results/karambit-collection.png' });
  await page.goto('/');
  await enter(page);
  await play(page, 'practice');
  // 조작 버튼은 화면 전체가 누름을 받아 자리로 판정한다
  await page.touchscreen.tap(1146, 758);
  for (const [ms, n] of [[120, 1], [150, 2], [200, 3], [700, 4]] as const) {
    await page.waitForTimeout(ms);
    await page.screenshot({ path: `test-results/karambit-draw-${n}.png` });
  }
  // 휘둘러도 새로 준비하는 것이 없고, 손 화면은 적은 횟수로 그린다
  const swing = await page.evaluate(async () => {
    const cs = window.__cs!;
    const raf = () => new Promise<number>((res) => requestAnimationFrame(res));
    const before = cs.gpu();
    for (let i = 0; i < 4; i++) {
      cs.emit({ type: 'swing', weapon: 'knife', hit: false } as never);
      for (let k = 0; k < 12; k++) await raf();
    }
    const after = cs.gpu();
    return { programs: after.programs - before.programs, geometries: after.geometries - before.geometries, textures: after.textures - before.textures };
  });
  await page.screenshot({ path: 'test-results/karambit-swing.png' });
  expect(swing).toEqual({ programs: 0, geometries: 0, textures: 0 });
  expect(errors).toEqual([]);
});
