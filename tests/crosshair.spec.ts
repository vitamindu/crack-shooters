import { expect, test, type Page } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

/** 조준선 가운데와 3D 화면(캔버스) 가운데의 차이(CSS px) */
const offCenter = (page: Page) => page.evaluate(() => {
  const c = document.getElementById('game')!.getBoundingClientRect();
  const h = document.querySelector('.crosshair2')!.getBoundingClientRect();
  return Math.hypot(h.left - (c.left + c.width / 2), h.top - (c.top + c.height / 2));
});

test('조준선은 화면 크기 알림이 안 와도 늘 3D 화면 한가운데에 있다 (F2-7)', async ({ page }) => {
  await page.addInitScript(() => {
    // 전체화면이면 테스트가 창 크기를 못 바꾼다
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('test'));
    // 태블릿에서 전체화면·내비게이션 바가 바뀔 때처럼 resize 알림이 빠지는 상황
    window.addEventListener('resize', (e) => { if ((window as { dropResize?: boolean }).dropResize) e.stopImmediatePropagation(); }, true);
  });
  await page.goto('/');
  await enter(page);
  await play(page, 'practice');
  await expect(page.locator('.crosshair2')).not.toHaveClass(/hidden/);
  await expect.poll(() => offCenter(page)).toBeLessThan(0.6);
  await page.evaluate(() => { (window as { dropResize?: boolean }).dropResize = true; });
  for (const height of [752, 700, 800]) {
    await page.setViewportSize({ width: 1280, height });
    await expect.poll(() => offCenter(page)).toBeLessThan(0.6);
    // 그림도 늘어나지 않는다(비율이 화면과 같다)
    const ratio = await page.evaluate(() => { const c = document.getElementById('game') as HTMLCanvasElement; return (c.width / c.height) / (c.clientWidth / c.clientHeight); });
    expect(Math.abs(ratio - 1)).toBeLessThan(0.01);
  }
});

test('일어서거나 앉는 중에도 화면 높이와 총알이 나가는 높이가 같다 (E1-6)', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await play(page, 'practice');
  const gap = await page.evaluate(async () => {
    const cs = window.__cs!;
    const next = () => new Promise((r) => requestAnimationFrame(r));
    let max = 0;
    for (let k = 0; k < 6; k++) {
      cs.controls.crouch = k % 2 === 0;
      for (let i = 0; i < 6; i++) {
        await next();
        const p = cs.player();
        // 엔진의 눈높이 = 서기 1.62 / 앉기 1.12 + 전환 중 남은 값(총알 출발점)
        const eye = p.y + (p.crouched ? 1.12 : 1.62) + p.eyeCrouch + p.eyeStep;
        max = Math.max(max, Math.abs(cs.cameraY() - eye));
      }
    }
    return max;
  });
  // 화면은 한 틱 안에서 보간하므로 그만큼(최대 약 0.11m)만 허용한다
  expect(gap).toBeLessThan(0.12);
});
