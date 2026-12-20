import { expect, type Page } from '@playwright/test';

export type PlayChoice = 'bomb-attack' | 'bomb-defend' | 'tdm' | 'practice';

export interface PlayOptions {
  difficulty?: 'easy' | 'normal' | 'hard';
  map?: string;
  /**
   * 한 팀 인원. 새 메뉴(플레이 패널)는 항상 5대5라, 5가 아니면 메뉴로 시작한 뒤
   * 같은 모드·맵·난이도로 인원만 바꿔 디버그 훅(__cs.start)으로 다시 시작한다(빠른 검사용).
   */
  size?: number;
}

/** 메뉴 → 플레이 패널 열기(열려 있으면 그대로) */
export async function openPlay(page: Page): Promise<void> {
  await expect(page.locator('#menu')).toBeVisible();
  // 이미 열려 있으면 패널이 메뉴 버튼을 가린다
  if (await page.locator('.play-panel').isVisible()) return;
  await page.locator('#menu [data-action="play"]').tap();
  await expect(page.locator('.play-panel')).toBeVisible();
}

/** 메뉴 → 플레이 → 모드·맵·난이도 고르기 → 게임 시작 */
export async function play(page: Page, choice: PlayChoice, opts: PlayOptions = {}): Promise<void> {
  await openPlay(page);
  await page.locator(`.play-mode-card[data-choice="${choice}"]`).tap();
  if (opts.map) await page.locator(`.play-chip[data-map="${opts.map}"]`).tap();
  if (opts.difficulty) await page.locator(`.play-chip[data-difficulty="${opts.difficulty}"]`).tap();
  await page.locator('.play-start-btn').tap();
  await expect(page.locator('#menu')).toBeHidden();
  if (opts.size !== undefined && opts.size !== 5 && choice !== 'practice') {
    await page.evaluate(
      ([c, size]) => {
        const cs = window.__cs!;
        const m = cs.match()!;
        const map = JSON.parse(localStorage.getItem('cs.menu') ?? '{}').map ?? 'twinroof';
        cs.start(c as 'tdm', { teamSize: size as number, difficulty: m.opts.difficulty, map });
      },
      [choice, opts.size] as const,
    );
    await expect.poll(() => page.evaluate(() => window.__cs!.match()?.opts.teamSize)).toBe(opts.size);
  }
}
