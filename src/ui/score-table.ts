/**
 * 점수판 표(§J-5 J5-3): 우리 팀(파랑)과 상대 팀(빨강) 두 표. 이름·킬·데스·어시스트·피해·점수, 내 줄 강조, MVP 별.
 * 결과 화면과 경기 중 점수판(점수표 버튼)에서 같이 쓴다.
 */
import type { Team } from '../game/score';
import { ranked, statsScore, type FighterStats } from '../game/stats';

function cell(row: HTMLElement, cls: string, text: string): void {
  const d = document.createElement('div');
  d.className = cls;
  d.textContent = text;
  row.appendChild(d);
}

/** 이름 앞 그림: 경기 안은 요원 초상화(§P P-6), 전적은 프로필 사진(§J-7) */
export type AvatarFor = (s: FighterStats) => HTMLElement;

function teamTable(list: FighterStats[], team: Team, myId: number, mvp: number | null, avatar: AvatarFor | undefined, heads: boolean): HTMLDivElement {
  const box = document.createElement('div');
  box.className = `st-team ${team}`;
  const head = document.createElement('div');
  head.className = 'st-row st-head';
  cell(head, 'st-name', team === 'us' ? '우리 팀' : '상대 팀');
  for (const h of ['킬', '데스', '도움', ...(heads ? ['머리'] : []), '피해', '점수']) cell(head, 'st-num', h);
  box.appendChild(head);
  for (const s of ranked(list.filter((x) => x.team === team))) {
    const row = document.createElement('div');
    row.className = `st-row${s.id === myId ? ' me' : ''}${s.left ? ' left' : ''}`;
    row.dataset.id = String(s.id);
    cell(row, 'st-name', `${s.id === mvp ? '★ ' : ''}${s.name}${s.left ? ' (나감)' : ''}`);
    if (avatar) row.lastElementChild!.prepend(avatar(s));
    cell(row, 'st-num', String(s.kills));
    cell(row, 'st-num', String(s.deaths));
    cell(row, 'st-num', String(s.assists));
    if (heads) cell(row, 'st-num', String(s.headKills));
    cell(row, 'st-num', String(Math.round(s.damage)));
    cell(row, 'st-num st-score', String(statsScore(s)));
    box.appendChild(row);
  }
  return box;
}

/** container를 비우고 두 팀 표를 그린다. mvp가 있으면 MVP 줄에 별, heads면 머리 킬 칸도 */
export function renderScoreTable(container: HTMLElement, list: readonly FighterStats[], myId: number, mvp: number | null, avatar?: AvatarFor, heads = false): void {
  container.replaceChildren(teamTable([...list], 'us', myId, mvp, avatar, heads), teamTable([...list], 'them', myId, mvp, avatar, heads));
}

/** MVP 한 줄 문구 */
export function mvpLine(list: readonly FighterStats[], mvp: number | null, myId: number): string {
  const s = list.find((x) => x.id === mvp);
  if (!s) return '';
  return `MVP ${s.id === myId ? '나' : s.name} · ${s.kills}킬 ${s.assists}도움 · ${statsScore(s)}점`;
}
