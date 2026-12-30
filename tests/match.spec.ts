import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { enter } from './helpers/login';
import { lockAgent, play, type PlayChoice } from './helpers/menu';

async function touch(cdp: CDPSession, type: 'touchStart' | 'touchEnd', x = 0, y = 0): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 3, radiusX: 4, radiusY: 4, force: 1 }],
  });
}

async function start(page: Page, choice: PlayChoice, size = '5'): Promise<void> {
  await page.goto('/');
  await enter(page);
  await play(page, choice, { size: Number(size) });
}

/** 지금 단계를 곧 끝낸다(헤드리스는 느려서 기다리지 않는다) */
async function skipPhase(page: Page): Promise<void> {
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    m.phaseLeft = 0.05;
  });
}

test('폭파(공격): 구매 단계 → 지점에서 설치 버튼 3초 → 폭발 → 라운드 승리', async ({ page }) => {
  test.setTimeout(90_000); // 화면 없는 브라우저가 느리면 30초를 넘긴다
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // 1대1, 내가 봇에게 죽지 않게 해서 규칙 흐름만 본다
  await start(page, 'bomb-attack', '1');
  await page.evaluate(() => {
    window.__cs!.player().invulnerable = 1e9;
  });
  await expect(page.locator('.sb-pips.us .pip')).toHaveCount(1);
  await expect(page.locator('.sb-timer')).toContainText('구매');
  await expect(page.locator('.sb-round')).toContainText('라운드 1 · 공격');
  // 폭파 모드는 무기 선택 창 대신 구매(§E-2)
  await expect(page.locator('.shop-btn')).toBeVisible();
  await expect(page.locator('.weapon-menu-btn')).toBeHidden();

  await skipPhase(page);
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.phase)).toBe('live');
  await expect(page.locator('.shop-btn')).toBeHidden();
  await expect(page.locator('.btn-bomb')).toBeHidden();

  // A 지점으로 옮기면 설치 버튼이 생긴다
  await page.evaluate(() => {
    Object.assign(window.__cs!.player(), { x: -26, y: 0, z: -11, vx: 0, vz: 0, peakY: 0 });
  });
  await expect(page.locator('.btn-bomb')).toBeVisible();
  await expect(page.locator('.btn-bomb')).toHaveText('설치');

  const cdp = await page.context().newCDPSession(page);
  await touch(cdp, 'touchStart', 915, 695);
  await expect(page.locator('.bomb-progress')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.bomb.status), { timeout: 15000 }).toBe('planted');
  await touch(cdp, 'touchEnd');
  await expect(page.locator('.sb-timer')).toContainText('폭탄');

  // 폭발에서 멀리 옮기고 시간을 줄인다
  await page.evaluate(() => {
    Object.assign(window.__cs!.player(), { x: 0, y: 0, z: 20, peakY: 0 });
  });
  await skipPhase(page);
  await expect(page.locator('.round-banner .rb-title')).toHaveText('라운드 승리', { timeout: 10000 });
  await expect(page.locator('.round-banner .rb-sub')).toHaveText('폭탄 폭발');
  await expect(page.locator('.sb-score.us')).toHaveText('1');
  expect(errors).toEqual([]);
});

test('팀 데스매치: 목표 킬이면 결과 화면, 다시 하기로 새 경기, 나가기로 메뉴', async ({ page }) => {
  await start(page, 'tdm');
  await expect(page.locator('.sb-round')).toContainText('팀 데스매치');
  // 경기 중에도 톱니는 설정을 연다(위쪽 점수 칸이 덮지 않는다)
  await page.locator('.settings-btn').tap();
  await expect(page.locator('#settings')).toBeVisible();
  await expect(page.locator('.score-panel')).toBeHidden();
  await page.locator('.set-close').tap();
  // 점수표 버튼: 누르면 두 팀 표, 다시 누르면 닫힌다(§J-5 J5-3)
  await page.locator('.score-btn').tap();
  await expect(page.locator('.score-panel')).toBeVisible();
  await expect(page.locator('.score-panel .st-team.us .st-row.me')).toContainText('나');
  await page.screenshot({ path: 'test-results/score-panel.png' });
  await page.locator('.score-panel').tap();
  await expect(page.locator('.score-panel')).toBeHidden();
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    m.stats.byId[0]!.kills = 7;
    m.score.us = 50;
    m.score.them = 0;
  });
  await expect(page.locator('.match-result .mr-title')).toHaveText('승리');
  // 점수를 넣는 바로 그 순간 봇이 잡으면 한 점 더 붙는다
  await expect(page.locator('.match-result .mr-sub')).toHaveText(/^5\d : \d 킬$/);
  // 결과 화면 점수판과 MVP(이긴 팀에서 점수 1등 = 7킬인 나)
  await expect(page.locator('.match-result .st-team')).toHaveCount(2);
  await expect(page.locator('.match-result .st-row.me .st-name')).toHaveText('★ 나');
  await expect(page.locator('.match-result .mr-mvp')).toContainText('MVP 나');
  await page.screenshot({ path: 'test-results/match-result.png' });
  await page.locator('.mr-btn', { hasText: '다시 하기' }).tap();
  await lockAgent(page, 'h');
  await expect(page.locator('.match-result')).toBeHidden();
  await expect(page.locator('.sb-score.us')).toHaveText('0');

  await page.locator('.exit-btn').tap();
  await expect(page.locator('#menu')).toBeVisible();
});

test('지도 버튼: 열면 맵과 내 위치, 누르면 닫힌다', async ({ page }) => {
  await start(page, 'bomb-attack');
  await expect(page.locator('.map-panel')).toBeHidden();
  await page.locator('.map-btn').tap();
  await expect(page.locator('.map-panel')).toBeVisible();
  // 바탕(맵)과 표시(내 화살표) 캔버스 모두 뭔가 그려져 있다
  const painted = await page.evaluate(() => Array.from(document.querySelectorAll('.map-panel canvas')).map((c) => {
    const cv = c as HTMLCanvasElement;
    const d = cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++;
    return n;
  }));
  expect(painted[0]).toBeGreaterThan(10000);
  expect(painted[1]).toBeGreaterThan(50);
  await page.locator('.map-panel').tap();
  await expect(page.locator('.map-panel')).toBeHidden();
});

test('지도: 보이는 적은 빨간 점, 놓치면 마지막 자리에 ? (D2-16)', async ({ page }) => {
  await start(page, 'tdm', '1');
  /** 미니맵 표시 층에서 그 색에 가까운 점의 수 */
  const count = (rgb: [number, number, number]) => page.evaluate(([r, g, b]) => {
    const c = document.querySelectorAll<HTMLCanvasElement>('.minimap canvas')[1]!;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 250 && Math.abs(d[i]! - r) + Math.abs(d[i + 1]! - g) + Math.abs(d[i + 2]! - b) < 12) n++;
    return n;
  }, rgb);
  // 적을 내 앞 10m에 세워 둔다(remote = 봇이 스스로 움직이지 않는다)
  await page.evaluate(() => {
    const cs = window.__cs!;
    const foe = cs.bots().find((b) => b.team === 'them')!;
    foe.remote = true;
    for (const [p, z] of [[cs.player(), 15], [foe.p, 5]] as const) Object.assign(p, { x: 0, y: 0, z, vx: 0, vz: 0, invulnerable: 1e9 });
    cs.controls.yaw = 0;
  });
  await expect.poll(() => count([255, 59, 59])).toBeGreaterThan(50);
  await page.screenshot({ path: 'test-results/map-enemy-seen.png' });
  await page.evaluate(() => { window.__cs!.controls.yaw = Math.PI; });
  await expect.poll(() => count([255, 106, 90])).toBeGreaterThan(20);
  expect(await count([255, 59, 59])).toBe(0);
  await page.screenshot({ path: 'test-results/map-enemy-lost.png' });
});

test('데스매치: 죽어 있을 때도 무기 선택 버튼으로 고른 총을 들고 부활한다 (D2-13)', async ({ page }) => {
  await start(page, 'tdm', '1');
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    for (const b of m.bots) b.remote = true;
    Object.assign(window.__cs!.player(), { invulnerable: 0, health: 0, alive: false });
  });
  // 사망이 처리되면, 느린 헤드리스에서도 고를 시간이 있게 부활을 붙잡아 둔다
  await page.waitForFunction(() => {
    const m = window.__cs!.match()!;
    if (m.respawnLeft <= 0) return false;
    m.respawnLeft = 60;
    return true;
  });
  await page.locator('.weapon-menu-btn').tap();
  await expect(page.locator('.weapon-panel')).toBeVisible();
  // 종류별 세로 줄로 나뉜다
  await expect(page.locator('.weapon-col-head')).toHaveText(['권총', '기관단총', '산탄총', '소총', '저격총']);
  await expect(page.locator('.weapon-col[data-group="rifle"] .wc-name')).toHaveText(['랜서', '바이퍼']);
  await page.screenshot({ path: 'test-results/respawn-pick.png' });
  await page.locator('.weapon-panel [data-weapon="viper"]').tap();
  await expect(page.locator('.weapon-panel')).toBeHidden();
  expect(await page.evaluate(() => window.__cs!.player().alive)).toBe(false);
  await page.evaluate(() => {
    window.__cs!.match()!.respawnLeft = 0.1;
  });
  await expect.poll(() => page.evaluate(() => window.__cs!.player().alive), { timeout: 15_000 }).toBe(true);
  const l = await page.evaluate(() => window.__cs!.state().loadout);
  expect(l.current).toBe('primary');
  expect(l.primary?.id).toBe('viper');
});
