/**
 * 경기 전 로딩 화면(F2-13): 뒤에는 게임 캔버스에 그린 맵 항공 사진, 양쪽에 두 팀 선수(요원 초상화·이름·랭크), 가운데 맵 이름, 아래 진행 막대.
 * 무엇을 준비하는지는 모른다. 준비 순서는 main.ts의 prepareMatch가 정한다.
 */
import { isPc } from './pc-controls';
import type { AgentId } from '../data/agents';
import { agentFace } from './agent-face';
import { setText } from './dom';
import { rankBadge } from './rank-badge';

export const LOADING_TIPS: readonly string[] = [
  '저격총과 지정사수 소총은 멀리서 쏴도 피해가 줄지 않는다.',
  '팀 데스매치에서는 다시 태어나고 3초 동안 무적이다.',
  '소총도 줌을 하고 쏘면 탄이 덜 퍼진다.',
  '설정에서 버튼의 위치와 크기를 손에 맞게 바꿀 수 있다.',
  '적 테두리 색은 설정의 그래픽 탭에서 바꿀 수 있다.',
];

export interface LoadingPlayer {
  name: string;
  me: boolean;
  /** 봇이면 난이도 이름 */
  bot: string | null;
  /** 랭크 점수(모르면 null) */
  rank: number | null;
  /** 요원 이름(봇은 null) */
  agent: string | null;
  /** 초상화(§P P-6) */
  face: AgentId;
}

export interface LoadingTeam {
  title: string;
  players: readonly LoadingPlayer[];
}

export interface LoadingInfo {
  map: string;
  label: string;
  /** 왼쪽 우리 팀, 오른쪽 상대 팀. 연습이면 null */
  teams: { us: LoadingTeam; them: LoadingTeam } | null;
}

function el(cls: string, parent: HTMLElement, text = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text) d.textContent = text;
  parent.appendChild(d);
  return d;
}

export class LoadingScreen {
  readonly root = document.createElement('div');
  private readonly us: HTMLElement;
  private readonly them: HTMLElement;
  private readonly title: HTMLElement;
  private readonly sub: HTMLElement;
  private readonly versus: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly step: HTMLElement;
  private readonly percent: HTMLElement;
  private readonly tip: HTMLElement;
  private tipIndex = Math.floor(Math.random() * LOADING_TIPS.length);

  constructor(parent: HTMLElement) {
    this.root.id = 'loading';
    this.root.className = 'hidden';
    this.us = el('ld-team us', this.root);
    const center = el('ld-center', this.root);
    this.title = el('ld-title', center);
    this.sub = el('ld-sub', center);
    this.versus = el('ld-vs', center, 'VS');
    this.them = el('ld-team them', this.root);
    const foot = el('ld-foot', this.root);
    this.tip = el('ld-tip', foot);
    const line = el('ld-line', foot);
    this.step = el('ld-step', line);
    this.percent = el('ld-percent', line);
    this.bar = el('ld-bar', el('ld-track', foot));
    parent.appendChild(this.root);
  }

  show(info: LoadingInfo): void {
    setText(this.title, info.map);
    setText(this.sub, info.label);
    this.root.classList.remove('has-view');
    this.versus.classList.toggle('hidden', !info.teams);
    this.fill(this.us, info.teams?.us ?? null, 'us');
    this.fill(this.them, info.teams?.them ?? null, 'them');
    this.tipIndex = (this.tipIndex + 1) % LOADING_TIPS.length;
    // 터치 버튼 이야기는 컴퓨터에서 건너뛴다
    if (isPc() && LOADING_TIPS[this.tipIndex]!.includes('버튼')) this.tipIndex = (this.tipIndex + 1) % LOADING_TIPS.length;
    setText(this.tip, LOADING_TIPS[this.tipIndex]!);
    this.progress(0, '맵을 준비하는 중');
    this.root.classList.remove('hidden');
    document.body.classList.add('is-loading');
  }

  private fill(box: HTMLElement, team: LoadingTeam | null, side: 'us' | 'them'): void {
    box.replaceChildren();
    if (!team) return;
    el('ld-team-title', box, team.title);
    for (const p of team.players) {
      const card = el(`ld-card${p.me ? ' me' : ''}`, box);
      agentFace(p.face, side, 'ld-av', card);
      const text = el('ld-info', card);
      el('ld-name', text, p.name);
      const note = el('ld-note', text);
      if (p.bot) note.textContent = `봇 · ${p.bot}`;
      else if (p.rank !== null) note.appendChild(rankBadge(p.rank));
      if (p.agent) el('ld-agent', text, p.agent);
    }
  }

  /** 캔버스에 항공 사진이 그려졌다: 가리던 바탕을 걷는다 */
  reveal(): void {
    this.root.classList.add('has-view');
  }

  /** ratio 0~1 */
  progress(ratio: number, step: string): void {
    const r = Math.max(0, Math.min(1, ratio));
    this.bar.style.transform = `scaleX(${r.toFixed(3)})`;
    setText(this.step, step);
    setText(this.percent, `${Math.round(r * 100)}%`);
  }

  hide(): void {
    this.root.classList.add('hidden');
    document.body.classList.remove('is-loading');
  }
}
