import { expect, test } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

test('GANGDU: 대쉬 버튼으로 미끄러지고, 킬로그·점수판에 요원 초상화가 나온다 (§P P-6·P-7)', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await play(page, 'tdm', { agent: 'gangdu', difficulty: 'easy' });
  const btn = page.locator('.btn-skill');
  await expect(btn).toBeVisible();
  await expect(btn).not.toHaveClass(/spent/);
  const at = () => page.evaluate(() => ({ x: window.__cs!.player().x, z: window.__cs!.player().z }));
  const a = await at();
  const box = (await btn.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(btn).toHaveClass(/spent/);
  await expect(btn).toHaveAttribute('data-note', '0/2킬');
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

test('LEE: 앵커를 설치하고 멀어졌다가 버튼으로 돌아온다. 회수 버튼은 앵커가 있을 때만 (§P P-8)', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await play(page, 'tdm', { agent: 'lee', difficulty: 'easy' });
  const btn = page.locator('.btn-skill');
  const recall = page.locator('.btn-recall');
  await expect(btn).toBeVisible();
  await expect(recall).toBeHidden();
  const press = async (b: typeof btn) => {
    const box = (await b.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  const me = () => page.evaluate(() => {
    const p = window.__cs!.match()!.player;
    return { x: p.x, z: p.z, anchor: p.anchor?.pos ?? null, cool: p.anchorCool, alive: p.alive };
  });
  // 한 번: 손에 들고 놓일 자리를 본다
  await page.evaluate(() => {
    window.__cs!.match()!.player.invulnerable = 999;
    window.__cs!.controls.setView(window.__cs!.controls.yaw, -0.45);
  });
  const programs = () => page.evaluate(() => window.__cs!.gpu().programs);
  const before = await programs();
  await press(btn);
  await expect(btn).toHaveClass(/armed/);
  await expect(recall).toBeVisible();
  expect((await me()).anchor).toBeNull();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/anchor-hold.png' });
  // 두 번: 설치
  await press(btn);
  await expect.poll(async () => (await me()).anchor).not.toBeNull();
  await expect(btn).not.toHaveClass(/armed/);
  await expect.poll(async () => (await me()).cool).toBe(0);
  // 앞으로 6m 옮겨 놓고 앵커 쪽을 돌아본다(걸어가는 대신)
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const p = m.player;
    p.invulnerable = 999;
    p.x -= Math.sin(p.yaw) * 6;
    p.z -= Math.cos(p.yaw) * 6;
    window.__cs!.controls.setView(p.yaw + Math.PI, -0.12);
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/anchor.png' });
  await page.locator('.minimap').screenshot({ path: 'test-results/anchor-map.png' });
  await press(btn);
  await expect(page.locator('.warp-fx')).toBeVisible();
  await page.screenshot({ path: 'test-results/anchor-warp.png' });
  await expect.poll(async () => {
    const p = await me();
    return Math.hypot(p.x - p.anchor![0], p.z - p.anchor![2]);
  }).toBeLessThan(0.5);
  await expect(btn).toHaveAttribute('data-note', /초$/);
  // 경기 중에 셰이더를 새로 만들지 않는다(멈칫하지 않게)
  expect(await programs()).toBe(before);
  await press(recall);
  await expect(recall).toBeHidden();
});

for (const agent of ['pig', 'woo'] as const) {
  test(agent === 'pig' ? 'MR. PIG: 보호막을 두르고, 막으면 깨진다 (§P P-9)' : 'DR. WOO: 화염병을 들고 던지면 불이 붙는다 (§P P-10)', async ({ page }) => {
    await page.goto('/');
    await enter(page);
    await play(page, 'tdm', { agent, difficulty: 'easy' });
    const btn = page.locator('.btn-skill');
    const press = async () => {
      const box = (await btn.boundingBox())!;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    };
    await page.evaluate(() => {
      const m = window.__cs!.match()!;
      m.player.invulnerable = 999;
      window.__cs!.controls.setView(window.__cs!.controls.yaw, -0.2);
    });
    const programs = () => page.evaluate(() => window.__cs!.gpu().programs);
    const before = await programs();
    await press();
    if (agent === 'pig') {
      await expect(page.locator('.shield-fx')).toBeVisible();
      await expect(btn).toHaveAttribute('data-note', /초$/);
      // 봇 둘도 두른 모습
      await page.evaluate(() => {
        const m = window.__cs!.match()!;
        for (const team of ['us', 'them'] as const) m.bots.find((b) => b.team === team)!.p.shieldLeft = 20;
        const p = m.player;
        m.bots.slice(0, 2).forEach((b, i) => Object.assign(b.p, { x: p.x - Math.sin(p.yaw) * 4 + (i ? 1 : -1), z: p.z - Math.cos(p.yaw) * 4 }));
        p.invulnerable = 0;
      });
      await page.waitForTimeout(400);
      await page.screenshot({ path: 'test-results/shield.png' });
      await page.evaluate(() => (window.__cs!.match()!.player.shieldLeft = 0));
      await expect(btn).toHaveAttribute('data-note', '0/2킬');
      await expect(page.locator('.shield-fx')).toBeHidden();
    } else {
      await expect(btn).toHaveClass(/armed/);
      await expect(page.locator('.btn-recall')).toBeVisible();
      await page.waitForTimeout(500);
      await page.screenshot({ path: 'test-results/molotov-hold.png' });
      await press();
      await expect(btn).toHaveAttribute('data-note', '0/2킬');
      await expect.poll(() => page.evaluate(() => window.__cs!.match()!.fires.length)).toBe(1);
      await page.waitForTimeout(700);
      await page.screenshot({ path: 'test-results/molotov-fire.png' });
    }
    // 경기 중에 셰이더를 새로 만들지 않는다(멈칫하지 않게)
    expect(await programs()).toBe(before);
  });
}

test('MUSEONG: 벽 사이에 트랩을 치고, 걸린 상대가 보이며, 내가 걸리면 묶이고 뇌진탕에 걸린다 (§P P-11)', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await play(page, 'tdm', { agent: 'museong', difficulty: 'easy' });
  const btn = page.locator('.btn-skill');
  const press = async () => {
    const box = (await btn.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  // 양옆이 벽인 길에 선다. 상대 봇은 다가와 쏘지 않게 멀리 둔다
  const away = () => page.evaluate(() => {
    const m = window.__cs!.match()!;
    m.opts.ai = false;
    for (const b of m.bots) Object.assign(b.p, { x: b.team === 'us' ? -18.5 : 17.8, z: 13, y: 0 });
  });
  await away();
  await page.evaluate(() => {
    const p = window.__cs!.match()!.player;
    Object.assign(p, { x: 14.5, y: 0, z: -4.75, invulnerable: 999 });
    window.__cs!.controls.setView((7 * Math.PI) / 12, -0.35);
  });
  const programs = () => page.evaluate(() => window.__cs!.gpu().programs);
  const before = await programs();
  await expect(btn).toHaveAttribute('data-count', '2');
  await press();
  await expect(btn).toHaveClass(/armed/);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/trap-hold.png' });
  await press();
  await expect(btn).toHaveAttribute('data-count', '1');
  expect(await page.evaluate(() => window.__cs!.match()!.player.traps.length)).toBe(1);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/trap-set.png' });

  // 상대가 걸린다
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const w = m.player.traps[0]!;
    const foe = m.bots.find((b) => b.team === 'them')!;
    Object.assign(foe.p, { x: (w.a[0] + w.b[0]) / 2, y: 0, z: (w.a[2] + w.b[2]) / 2, invulnerable: 0 });
  });
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.bots.some((b) => b.p.snare !== null))).toBe(true);
  // 보이는 모습을 찍을 동안 풀리지 않게
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    for (const b of m.bots) if (b.p.snare) b.p.snare.left = 60;
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/trap-catch.png' });
  // 벽 너머에서도 보인다
  await page.evaluate(() => {
    Object.assign(window.__cs!.match()!.player, { x: 17.8, y: 0, z: 4 });
    window.__cs!.controls.setView(0.55, 0);
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/trap-wall.png' });

  // 상대의 트랩: 가까이에서만 흐리게 보이고, 닿으면 묶인다
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    m.player.traps = [];
    for (const b of m.bots) b.p.snare = null;
  });
  await away();
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const p = m.player;
    m.bots.find((b) => b.team === 'them')!.p.traps = [{ id: 0, a: [11.7, 0.5, -4.04], b: [11.7, 0.5, -7.96], cool: 0 }];
    Object.assign(p, { x: 13.8, y: 0, z: -6 });
    window.__cs!.controls.setView(Math.PI / 2, -0.35);
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/trap-foe.png' });
  await page.evaluate(() => Object.assign(window.__cs!.match()!.player, { x: 11.8, invulnerable: 0 }));
  await expect(page.locator('.snare-fx')).toBeVisible();
  await page.screenshot({ path: 'test-results/trap-caught.png' });
  await expect(page.locator('#game')).toHaveClass(/concussed/, { timeout: 10_000 });
  await expect(page.locator('.snare-fx')).toBeHidden();
  await page.screenshot({ path: 'test-results/trap-concuss.png' });
  await expect(page.locator('#game')).not.toHaveClass(/concussed/, { timeout: 15_000 });
  // 경기 중에 셰이더를 새로 만들지 않는다(멈칫하지 않게)
  expect(await programs()).toBe(before);
});
