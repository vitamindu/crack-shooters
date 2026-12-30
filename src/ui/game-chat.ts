/**
 * 경기 채팅(§J-6, 온라인 경기만): 왼쪽 위 "채팅" 버튼 → 팀/전체를 골라 입력하는 창.
 * 받은 줄은 버튼 아래에 잠깐 보였다가 흐려진다. PC에서는 Enter로 열고 Esc로 닫는다.
 */
import { isPc } from './pc-controls';
import type { ChatChannel, ChatMsg, ErrorCode } from '../net/protocol';
import { ChatBook, chatPrefix } from '../net/chat-book';
import { ChatBox, chatLineEl, type ChatLineStyle } from './chat-box';

/** 받은 줄이 화면에 남는 시간(초)과 한 번에 보이는 줄 수 */
export const GAME_CHAT = { showFor: 8, fadeFor: 1, maxLines: 5 } as const;

function div(parent: HTMLElement, cls: string, text = ''): HTMLDivElement {
  const e = document.createElement('div');
  e.className = cls;
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}

/** 터치 조작으로 새지 않게 */
function guard(e: HTMLElement): void {
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove'] as const) {
    e.addEventListener(t, (ev) => ev.stopPropagation(), { passive: true });
  }
}

const styleOf = (m: ChatMsg): ChatLineStyle => ({
  prefix: chatPrefix(m),
  cls: `${m.ally ? 'ally' : 'enemy'}${m.dead ? ' dead' : ''}`,
});

export class GameChat {
  private readonly button: HTMLDivElement;
  private readonly feed: HTMLDivElement;
  private feedItems: { el: HTMLDivElement; left: number }[] = [];
  private readonly panel: HTMLDivElement;
  private readonly box: ChatBox;
  private readonly chTeam: HTMLDivElement;
  private readonly chAll: HTMLDivElement;
  private channel: Extract<ChatChannel, 'team' | 'all'> = 'team';
  private enabled = false;
  private readonly book = new ChatBook();
  private me = '';

  constructor(
    hud: HTMLElement,
    private readonly send: (ch: 'team' | 'all', text: string) => Promise<ErrorCode | null>,
  ) {
    this.button = div(hud, 'game-chat-btn hidden', '채팅');
    this.button.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.toggle();
    });
    this.feed = div(hud, 'game-chat-feed hidden');

    this.panel = div(hud, 'game-chat-panel hidden');
    guard(this.panel);
    const head = div(this.panel, 'gc-head');
    const tabs = div(head, 'gc-tabs');
    this.chTeam = div(tabs, 'gc-tab on', '팀');
    this.chAll = div(tabs, 'gc-tab', '전체');
    this.chTeam.dataset.ch = 'team';
    this.chAll.dataset.ch = 'all';
    for (const t of [this.chTeam, this.chAll]) {
      t.addEventListener('pointerdown', (e) => e.preventDefault());
      t.addEventListener('pointerup', () => this.setChannel(t.dataset.ch as 'team' | 'all'));
    }
    div(head, 'gc-hint', '팀: 우리 팀만 · 전체: 양 팀 모두');
    const close = div(head, 'gc-close', '×');
    close.addEventListener('pointerup', () => this.close());
    this.box = new ChatBox(this.panel, 'gc-box', '팀에게 보낼 말', (text) => this.sendLine(text), '아직 채팅이 없습니다.');
    this.box.input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
      if (e.key === 'Enter' && !e.isComposing && isPc() && !this.box.input.value.trim()) this.close();
      if (e.key === 'Tab') {
        e.preventDefault();
        this.setChannel(this.channel === 'team' ? 'all' : 'team');
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.enabled || e.key !== 'Enter' || this.isOpen) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      this.open();
    });
  }

  /** 컴퓨터에서는 보내고 나면 닫아서 바로 경기로 돌아간다 */
  private async sendLine(text: string): Promise<ErrorCode | null> {
    const err = await this.send(this.channel, text);
    if (!err && isPc()) this.close();
    return err;
  }

  get isOpen(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  /** 온라인 경기에서만 켠다. 끄면 기록도 지운다 */
  setEnabled(on: boolean, me = ''): void {
    this.enabled = on;
    this.me = me;
    this.button.classList.toggle('hidden', !on);
    this.feed.classList.toggle('hidden', !on);
    if (!on) {
      this.close();
      this.book.clearGame();
      for (const f of this.feedItems) f.el.remove();
      this.feedItems = [];
      this.box.render([], '');
      this.setChannel('team');
    }
  }

  setChannel(ch: 'team' | 'all'): void {
    this.channel = ch;
    this.chTeam.classList.toggle('on', ch === 'team');
    this.chAll.classList.toggle('on', ch === 'all');
    this.panel.classList.toggle('all', ch === 'all');
    this.box.input.placeholder = ch === 'team' ? '팀에게 보낼 말' : '모두에게 보낼 말';
  }

  open(): void {
    if (!this.enabled) return;
    this.panel.classList.remove('hidden');
    this.button.classList.add('on');
    this.feed.classList.add('under-panel');
    this.render();
    this.box.focus();
  }

  close(): void {
    this.panel.classList.add('hidden');
    this.button.classList.remove('on');
    this.feed.classList.remove('under-panel');
    this.box.blur();
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  private render(): void {
    this.box.render(this.book.game, this.me, styleOf);
  }

  add(m: ChatMsg): void {
    if (!this.enabled) return;
    this.book.add(m, this.me);
    if (this.isOpen) this.render();
    const el = chatLineEl(this.feed, m, this.me, styleOf(m));
    this.feedItems.push({ el, left: GAME_CHAT.showFor });
    while (this.feedItems.length > GAME_CHAT.maxLines) this.feedItems.shift()!.el.remove();
  }

  /** 받은 줄 흐리기(프레임마다) */
  update(dt: number): void {
    if (this.feedItems.length === 0) return;
    for (const f of this.feedItems) {
      f.left -= dt;
      f.el.style.opacity = String(Math.max(0, Math.min(1, f.left / GAME_CHAT.fadeFor)));
    }
    while (this.feedItems.length && this.feedItems[0]!.left <= 0) this.feedItems.shift()!.el.remove();
  }
}
