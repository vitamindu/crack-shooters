import { expect, test } from '@playwright/test';
import { enter } from './helpers/login';
import { play } from './helpers/menu';

/**
 * 캐릭터가 많아도 끊기지 않게(사용자 보고: 화면에 많이 나오면 끊김).
 * 5대5에서 봇 9명을 한 화면에 세우고, 월드 한 번 그리기의 그리기 호출·삼각형이 상한 안인지 본다.
 * 캐릭터 하나 = 관절 7개(재질 하나), 적은 테두리 껍데기 2겹이 더해진다.
 */
test('캐릭터 9명이 한 화면에 있어도 그리기 호출·삼각형이 상한 안이다', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await play(page, 'tdm', { size: 5 });
  await page.waitForTimeout(1500);
  const line = () => page.evaluate(() => {
    const cs = window.__cs!;
    Object.assign(cs.player(), { x: 0, y: 0, z: 21, yaw: 0, pitch: 0, invulnerable: 99 });
    cs.match()!.bots.forEach((b, i) => {
      Object.assign(b.p, { x: -6 + (i % 5) * 3, y: 0, z: 12 - Math.floor(i / 5) * 6, vx: 0, vz: 0, invulnerable: 99, alive: true, health: 100 });
    });
  });
  await line();
  await page.waitForTimeout(300);
  await line();
  await page.waitForTimeout(100);
  const g = await page.evaluate(() => window.__cs!.gpu());
  await page.screenshot({ path: 'test-results/perf-9-characters.png' });
  // 바꾸기 전(조각 28개·테두리 56개): 호출 약 560, 삼각형 약 25만
  expect(g.calls).toBeLessThan(220);
  expect(g.triangles).toBeLessThan(200_000);
});

test('폭탄이 설치돼도, 처음 킬이 나도 경기 중에 새로 준비하는 것이 없다(순간 멈춤 방지)', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await play(page, 'bomb-attack', { size: 1 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const cs = window.__cs!;
    const raf = () => new Promise((res) => requestAnimationFrame(res));
    const before = cs.gpu().programs;
    const m = cs.match()!;
    const p = cs.player();
    p.invulnerable = 999;
    cs.controls.setView(0, -0.5);
    m.phase = 'planted';
    m.phaseLeft = 39;
    Object.assign(m.bomb, { status: 'planted', carrier: null, pos: [p.x, p.y, p.z - 2.5], timer: 39 });
    for (let i = 0; i < 8; i++) await raf();
    // 킬로그 총 사진은 미리 찍혀 있어서 이 자리에서 새로 그리지 않는다
    const orig = HTMLCanvasElement.prototype.toDataURL;
    let photos = 0;
    HTMLCanvasElement.prototype.toDataURL = function (...a) { photos++; return orig.apply(this, a); };
    for (const weapon of ['viper', 'longshot', 'hornet'] as const) {
      cs.pushKillFeed({ killer: 'a', killerTeam: 'us', victim: 'b', victimTeam: 'them', weapon, head: false });
    }
    HTMLCanvasElement.prototype.toDataURL = orig;
    return { before, after: cs.gpu().programs, photos };
  });
  await page.screenshot({ path: 'test-results/bomb-planted.png' });
  expect(r.after).toBe(r.before);
  expect(r.photos).toBe(0);
});

test('교전이 벌어져도 그리기 호출이 거의 늘지 않는다(탄흔·예광·피를 한 번에 그린다)', async ({ page }) => {
  await page.goto('/');
  await enter(page);
  await play(page, 'practice');
  await page.waitForTimeout(1000);
  const r = await page.evaluate(async () => {
    const cs = window.__cs!;
    const raf = () => new Promise((res) => requestAnimationFrame(res));
    const before = cs.gpu();
    const p = cs.player();
    for (let i = 0; i < 20; i++) {
      const at: [number, number, number] = [p.x + (i % 5) * 0.4, p.y + 1 + i * 0.03, p.z - 5];
      cs.emit({ type: 'botShot', id: 99, weapon: 'lancer', origin: [p.x + 3, p.y + 1.4, p.z - 6], tracer: true, pellets: [{ end: at, normal: [0, 0, 1], holes: [] }] } as never);
      cs.emit({ type: 'hit', targetId: 99, zone: 'head', damage: 30, killed: false, point: at, source: 'lancer' } as never);
    }
    await raf();
    await raf();
    const after = cs.gpu();
    return { calls: after.calls - before.calls, programs: after.programs - before.programs };
  });
  expect(r.programs).toBe(0);
  expect(r.calls).toBeLessThanOrEqual(6);
});
