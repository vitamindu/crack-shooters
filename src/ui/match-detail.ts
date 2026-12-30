/**
 * 전적 상세(§O O-10): 최근 경기 한 판의 점수판·스코어·시간·MVP와 내 무기별 기록.
 * 전적 창(online.ts)이 최근 경기 줄을 누르면 카드 안을 이걸로 채운다.
 */
import { MAP_INFO, type MatchMapId } from '../data/maps/index';
import { MOLOTOV } from '../data/throwables';
import { WEAPONS, type WeaponId } from '../data/weapons';
import type { MatchDetail, MatchRecord } from '../net/protocol';
import { rankChangeLine } from './rank-badge';
import { mvpLine, renderScoreTable, type AvatarFor } from './score-table';

const RESULT = { win: '승리', loss: '패배', draw: '무승부' } as const;
const MODE_NAME = { bomb: '폭파', tdm: '팀 데스매치' } as const;

/** 무기 id → 보이는 이름. 수류탄은 1.10.0에서 없앴지만 예전 전적에 남아 있다 */
export function tallyName(id: string): string {
  if (id === 'grenade') return '수류탄';
  if (id === 'fire') return MOLOTOV.name;
  return WEAPONS[id as WeaponId]?.name ?? id;
}

/** 초 → 분:초 */
export function clock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function div(parent: HTMLElement, cls: string, text = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text) d.textContent = text;
  parent.appendChild(d);
  return d;
}

export function renderMatchDetail(box: HTMLElement, m: MatchRecord, d: MatchDetail, avatar?: AvatarFor): void {
  const when = new Date(m.at);
  const head = div(box, `md-head ${m.result}`);
  div(head, 'md-res', RESULT[m.result]);
  const score = div(head, 'md-score');
  div(score, 'us', String(d.score.us));
  div(score, 'sep', ':');
  div(score, 'them', String(d.score.them));
  const info = div(head, 'md-info');
  div(info, 'md-mode', `${m.rank ? '랭크전 · ' : ''}${MODE_NAME[m.mode]} · ${MAP_INFO[m.map as MatchMapId]?.name ?? m.map}`);
  div(info, 'md-when', `${when.getMonth() + 1}월 ${when.getDate()}일 ${when.getHours()}:${String(when.getMinutes()).padStart(2, '0')} · 경기 시간 ${clock(d.time)}`);
  div(info, 'md-mvp', mvpLine(d.players, d.mvp, d.me) || '중간에 나간 경기(나갈 때까지의 기록)');

  if (m.rank) box.appendChild(rankChangeLine(m.rank));

  const table = div(box, 'score-table md-table');
  renderScoreTable(table, d.players, d.me, d.mvp, avatar, true);

  div(box, 'on-h', '내 무기별 기록');
  const weapons = div(box, 'md-weapons');
  if (d.weapons.length === 0) div(weapons, 'on-note', '피해를 준 무기가 없습니다.');
  for (const w of d.weapons) {
    const row = div(weapons, 'md-weapon');
    div(row, 'md-wname', tallyName(w.id));
    div(row, 'md-wkill', `${w.kills}킬`);
    div(row, 'md-wdmg', `피해 ${w.damage}`);
  }
}
