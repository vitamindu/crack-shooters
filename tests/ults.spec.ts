import { expect, test, type Page } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

type Agent = 'h' | 'gangdu' | 'lee' | 'pig' | 'woo' | 'museong';

/** 상대 하나를 앞에 세우고 나머지는 멀리 치운 데스매치. 궁극기는 다 찬 채로 시작 */
async function setup(page: Page, agent: Agent, ahead = 7): Promise<() => Promise<string[]>> {
  await page.goto('/');
  await enter(page);
  await play(page, 'tdm', { agent, difficulty: 'easy' });
  const place = () => page.evaluate((d) => {
    const cs = window.__cs!;
    const m = cs.match()!;
    m.opts.ai = false;
    m.wallet.ult = 100;
    m.player.invulnerable = 0;
    let first = true;
    for (const b of m.bots) {
      Object.assign(b.p, { invulnerable: 0, vx: 0, vz: 0 });
      if (b.team === 'them' && first) {
        first = false;
        const { x, y, z, yaw } = m.player;
        Object.assign(b.p, { x: x - Math.sin(yaw) * d, y, z: z - Math.cos(yaw) * d, yaw: yaw + Math.PI });
      } else if (b.team === 'them') Object.assign(b.p, { x: 17.8, y: 0, z: 13 });
      else Object.assign(b.p, { x: -18.5, y: 0, z: 13 });
    }
    cs.controls.setView(m.player.yaw, -0.06);
  }, ahead);
  await place();
  await page.waitForTimeout(400);
  await place();
  const names = () => page.evaluate(() => window.__cs!.gpu().names);
  const before = await names();
  return async () => (await names()).filter((n) => !before.includes(n));
}

async function tap(page: Page, cls: string): Promise<void> {
  const box = (await page.locator(cls).boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}
const ult = (page: Page) => tap(page, '.btn-ult');
const fire = (page: Page) => tap(page, '.btn-fire');
/** 짧은 화면 연출을 at(ms) 시점에 멈춰 세운다(느린 테스트 기기에서 지나가 버리지 않게) */
const hold = (page: Page, at: number) => page.evaluate((ms) => {
  for (const a of document.getAnimations()) {
    if (!(a.effect as KeyframeEffect).target?.classList.contains('ult-flash')) continue;
    a.pause();
    a.currentTime = ms;
  }
}, at);
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/ult-${name}.png` });

test('궁극기 버튼: %가 보이고, 덜 찼으면 이유를 알려 준다', async ({ page }) => {
  await setup(page, 'gangdu');
  const btn = page.locator('.btn-ult');
  await expect(btn).toHaveClass(/ready/);
  await expect(btn).toHaveAttribute('data-note', '100%');
  await page.evaluate(() => (window.__cs!.match()!.wallet.ult = 43.6));
  await expect(btn).toHaveAttribute('data-note', '43%');
  await expect(btn).not.toHaveClass(/ready/);
  await ult(page);
  await expect(page.locator('.ult-tip')).toContainText('43%');
  await shot(page, 'button');
});

test('AGENT H: 표식을 남기고, 죽으면 그 자리에서 되살아나며 킬 배너 없이 킬로그만 남는다', async ({ page }) => {
  const grown = await setup(page, 'h');
  await ult(page);
  await expect(page.locator('.ult-flash.ignite')).toBeVisible({ timeout: 3000 });
  await hold(page, 180);
  await shot(page, 'h-use');
  await expect(page.locator('.ult-bar.undying')).toBeVisible();
  await expect(page.locator('.undying-edge')).toBeVisible();
  const mark = await page.evaluate(() => ({ ...window.__cs!.player().undying! }));
  // 뒤로 물러나 표식을 본다
  await page.evaluate(() => {
    const p = window.__cs!.player();
    p.x += Math.sin(p.yaw) * 2.6;
    p.z += Math.cos(p.yaw) * 2.6;
    window.__cs!.controls.setView(p.yaw, -0.35);
  });
  await page.waitForTimeout(300);
  await shot(page, 'h-mark');
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    m.player.alive = false;
    m.player.health = 0;
    m.playerKilledBy = { by: m.bots.find((b) => b.team === 'them')!.id, weapon: 'longshot', head: true };
  });
  await expect(page.locator('.kf-item .kf-undying')).toBeVisible();
  await expect(page.locator('.ult-flash.life')).toBeVisible({ timeout: 3000 });
  await hold(page, 140);
  await shot(page, 'h-fall');
  await page.waitForTimeout(250);
  await shot(page, 'h-down');
  const p = await page.evaluate(() => ({ x: window.__cs!.player().x, z: window.__cs!.player().z, alive: window.__cs!.player().alive, them: window.__cs!.match()!.score.them }));
  expect(p.alive).toBe(true);
  expect(p.them).toBe(0);
  expect(Math.hypot(p.x - mark.x, p.z - mark.z)).toBeLessThan(0.3);
  await expect(page.locator('.ult-flash')).toBeHidden();
  await expect(page.locator('.undying-edge')).toBeHidden();

  // 상대 AGENT H가 되살아나는 모습
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const foe = m.bots.find((b) => b.team === 'them')!;
    foe.agent = 'h';
    foe.p.undying = { x: foe.p.x + 1.6, y: foe.p.y, z: foe.p.z, left: 10, armor: 0 };
  });
  await page.waitForTimeout(400);
  await shot(page, 'h-foe');
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const foe = m.bots.find((b) => b.team === 'them')!;
    foe.p.alive = false;
    foe.p.health = 0;
    foe.killedBy = { by: 0, weapon: 'viper', head: false };
  });
  await page.waitForTimeout(120);
  await shot(page, 'h-foe-fall');
  await page.waitForTimeout(300);
  await shot(page, 'h-foe-back');
  expect(await grown()).toEqual([]);
});

test('GANGDU: 칼바람을 톡 치면 하나, 꾹 누르면 남은 것 전부 나간다', async ({ page }) => {
  const grown = await setup(page, 'gangdu', 30);
  const btn = page.locator('.btn-ult');
  await ult(page);
  await expect(btn).toHaveAttribute('data-note', '5발');
  await page.waitForTimeout(700);
  await shot(page, 'gangdu-hold');
  // 대쉬: 왼손이 바람을 가른다
  await tap(page, '.btn-skill');
  await shot(page, 'gangdu-dash');
  await page.waitForTimeout(600);
  await fire(page);
  await expect(btn).toHaveAttribute('data-note', '4발');
  await shot(page, 'gangdu-throw');
  // 총으로 바꿨다가 버튼으로 다시 든다
  await tap(page, '.slot-secondary');
  await expect.poll(() => page.evaluate(() => window.__cs!.state().loadout.current)).toBe('secondary');
  await ult(page);
  await expect.poll(() => page.evaluate(() => window.__cs!.state().loadout.current)).toBe('ult');
  await page.waitForTimeout(600);
  const box = (await page.locator('.btn-fire').boundingBox())!;
  const at = { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, pointerId: 77, pointerType: 'touch', bubbles: true };
  await page.dispatchEvent('#input', 'pointerdown', at);
  await expect.poll(() => page.evaluate(() => window.__cs!.state().loadout.ult?.mag ?? 0)).toBe(0);
  await shot(page, 'gangdu-burst');
  await page.dispatchEvent('#input', 'pointerup', at);
  await expect.poll(() => page.evaluate(() => window.__cs!.state().loadout.ult)).toBeNull();
  expect(await grown()).toEqual([]);
});

test('LEE: 명품을 들고, 처치한 자리에 둔화 장판이 생긴다', async ({ page }) => {
  const grown = await setup(page, 'lee', 9);
  await ult(page);
  await expect(page.locator('.btn-ult')).toHaveAttribute('data-note', '5발');
  await page.waitForTimeout(900);
  await shot(page, 'lee-gun');
  // 궁극기 버튼은 조준 버튼 바로 위
  const at = async (c: string) => (await page.locator(c).boundingBox())!;
  const [u, sc] = [await at('.btn-ult'), await at('.btn-scope')];
  expect(u.y + u.height).toBeLessThan(sc.y + 4);
  expect(Math.abs(u.x - sc.x)).toBeLessThan(12);
  // 줌: 팔각 조리개와 금색 눈금, 남은 총알 수만큼 마름모
  const lens = page.locator('.scope-overlay[data-reticle="opus"]');
  await tap(page, '.btn-scope');
  await expect(lens).toBeVisible();
  await expect(lens.locator('.os-pip')).toHaveCount(5);
  await page.waitForTimeout(500);
  await shot(page, 'lee-zoom');
  await tap(page, '.btn-scope');
  await expect(lens).toHaveAttribute('data-level', '2');
  await page.waitForTimeout(500);
  await shot(page, 'lee-zoom2');
  await fire(page);
  await expect(lens).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.fields.length)).toBe(1);
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__cs!.emit({ type: 'hit', targetId: 1, zone: 'body', damage: 150, killed: true, point: [0, -9, 0], source: 'opus' } as never));
  await expect(page.locator('.kill-banner[data-skin="opus"]')).toBeVisible();
  await shot(page, 'lee-field');
  expect(await grown()).toEqual([]);
});

test('MR. PIG: 파동에 맞은 상대와 결투장으로 가고, 이기면 원래 자리로 돌아온다', async ({ page }) => {
  const grown = await setup(page, 'pig', 11);
  await ult(page);
  await expect(page.locator('.ult-tip')).toContainText('파동');
  await page.waitForTimeout(350);
  await shot(page, 'pig-aim');
  const home = await page.evaluate(() => ({ x: window.__cs!.player().x, z: window.__cs!.player().z }));
  await fire(page);
  await expect.poll(() => page.evaluate(() => window.__cs!.player().duel !== null)).toBe(true);
  await expect(page.locator('.ult-flash.rift')).toBeVisible({ timeout: 3000 });
  await expect(page.locator('.ult-bar.duel')).toBeVisible();
  await expect(page.locator('.ult-flash')).toBeHidden();
  await shot(page, 'pig-duel');
  await page.waitForTimeout(1500);
  await shot(page, 'pig-duel-open');
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const foe = m.bots.find((b) => b.p.duel)!;
    foe.p.alive = false;
    foe.p.health = 0;
    foe.killedBy = { by: 0, weapon: 'viper', head: false };
  });
  await expect.poll(() => page.evaluate(() => window.__cs!.player().duel)).toBeNull();
  const back = await page.evaluate(() => ({ x: window.__cs!.player().x, z: window.__cs!.player().z }));
  expect(Math.hypot(back.x - home.x, back.z - home.z)).toBeLessThan(0.5);
  // 빗나간 파동도 전 구간에 한꺼번에 보인다(찍는 동안 안 사라지게 오래 둔다)
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const { x, y, z, yaw } = m.player;
    m.waves.push({ id: 989, owner: 0, pos: [x, y, z], yaw, left: 0.45 });
    m.waves[0]!.left = 0.45;
    const w = m.waves[0]!;
    Object.defineProperty(w, 'left', { get: () => 0.45, set: () => undefined, configurable: true });
    window.__cs!.controls.setView(yaw, -0.1);
  });
  await page.waitForTimeout(150);
  await shot(page, 'pig-wave');
  await page.evaluate(() => { window.__cs!.match()!.waves.length = 0; });
  // 남의 결투: 원래 자리에 표식만 남는다
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const { x, y, z, yaw } = m.player;
    const at = (d: number, s: number): [number, number, number] => [x - Math.sin(yaw) * d + Math.cos(yaw) * s, y, z - Math.cos(yaw) * d - Math.sin(yaw) * s];
    const [us, them] = [m.bots.find((b) => b.team === 'us')!, m.bots.filter((b) => b.team === 'them')[1]!];
    m.duels.push({ id: 990, slot: 0, a: us.id, b: them.id, posA: at(5, -1.5), posB: at(6, 1.5), left: 12, over: null });
    for (const f of [us, them]) f.p.duel = { slot: 0, host: f === us, foe: 0, x, y, z, yaw, health: 100, armor: 0, barrier: 0 };
    window.__cs!.controls.setView(yaw, -0.2);
  });
  await page.waitForTimeout(400);
  await shot(page, 'pig-posts');
  expect(await grown()).toEqual([]);
});

test('DR. WOO: 물감포 한 방에 쓰러지고 물감 자국이 남는다', async ({ page }) => {
  const grown = await setup(page, 'woo', 10);
  await ult(page);
  await expect(page.locator('.ult-bar.rocket')).toBeVisible();
  await page.waitForTimeout(900);
  await shot(page, 'woo-hold');
  await page.evaluate(() => window.__cs!.controls.setView(window.__cs!.controls.yaw, -0.12));
  await fire(page);
  await expect.poll(() => page.evaluate(() => window.__cs!.match()!.score.us), { intervals: [30] }).toBe(1);
  await shot(page, 'woo-blast');
  await page.waitForTimeout(1300);
  await shot(page, 'woo-paint');
  await expect.poll(() => page.evaluate(() => window.__cs!.state().loadout.ult)).toBeNull();
  // 물감 자국은 7.5초 뒤 사라진다
  await page.waitForTimeout(7500);
  await shot(page, 'woo-dry');
  expect(await grown()).toEqual([]);
});

test('MUSEONG: 쓰러진 자리를 조준해 업로드하면 적 위치가 벽 너머로 보인다. 상대가 쓰면 경고가 뜬다', async ({ page }) => {
  const grown = await setup(page, 'museong', 16);
  // 조준하지 않으면 이유만 알려 준다
  await ult(page);
  await expect(page.locator('.ult-tip')).toContainText('조준');
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const { x, y, z, yaw } = m.player;
    m.corpses.push({ id: 900, victim: 1, team: 'them', pos: [x - Math.sin(yaw) * 5, y, z - Math.cos(yaw) * 5], left: 10 });
    window.__cs!.controls.setView(yaw, -0.24);
  });
  await expect(page.locator('.ult-tip')).toContainText('업로드', { timeout: 5000 });
  await shot(page, 'museong-aim');
  await ult(page);
  await expect(page.locator('.ult-upload')).toBeVisible();
  await page.waitForTimeout(900);
  await shot(page, 'museong-scan');
  await expect(page.locator('.uu-label')).toContainText('2/2', { timeout: 10_000 });
  // 드러난 순간의 자세 그대로 찍힌다: 한 명은 앉고 한 명은 옆을 본다. 그 뒤에 움직여도 실루엣은 그 자리다
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    const { x, y, z, yaw } = m.player;
    m.bots.filter((b) => b.team === 'them').forEach((b, i) => {
      const [d, s] = [7 + i * 1.5, -2.4 + i * 1.7];
      Object.assign(b.p, { x: x - Math.sin(yaw) * d + Math.cos(yaw) * s, y, z: z - Math.cos(yaw) * d - Math.sin(yaw) * s, yaw: yaw + 1.2 * i, crouched: i % 2 === 0, invulnerable: 99 });
    });
  });
  await expect(page.locator('.ult-upload')).toBeHidden({ timeout: 15_000 });
  await page.evaluate(() => {
    for (const b of window.__cs!.match()!.bots) if (b.team === 'them') b.p.x += 1.1;
  });
  await page.waitForTimeout(250);
  await shot(page, 'museong-reveal');
  await page.evaluate(() => {
    const m = window.__cs!.match()!;
    m.scans.push({ id: 901, owner: m.bots.find((b) => b.team === 'them')!.id, team: 'them', t: 0, pos: [0, 0, 0] });
  });
  await expect(page.locator('.ult-warn')).toHaveText('무성 업로드 중...');
  await shot(page, 'museong-warn');
  expect(await grown()).toEqual([]);
});
