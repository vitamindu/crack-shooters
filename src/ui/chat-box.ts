/**
 * 채팅 상자(§J-6): 줄 목록 + 입력칸 + 보내기. 친구 개인 채팅·로비 채팅·경기 채팅 창이 같이 쓴다.
 */
import { CHAT_MAX, ERROR_TEXT, cleanChat, type ChatMsg, type ErrorCode } from '../net/protocol';

function el<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}

/** 한 줄 꾸미기: 앞머리(예: [팀])와 이름 색 */
export interface ChatLineStyle {
  prefix?: string;
  /** 줄에 붙일 클래스(ally·enemy·dead 등) */
  cls?: string;
}

export function hhmm(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 한 줄 DOM(경기 화면 위 흐려지는 줄도 같이 쓴다) */
export function chatLineEl(parent: HTMLElement, m: ChatMsg, me: string, style: ChatLineStyle = {}): HTMLDivElement {
  const line = el(parent, 'div', `chat-line${m.from === me ? ' me' : ''}${style.cls ? ` ${style.cls}` : ''}`);
  line.title = hhmm(m.at);
  if (style.prefix) el(line, 'span', 'chat-prefix', style.prefix);
  el(line, 'span', 'chat-name', m.from);
  el(line, 'span', 'chat-text', m.text);
  return line;
}

export class ChatBox {
  readonly root: HTMLDivElement;
  private readonly log: HTMLDivElement;
  readonly input: HTMLInputElement;
  private readonly sendBtn: HTMLDivElement;
  private sending = false;
  private empty: string;

  constructor(
    parent: HTMLElement,
    cls: string,
    placeholder: string,
    private readonly onSend: (text: string) => Promise<ErrorCode | null>,
    empty = '',
  ) {
    this.empty = empty;
    this.root = el(parent, 'div', `chat-box ${cls}`);
    this.log = el(this.root, 'div', 'chat-log');
    const row = el(this.root, 'div', 'chat-input-row');
    this.input = el(row, 'input', 'chat-input');
    this.input.type = 'text';
    this.input.maxLength = CHAT_MAX;
    this.input.placeholder = placeholder;
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    this.input.enterKeyHint = 'send';
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        void this.send();
      }
    });
    this.sendBtn = el(row, 'div', 'chat-send', '보내기');
    this.sendBtn.addEventListener('pointerdown', (e) => {
      // 입력칸 초점(화면 키보드)을 잃지 않게
      e.preventDefault();
      e.stopPropagation();
    });
    this.sendBtn.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      void this.send();
    });
    this.render([], '');
  }

  setEmpty(text: string): void {
    this.empty = text;
  }

  render(list: readonly ChatMsg[], me: string, style?: (m: ChatMsg) => ChatLineStyle): void {
    this.log.replaceChildren();
    if (list.length === 0 && this.empty) el(this.log, 'div', 'chat-empty', this.empty);
    for (const m of list) chatLineEl(this.log, m, me, style?.(m));
    this.log.scrollTop = this.log.scrollHeight;
  }

  /** 시스템 안내 한 줄(보내기 실패 등) */
  note(text: string): void {
    el(this.log, 'div', 'chat-note', text);
    this.log.scrollTop = this.log.scrollHeight;
  }

  focus(): void {
    this.input.focus();
  }

  blur(): void {
    this.input.blur();
  }

  async send(): Promise<void> {
    if (this.sending) return;
    const text = cleanChat(this.input.value);
    if (!text) {
      this.input.value = '';
      return;
    }
    this.sending = true;
    this.sendBtn.classList.add('off');
    try {
      const err = await this.onSend(text);
      if (err) this.note(ERROR_TEXT[err] ?? err);
      else this.input.value = '';
    } finally {
      this.sending = false;
      this.sendBtn.classList.remove('off');
    }
  }
}
