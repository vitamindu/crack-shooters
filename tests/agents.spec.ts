import { expect, test } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

test('GANGDU: 대쉬 버튼으로 미끄러지고, 킬로그·점수판에 요원 초상화가 나온다 (§P P-6·P-7)', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await play(page, 'tdm', { agent: 'gangdu', difficulty: 'easy' });
  const btn = page.locator('.btn-dash');
  await expect(btn).toBeVisible();
  await expect(btn).not.toHaveClass(/spent/);
  const at = () => page.evaluate(() => ({ x: window.__cs!.player().x, z: window.__cs!.player().z }));
  const a = await at();
  const box = (await btn.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(btn).toHaveClass(/spent/);
  await expect(btn).toHaveAttribute('data-kills', '0/2킬');
  await expect.poll(async () => {
    const b = await at();
    return Math.hypot(b.x - a.x, b.z - a.z);
  }).toBeGreaterThan(4);

  // 킬로그: 처치자는 오른쪽, 당한 쪽은 좌우반전해서 왼쪽을 본다
  await page.evaluate(() => {
    const kf = window.__cs!.pushKillFeed;
    kf({ killer: '나', killerTeam: 'us', killerAgent: 'gangdu', victim: '늑대', victimTeam: 'them', victimAgent: 'h', weapon: 'viper', head: true });
    kf({ killer: '호랑이', killerTeam: 'them', killerAgent: 'h', victim: '나', victimTeam: 'us', victimAgent: 'gangdu', weapon: 'longshot', head: false }, 3);
  });
  const row = page.locator('.kf-item', { hasText: '늑대' }).first();
  await expect(row.locator('.kf-left .kf-face')).toHaveAttribute('data-agent', 'gangdu');
  await expect(row.locator('.kf-right .kf-face')).toHaveClass(/flip/);
  await page.screenshot({ path: 'test-results/agent-match.png' });

  await page.locator('.score-btn').tap();
  await expect(page.locator('.score-panel .st-team.us .st-row.me .st-av')).toHaveAttribute('data-agent', 'gangdu');
  await expect(page.locator('.score-panel .st-team.them .st-av.flip')).toHaveCount(5);
  await page.screenshot({ path: 'test-results/agent-scores.png' });
});
