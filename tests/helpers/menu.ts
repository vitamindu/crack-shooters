import { expect, type Page } from '@playwright/test';

export type PlayChoice = 'bomb-attack' | 'bomb-defend' | 'tdm' | 'practice';

export interface PlayOptions {
  difficulty?: 'easy' | 'normal' | 'hard';
  map?: string;
  /** 한 팀 인원(1~5, 양 팀 같은 수) */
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

/** 로딩 화면이 걷힐 때까지(느린 헤드리스에서는 몇 초 걸린다) */
export async function loaded(page: Page): Promise<void> {
  await expect(page.locator('#loading')).toBeHidden({ timeout: 40_000 });
}

/** 메뉴 → 플레이 → 모드·맵·인원·난이도 고르기 → 게임 시작 */
export async function play(page: Page, choice: PlayChoice, opts: PlayOptions = {}): Promise<void> {
  await openPlay(page);
  await page.locator(`.play-mode-card[data-choice="${choice}"]`).tap();
  if (opts.map) await page.locator(`.play-chip[data-map="${opts.map}"]`).tap();
  if (opts.size !== undefined) await page.locator(`.play-chip[data-size="${opts.size}"]`).tap();
  if (opts.difficulty) await page.locator(`.play-chip[data-difficulty="${opts.difficulty}"]`).tap();
  await page.locator('.play-start-btn').tap();
  await expect(page.locator('#menu')).toBeHidden();
  await loaded(page);
}
