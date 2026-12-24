import { expect, test } from '@playwright/test';
import { E2E_NICK, enter } from './helpers/login';
import { loaded, lockAgent, openPlay } from './helpers/menu';

test('경기 전 로딩 화면: 준비하는 동안 봇 경기는 멈춰 있고, 다 되면 걷힌다 (F2-13)', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await openPlay(page);
  await page.locator('.play-mode-card[data-choice="tdm"]').tap();
  await page.locator('.play-start-btn').tap();
  // 요원 선택 창(§P P-4): 처음에는 AGENT H가 골라져 있고, 우리 팀 줄은 나와 봇 넷
  const agents = page.locator('#agents');
  await expect(agents).toBeVisible();
  await expect(agents.locator('.ag-name')).toHaveText('AGENT H');
  await expect(agents.locator('.ag-mate')).toHaveCount(5);
  await expect(agents.locator('.ag-clock')).toBeHidden();
  await agents.locator('.ag-card[data-agent="soldier"]').tap();
  await expect(agents.locator('.ag-name')).toHaveText('대원');
  await page.screenshot({ path: 'test-results/agents-soldier.png' });
  await agents.locator('.ag-card[data-agent="lee"]').tap();
  await expect(agents.locator('.ag-name')).toHaveText('LEE');
  await page.screenshot({ path: 'test-results/agents-lee.png' });
  // 뒤로 가면 메뉴, 다시 들어와 고른다
  await agents.locator('.ag-back').tap();
  await expect(agents).toBeHidden();
  await openPlay(page);
  await page.locator('.play-start-btn').tap();
  await expect(agents).toBeVisible();
  await page.screenshot({ path: 'test-results/agents.png' });
  await lockAgent(page, 'h');
  await expect(agents).toBeHidden();
  const loading = page.locator('#loading');
  await expect(loading).toBeVisible();
  await expect(loading.locator('.ld-title')).toHaveText('TWINROOF');
  await expect(loading.locator('.ld-sub')).toContainText('팀 데스매치');
  // 양쪽에 두 팀(F2-13): 왼쪽 맨 위가 나(닉네임·랭크), 봇은 난이도
  await expect(loading.locator('.ld-team.us .ld-card')).toHaveCount(5);
  await expect(loading.locator('.ld-team.them .ld-card')).toHaveCount(5);
  const me = loading.locator('.ld-card.me');
  await expect(me.locator('.ld-name')).toHaveText(E2E_NICK);
  await expect(me.locator('.rk-badge')).toBeVisible();
  await expect(me.locator('.ld-agent')).toHaveText('AGENT H');
  await expect(me.locator('.ld-av')).toHaveAttribute('data-agent', 'h');
  await expect(loading.locator('.ld-team.them .ld-av.flip')).toHaveCount(5);
  await expect(loading.locator('.ld-team.us .ld-av.flip')).toHaveCount(0);
  await expect(loading.locator('.ld-team.them .ld-note').first()).toContainText('봇');
  await expect(loading).toHaveClass(/has-view/);
  await page.screenshot({ path: 'test-results/loading.png' });
  const left = () => page.evaluate(() => window.__cs!.match()!.phaseLeft);
  const before = await left();
  await loaded(page);
  // 로딩에 걸린 시간만큼 경기 시간이 줄어들지 않는다
  expect(before - (await left())).toBeLessThan(2);
  await expect(page.locator('.play-panel')).toBeHidden();
  // 로딩이 걷힌 뒤에는 경기가 흐른다
  await expect.poll(left).toBeLessThan(before);
  // 두 번째부터는 준비된 것을 다시 쓴다
  await page.evaluate(() => window.__cs!.reset());
  await loaded(page);
});
