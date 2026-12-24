/**
 * 요원 선택 창(§P P-4): 경기가 정해진 뒤, 로딩 화면 전에 뜬다. 봇전과 온라인이 같이 쓴다.
 * 왼쪽 우리 팀, 가운데 고른 요원, 오른쪽 능력, 아래 요원 카드와 확정 버튼.
 */
import { AGENTS, AGENT_ORDER, isAgentId, type AgentId } from '../data/agents';
import { renderAgentPhoto } from '../render/agent-photo';
import { agentFace } from './agent-face';
import { setText } from './dom';

const LAST_KEY = 'cs.agent';

/** 지난번에 고른 요원(없으면 맨 앞) */
export function lastAgent(): AgentId {
  try {
    const v = localStorage.getItem(LAST_KEY);
    if (isAgentId(v)) return v;
  } catch {
    // 저장이 막힌 브라우저
  }
  return AGENT_ORDER[0]!;
}

function remember(id: AgentId): void {
  try {
    localStorage.setItem(LAST_KEY, id);
  } catch {
    // 이번 실행에서만
  }
}

export interface AgentTeammate {
  name: string;
  me: boolean;
  bot: boolean;
  agent: AgentId;
  locked: boolean;
}

export interface AgentScreenInfo {
  map: string;
  label: string;
  team: readonly AgentTeammate[];
  /** 남은 시간(초). null이면 시간 제한 없음 */
  left: number | null;
  /** 카드를 누를 때마다(확정 전) */
  onPick?: (id: AgentId) => void;
  onLock: (id: AgentId) => void;
  /** 뒤로 가기(없으면 버튼을 숨긴다) */
  onBack?: () => void;
}

function el(cls: string, parent: HTMLElement, text = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text) d.textContent = text;
  parent.appendChild(d);
  return d;
}

export class AgentScreen {
  readonly root = document.createElement('div');
  private readonly back: HTMLElement;
  private readonly map: HTMLElement;
  private readonly label: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly team: HTMLElement;
  private readonly photo = document.createElement('img');
  private readonly name: HTMLElement;
  private readonly skill: HTMLElement;
  private readonly ult: HTMLElement;
  private readonly ultHead: HTMLElement;
  private readonly lockBtn: HTMLElement;
  private readonly cards = new Map<AgentId, HTMLElement>();
  private info: AgentScreenInfo | null = null;
  private chosen: AgentId = AGENT_ORDER[0]!;
  private locked = false;
  private deadline = 0;
  private timer = 0;

  constructor(parent: HTMLElement, private readonly click: () => void) {
    this.root.id = 'agents';
    this.root.className = 'hidden';
    const top = el('ag-top', this.root);
    this.back = el('ag-back', top, '뒤로');
    const title = el('ag-title', top);
    el('ag-head', title, '요원 선택');
    const sub = el('ag-sub', title);
    this.map = el('ag-map', sub);
    this.label = el('ag-label', sub);
    this.clock = el('ag-clock', top);
    this.team = el('ag-team', this.root);
    const stage = el('ag-stage', this.root);
    this.photo.className = 'ag-photo';
    this.photo.alt = '';
    stage.appendChild(this.photo);
    const side = el('ag-side', this.root);
    this.name = el('ag-name', side);
    el('ag-skill-head', side, '능력');
    this.skill = el('ag-skill', side);
    this.ultHead = el('ag-skill-head ult', side);
    this.ult = el('ag-skill', side);
    const foot = el('ag-foot', this.root);
    const row = el('ag-cards', foot);
    for (const id of AGENT_ORDER) {
      const card = el('ag-card', row);
      card.dataset.agent = id;
      const img = document.createElement('img');
      img.alt = '';
      card.appendChild(img);
      el('ag-card-name', card, AGENTS[id].name);
      card.addEventListener('pointerup', () => this.choose(id));
      this.cards.set(id, card);
    }
    this.lockBtn = el('ag-lock', foot, '확정');
    this.lockBtn.addEventListener('pointerup', () => {
      if (!this.info || this.locked) return;
      this.click();
      this.locked = true;
      remember(this.chosen);
      this.paint();
      this.info.onLock(this.chosen);
    });
    this.back.addEventListener('pointerup', () => {
      const go = this.info?.onBack;
      if (!go) return;
      this.click();
      this.hide();
      go();
    });
    parent.appendChild(this.root);
  }

  get visible(): boolean {
    return this.info !== null;
  }

  /** 연다. 지난번에 고른 요원이 미리 골라져 있다(돌려주는 값) */
  show(info: AgentScreenInfo): AgentId {
    this.info = info;
    this.locked = false;
    this.chosen = lastAgent();
    setText(this.map, info.map);
    setText(this.label, info.label);
    this.back.classList.toggle('gone', !info.onBack);
    for (const [id, card] of this.cards) card.querySelector('img')!.src = renderAgentPhoto(id, 'face');
    this.update(info.team, info.left);
    this.paint();
    this.root.classList.remove('hidden');
    clearInterval(this.timer);
    this.timer = window.setInterval(() => this.tick(), 200);
    return this.chosen;
  }

  /** 누가 골랐다: 우리 팀 줄과 남은 시간을 고친다 */
  update(team: readonly AgentTeammate[], left: number | null): void {
    if (!this.info) return;
    this.info = { ...this.info, team, left };
    this.deadline = left === null ? Infinity : performance.now() + left * 1000;
    this.paintTeam();
    this.tick();
  }

  hide(): void {
    this.info = null;
    clearInterval(this.timer);
    this.root.classList.add('hidden');
  }

  private choose(id: AgentId): void {
    if (!this.info || this.locked || id === this.chosen) return;
    this.click();
    this.chosen = id;
    this.paint();
    this.info.onPick?.(id);
  }

  private tick(): void {
    this.clock.classList.toggle('gone', this.deadline === Infinity);
    if (this.deadline === Infinity) return;
    const left = Math.max(0, Math.ceil((this.deadline - performance.now()) / 1000));
    setText(this.clock, String(left));
    this.clock.classList.toggle('hurry', left <= 5);
  }

  private paint(): void {
    const a = AGENTS[this.chosen];
    this.photo.src = renderAgentPhoto(this.chosen, 'body');
    setText(this.name, a.name);
    setText(this.skill, a.skill);
    setText(this.ultHead, a.ult ? `궁극기 · ${a.ult.name}` : '');
    setText(this.ult, a.ult?.text ?? '');
    for (const [id, card] of this.cards) card.classList.toggle('on', id === this.chosen);
    this.root.classList.toggle('locked', this.locked);
    setText(this.lockBtn, this.locked ? '확정됨' : '확정');
    this.paintTeam();
  }

  private paintTeam(): void {
    this.team.replaceChildren();
    if (!this.info) return;
    el('ag-team-head', this.team, '우리 팀');
    for (const p of this.info.team) {
      const agent = p.me ? this.chosen : p.agent;
      const locked = p.me ? this.locked : p.locked;
      const row = el(`ag-mate${p.me ? ' me' : ''}${locked ? ' locked' : ''}${p.bot ? ' bot' : ''}`, this.team);
      agentFace(agent, 'us', 'ag-av', row);
      const text = el('ag-mate-text', row);
      el('ag-mate-name', text, p.name);
      el('ag-mate-agent', text, p.bot ? '봇' : locked ? AGENTS[agent].name : `${AGENTS[agent].name} 고르는 중`);
    }
  }
}
