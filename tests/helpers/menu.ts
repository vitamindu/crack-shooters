import { expect, type Page } from '@playwright/test';

export type PlayChoice = 'bomb-attack' | 'bomb-defend' | 'tdm' | 'practice';

export interface PlayOptions {
  difficulty?: 'easy' | 'normal' | 'hard';
  map?: string;
  /** 한 팀 인원(1~5, 양 팀 같은 수) */
  size?: number;
  /** 요원(기본 AGENT H: 누르는 능력 없음) */
  agent?: 'h' | 'gangdu' | 'lee' | 'pig' | 'woo' | 'museong';
}

/** 메뉴 → 플레이 패널 열기(열려 있으면 그대로) */
export async function openPlay(page: Page): Promise<void> {
  await expect(page.locator('#menu')).toBeVisible();
  // 이미 열려 있으면 패널이 메뉴 버튼을 가린다
  if (await page.locator('.play-panel').isVisible()) return;
  await page.locator('#menu [data-action="play"]').tap();
  await expect(page.locator('.play-panel')).toBeVisible();
}

/** 요원 선택 창에서 고르고(생략하면 골라진 그대로) 확정 */
export async function lockAgent(page: Page, agent?: 'h' | 'gangdu' | 'lee' | 'pig' | 'woo' | 'museong'): Promise<void> {
  await expect(page.locator('#agents')).toBeVisible({ timeout: 20_000 });
  if (agent) await page.locator(`.ag-card[data-agent="${agent}"]`).tap();
  await page.locator('.ag-lock').tap();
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
  if (choice !== 'practice') await lockAgent(page, opts.agent ?? 'h');
  await loaded(page);
}
