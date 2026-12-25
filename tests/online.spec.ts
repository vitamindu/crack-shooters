import { lockAgent } from './helpers/menu';
import { expect, test, type Browser, type Page } from '@playwright/test';

/** 새 기기 하나: 접속해서 가입까지 */
async function join(browser: Browser, username: string, nickname: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${nickname}] pageerror`, e.message));
  await page.goto('/');
  await page.locator('#boot').tap();
  // 게임을 시작하기 전에 가입·로그인한다
  await expect(page.locator('#online .on-status')).toHaveText('연결됨', { timeout: 15_000 });
  await page.locator('#online .on-tab', { hasText: '가입' }).tap();
  await page.locator('#online input[name="username"]').fill(username);
  await page.locator('#online input[name="password"]').fill('secret1');
  await page.locator('#online input[name="nickname"]').fill(nickname);
  await page.locator('#online .on-login .on-primary').tap();
  await expect(page.locator('#menu .lobby-account-name')).toHaveText(nickname);
  // 온라인을 누르면 저장된 로그인으로 바로 들어간다
  await page.locator('.menu-item[data-choice="online"]').tap();
  await expect(page.locator('#online .on-me')).toHaveText(`나: ${nickname}`, { timeout: 15_000 });
  return page;
}

test('온라인: 가입 → 친구 추가 → 로비 초대·수락 → 1대1 팀 데스매치 → 나가면 상대 승리', async ({ browser }) => {
  test.setTimeout(240_000);
  const tag = String(Date.now() % 100000);
  const a = await join(browser, `ea${tag}`, `에이${tag.slice(-4)}`);
  const nickB = `비이${tag.slice(-4)}`;
  const b = await join(browser, `eb${tag}`, nickB);

  await a.locator('#online .on-add input').fill(nickB);
  await a.locator('#online .on-add .on-btn').tap();
  const friend = a.locator(`#online .on-friend[data-nick="${nickB}"]`);
  await expect(friend.locator('.on-fstatus')).toHaveText('온라인');

  // 프로필 사진(§J-7): a가 내 사진 칸을 눌러 그림을 고르면, b의 친구 줄에도 사진이 뜬다
  const pngB64 = await a.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 200;
    const g = c.getContext('2d')!;
    g.fillStyle = '#e8553f';
    g.fillRect(0, 0, 320, 200);
    g.fillStyle = '#ffd36a';
    g.beginPath();
    g.arc(160, 100, 70, 0, Math.PI * 2);
    g.fill();
    return c.toDataURL('image/png').split(',')[1]!;
  });
  const chooser = a.waitForEvent('filechooser');
  await a.locator('#online .on-me-av').tap();
  await (await chooser).setFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(pngB64, 'base64') });
  await expect(a.locator('#online .on-me-av')).toHaveClass(/has-img/);

  // 친구 개인 채팅(§J-6): a가 보내면 b의 친구 줄에 안 읽은 수가 뜨고, 열면 읽힌다
  const nickA = await a.evaluate(() => document.querySelector('#online .on-me')!.textContent!.slice(3));
  await friend.locator('.on-chat-btn').tap();
  await expect(a.locator('#online .on-dm')).toBeVisible();
  await a.locator('#online .on-dm .chat-input').fill('안녕! 한 판 할래?');
  await a.locator('#online .on-dm .chat-send').tap();
  await expect(a.locator('#online .on-dm .chat-line.me')).toContainText('안녕! 한 판 할래?');
  const fromA = b.locator(`#online .on-friend[data-nick="${nickA}"]`);
  await expect(fromA.locator('.on-friend-av')).toHaveClass(/has-img/);
  await expect(fromA.locator('.on-unread')).toHaveText('1');
  await fromA.locator('.on-chat-btn').tap();
  await expect(b.locator('#online .on-dm .chat-line')).toContainText('안녕! 한 판 할래?');
  await expect(fromA.locator('.on-unread')).toHaveCount(0);
  await b.locator('#online .on-dm .chat-input').fill('좋아');
  await b.locator('#online .on-dm .chat-input').press('Enter');
  await expect(a.locator('#online .on-dm .chat-line').last()).toContainText('좋아');
  await a.screenshot({ path: 'test-results/online-dm.png' });
  await a.locator('#online .on-dm-back').tap();
  await b.locator('#online .on-dm-back').tap();
  await expect(a.locator('#online .on-dm')).toBeHidden();

  await friend.locator('.on-invite-btn').tap();
  await expect(b.locator('#online .on-invite')).toBeVisible();
  await b.locator('#online .on-invite .on-primary').tap();

  await expect(a.locator('#online .on-team-list .on-member')).toHaveCount(2);
  await expect(b.locator(`#online .on-member[data-nick="${nickA}"] .on-avatar`)).toHaveClass(/has-img/);
  await expect(b.locator('#online .on-start')).toHaveClass(/off/);
  await a.locator('#online .on-mode[data-mode="tdm"]').tap();
  await expect(a.locator('#online .on-mode[data-mode="tdm"]')).toHaveClass(/on/);
  // 로비 채팅(양 팀 공통)
  await b.locator('#online .on-lobby-chat .chat-input').fill('B팀 준비 완료');
  await b.locator('#online .on-lobby-chat .chat-send').tap();
  await expect(a.locator('#online .on-lobby-chat .chat-line')).toContainText('B팀 준비 완료');
  await a.screenshot({ path: 'test-results/online-lobby.png' });
  await a.locator('#online .on-start').tap();

  // 요원 선택(§P P-4): 둘 다 확정하면 남은 시간과 상관없이 시작한다
  await expect(a.locator('#agents')).toBeVisible({ timeout: 20_000 });
  await expect(a.locator('.ag-mate')).toHaveCount(1);
  await expect(a.locator('.ag-clock')).toHaveText(/^\d+$/);
  await lockAgent(a, 'h');
  await expect(a.locator('.ag-lock')).toHaveText('확정됨');
  await a.screenshot({ path: 'test-results/online-agents.png' });
  await expect(a.locator('#loading')).toBeHidden();
  await lockAgent(b, 'gangdu');

  for (const p of [a, b]) {
    await expect(p.locator('#agents')).toBeHidden();
    await expect(p.locator('#online')).toBeHidden();
    await expect.poll(() => p.evaluate(() => window.__cs!.match()?.phase)).toBe('live');
    await expect.poll(() => p.evaluate(() => window.__cs!.match()?.player.alive)).toBe(true);
  }
  // 서로 고른 요원으로 보인다
  expect(await b.evaluate(() => window.__cs!.match()!.bots.map((x) => x.agent))).toEqual(['h']);
  expect(await a.evaluate(() => window.__cs!.match()!.bots.map((x) => x.agent))).toEqual(['gangdu']);
  // 상대는 1명(우리 팀 0명), 점수판 인원 표시
  expect(await a.evaluate(() => window.__cs!.match()!.bots.map((x) => x.team))).toEqual(['them']);
  await a.waitForTimeout(800);
  await a.screenshot({ path: 'test-results/online-match.png' });

  // 핑 표시(F2-9, v0.10.6): 온라인 경기 중 FPS 아래에 ms
  await expect(a.locator('#hud-ping')).toBeVisible();
  await expect(a.locator('#hud-ping')).toHaveText(/^\d+ ms$/, { timeout: 10_000 });
  await expect(a.locator('#hud-version')).toBeHidden();

  // 경기 채팅(§J-6): 팀 채팅은 상대에게 가지 않고, 전체 채팅은 간다
  await a.locator('.game-chat-btn').tap();
  await expect(a.locator('.game-chat-panel')).toBeVisible();
  await a.locator('.game-chat-panel .chat-input').fill('우리 팀만');
  await a.locator('.game-chat-panel .chat-send').tap();
  await expect(a.locator('.game-chat-panel .chat-line')).toContainText('[팀]');
  await a.locator('.gc-tab[data-ch="all"]').tap();
  await a.locator('.game-chat-panel .chat-input').fill('잘 부탁해');
  await a.locator('.game-chat-panel .chat-send').tap();
  await expect(b.locator('.game-chat-feed .chat-line')).toHaveCount(1);
  await expect(b.locator('.game-chat-feed .chat-line')).toContainText('[전체]');
  await expect(b.locator('.game-chat-feed .chat-line.enemy')).toContainText('잘 부탁해');
  await a.screenshot({ path: 'test-results/online-chat-panel.png' });
  await b.screenshot({ path: 'test-results/online-chat-feed.png' });
  await a.locator('.gc-close').tap();
  await expect(a.locator('.game-chat-panel')).toBeHidden();

  // a가 나가면(두 번 눌러 탈주) b가 이긴다
  // 3초 안에 두 번 눌러야 하는데 화면 두 개를 그리는 느린 환경에서는 locator.tap()이 안정될 때까지
  // 기다리다 3초를 넘긴다. 자리를 먼저 재고 바로 두 번 누른다(그래도 늦으면 다시)
  const exit = (await a.locator('.exit-btn').boundingBox())!;
  await expect(async () => {
    if (!(await a.locator('#online').isVisible())) {
      await a.touchscreen.tap(exit.x + exit.width / 2, exit.y + exit.height / 2);
      await a.touchscreen.tap(exit.x + exit.width / 2, exit.y + exit.height / 2);
    }
    await expect(a.locator('#online')).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 25_000 });
  await expect(b.locator('.match-result')).toBeVisible({ timeout: 10_000 });
  await expect(b.locator('.match-result')).toContainText('승리');
  await b.screenshot({ path: 'test-results/online-win.png' });
  // 결과 화면에 점수판, 나간 사람은 (나감)
  await expect(b.locator('.match-result .st-team')).toHaveCount(2);
  await expect(b.locator('.match-result .st-row.left')).toContainText('(나감)');
  // 8초 뒤 로비로 돌아온다
  await expect(b.locator('#online')).toBeVisible({ timeout: 15_000 });
  // 전적(§J-5): 이긴 b는 승리 1, 친구 a의 전적은 패배 1
  await b.locator('#online .on-record-btn').tap();
  await expect(b.locator('#online .pf-row')).toHaveCount(1);
  await expect(b.locator('#online .pf-row .pf-res')).toHaveText('승리');
  await b.screenshot({ path: 'test-results/online-record.png' });
  // 상세(O-10): 줄을 누르면 양 팀 점수판, '‹ 전적'으로 돌아온다
  await b.locator('#online .pf-row').tap();
  await expect(b.locator('#online .md-card .st-team')).toHaveCount(2);
  await expect(b.locator('#online .md-res')).toHaveText('승리');
  await expect(b.locator('#online .md-card .st-row.left')).toContainText('(나감)');
  await b.screenshot({ path: 'test-results/online-detail.png' });
  await b.locator('#online .md-back').tap();
  await b.locator('#online .on-profile').tap({ position: { x: 20, y: 400 } });
  await expect(b.locator('#online .on-profile')).toBeHidden();
  await b.locator(`#online .on-friend .on-fname`).first().tap();
  await expect(b.locator('#online .pf-row .pf-res')).toHaveText('패배');
  // 다음 테스트가 느려지지 않게 두 기기를 닫는다
  await a.context().close();
  await b.context().close();
});

/** 테스트에서 연결을 끊고 막을 수 있게 WebSocket을 감싼다 */
async function cuttable(page: Page): Promise<{ cut(): Promise<void>; restore(): Promise<void> }> {
  await page.evaluate(() => {
    const w = window as unknown as { __cut: boolean; WebSocket: typeof WebSocket };
    const Real = w.WebSocket;
    w.__cut = false;
    w.WebSocket = class extends Real {
      constructor(url: string | URL) {
        // 막힌 동안은 아무도 받지 않는 포트로 잇는다
        super(w.__cut ? 'ws://127.0.0.1:9' : url);
      }
    } as typeof WebSocket;
  });
  return {
    cut: () => page.evaluate(() => { (window as unknown as { __cut: boolean }).__cut = true; window.__cs!.dropNet(); }),
    restore: () => page.evaluate(() => { (window as unknown as { __cut: boolean }).__cut = false; }),
  };
}

test('재접속(§J-1): 끊겨도 자리가 남고 저절로 돌아온다. 앱을 새로 켜도 하던 경기로 들어간다', async ({ browser }) => {
  test.setTimeout(180_000);
  const tag = String(Date.now() % 100000);
  const [nickA, nickB] = [`시이${tag.slice(-4)}`, `디이${tag.slice(-4)}`];
  const [a, b] = await Promise.all([join(browser, `ec${tag}`, nickA), join(browser, `ed${tag}`, nickB)]);
  await a.locator('#online .on-add input').fill(nickB);
  await a.locator('#online .on-add .on-btn').tap();
  await a.locator(`#online .on-friend[data-nick="${nickB}"] .on-invite-btn`).tap();
  await b.locator('#online .on-invite .on-primary').tap();
  await expect(a.locator('#online .on-team-list .on-member')).toHaveCount(2);
  await a.locator('#online .on-mode[data-mode="tdm"]').tap();
  await a.locator('#online .on-start').tap();
  await lockAgent(a, 'h');
  await lockAgent(b, 'lee');
  const alive = (p: Page) => expect.poll(() => p.evaluate(() => window.__cs!.match()?.player.alive), { timeout: 30_000 }).toBe(true);
  await alive(a);
  await alive(b);
  await expect(b.locator('#loading')).toBeHidden({ timeout: 30_000 });

  // 끊김: 안내가 뜨고 화면은 경기에 남는다. 상대에게는 기다리는 중으로 보인다
  const net = await cuttable(b);
  await net.cut();
  await expect(b.locator('.net-lost')).toBeVisible();
  await expect(a.locator('.net-away')).toContainText(`${nickB} 재접속 기다리는 중`);
  await b.waitForTimeout(1500);
  await b.screenshot({ path: 'test-results/rejoin-lost.png' });
  await a.screenshot({ path: 'test-results/rejoin-away.png' });
  await expect(b.locator('#online')).toBeHidden();
  await net.restore();
  await expect(b.locator('.net-lost')).toBeHidden({ timeout: 15_000 });
  await expect(a.locator('.net-away')).toBeHidden();
  await alive(b);
  // 다시 움직일 수 있다: 서버가 처리한 자리가 상대 화면에도 온다
  const seen = () => a.evaluate(() => { const p = window.__cs!.match()!.bots[0]!.p; return [p.x, p.z] as const; });
  const from = await seen();
  await b.evaluate(() => { window.__cs!.controls.moveY = 1; });
  await expect.poll(async () => { const [x, z] = await seen(); return Math.hypot(x - from[0], z - from[1]); }, { timeout: 10_000 }).toBeGreaterThan(0.5);

  // 앱을 껐다 켰다: 로그인 화면 대신 하던 경기로 바로 들어간다
  await b.reload();
  await expect(a.locator('.net-away')).toBeVisible({ timeout: 15_000 });
  await b.locator('#boot').tap();
  await alive(b);
  await expect(b.locator('#loading')).toBeHidden({ timeout: 30_000 });
  await expect(b.locator('#menu')).toBeHidden();
  await expect(b.locator('#online')).toBeHidden();
  await expect(a.locator('.net-away')).toBeHidden();
  expect(await b.evaluate(() => window.__cs!.match()!.bots.map((x) => x.agent))).toEqual(['h']);
  await b.screenshot({ path: 'test-results/rejoin-back.png' });

  // 끊긴 채로 나가면, 다시 이어졌을 때 탈주로 처리된다(경기로 끌려 들어가지 않는다)
  const again = await cuttable(b);
  await again.cut();
  await expect(b.locator('.net-lost')).toBeVisible();
  const exit = (await b.locator('.exit-btn').boundingBox())!;
  await expect(async () => {
    if (!(await b.locator('#online').isVisible())) {
      await b.touchscreen.tap(exit.x + exit.width / 2, exit.y + exit.height / 2);
      await b.touchscreen.tap(exit.x + exit.width / 2, exit.y + exit.height / 2);
    }
    await expect(b.locator('#online')).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 25_000 });
  await again.restore();
  await expect(a.locator('.match-result')).toContainText('승리', { timeout: 20_000 });
  await expect(b.locator('#online')).toBeVisible();
  await a.context().close();
  await b.context().close();
});
