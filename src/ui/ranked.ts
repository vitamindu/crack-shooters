/**
 * 랭크전 화면(§O O-14): 내 티어, 인원(1대1~5대5) 고르기, 일행, 매칭 시작.
 * QueueBar는 어느 화면에서든 매칭 중임을 보여 주고 취소할 수 있는 위쪽 막대다.
 */
import { TIERS } from '../data/rank';
import { rankOf } from '../game/rank';
import type { NetClient } from '../net/client';
import { ERROR_TEXT, type AccountState, type ClientRequest, type QueueInfo } from '../net/protocol';
import { avatarEl, type AvatarBook } from './avatars';
import { clock } from './match-detail';
import { rankBadge, rankEmblem, rankProgress } from './rank-badge';

const SIZES = [1, 2, 3, 4, 5] as const;
const SIZE_KEY = 'cs.rankSize';

function div(parent: HTMLElement, cls: string, text = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text) d.textContent = text;
  parent.appendChild(d);
  return d;
}

function tap(e: HTMLElement, fn: () => void): void {
  e.addEventListener('pointerup', (ev) => {
    ev.stopPropagation();
    if (!e.classList.contains('off')) fn();
  });
}

export interface RankedCallbacks {
  onBack: () => void;
  onInvite: () => void;
  onClick: () => void;
}

export class RankedScreen {
  private readonly root: HTMLDivElement;
  private readonly card: HTMLDivElement;
  private readonly ladder: HTMLDivElement;
  private readonly chips: HTMLDivElement[] = [];
  private readonly party: HTMLDivElement;
  private readonly inviteBtn: HTMLDivElement;
  private readonly startBtn: HTMLDivElement;
  private readonly note: HTMLDivElement;
  private state: AccountState | null = null;
  private size = 1;
  private busy = false;

  constructor(private readonly net: NetClient, private readonly avatars: AvatarBook, cb: RankedCallbacks) {
    try {
      const n = Number(localStorage.getItem(SIZE_KEY));
      if (SIZES.some((s) => s === n)) this.size = n;
    } catch {
      // 저장이 막힌 브라우저는 1대1부터
    }
    this.root = div(document.body, 'hidden');
    this.root.id = 'ranked';
    const top = div(this.root, 'rk-top');
    tap(div(top, 'rk-back', '← 메뉴'), () => {
      cb.onClick();
      cb.onBack();
    });
    div(top, 'rk-title', '랭크전');
    div(top, 'rk-en', 'RANKED');

    const body = div(this.root, 'rk-body');
    this.card = div(body, 'rk-card');

    const right = div(body, 'rk-side');
    div(right, 'rk-label', '인원');
    const row = div(right, 'rk-sizes');
    for (const s of SIZES) {
      const c = div(row, 'rk-size', `${s}대${s}`);
      c.dataset.size = String(s);
      tap(c, () => {
        cb.onClick();
        this.size = s;
        try {
          localStorage.setItem(SIZE_KEY, String(s));
        } catch {
          // 이번 실행에서만 기억한다
        }
        this.render();
      });
      this.chips.push(c);
    }
    div(right, 'rk-hint', '모드와 맵은 무작위로 정해집니다');

    const partyHead = div(right, 'rk-party-head');
    div(partyHead, 'rk-label', '일행');
    this.inviteBtn = div(partyHead, 'rk-invite', '+ 친구 초대');
    tap(this.inviteBtn, () => {
      cb.onClick();
      cb.onInvite();
    });
    this.party = div(right, 'rk-party');
    this.note = div(right, 'rk-note');
    this.startBtn = div(right, 'rk-start', '매칭 시작');
    tap(this.startBtn, () => {
      cb.onClick();
      void this.toggle();
    });

    this.ladder = div(this.root, 'rk-ladder');
    div(this.root, 'rk-rules', '승리하면 오르고 패배하면 내려갑니다. 점수와 준 피해가 경기 평균보다 높을수록 더 많이 얻고 덜 잃습니다 · 경기 중 나가면 −120점');
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(): void {
    this.root.classList.remove('hidden');
    this.message('');
    this.render();
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  message(text: string): void {
    this.note.textContent = text;
  }

  setState(s: AccountState | null): void {
    this.state = s;
    if (this.visible) this.render();
  }

  private async toggle(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const m: ClientRequest = this.state?.lobby.queue ? { t: 'queueLeave' } : { t: 'queueJoin', size: this.size };
    const r = await this.net.request(m);
    this.busy = false;
    this.message(r.ok ? '' : ERROR_TEXT[r.err ?? 'bad_request']);
  }

  /** 매칭 중 기다린 시간(1초마다) */
  showWait(q: QueueInfo, waited: number): void {
    this.startBtn.textContent = `매칭 취소 · ${clock(waited)} · ${q.waiting}/${q.size * 2}명`;
  }

  private render(): void {
    const s = this.state;
    if (!s) return;
    const r = rankOf(s.rank);
    this.card.replaceChildren(rankEmblem(s.rank));
    div(this.card, 'rk-name', r.name);
    const bar = div(this.card, 'rk-bar');
    div(bar, 'rk-fill').style.width = `${r.level === null ? 100 : r.into}%`;
    div(this.card, 'rk-into', rankProgress(r));

    this.ladder.replaceChildren();
    TIERS.forEach((t, i) => {
      const step = div(this.ladder, `rk-step${i === r.index ? ' on' : i < r.index ? ' done' : ''}`);
      step.append(rankEmblem(i * 300 + 200, 'rk-step-emblem'));
      div(step, 'rk-step-name', t.name);
    });

    const l = s.lobby;
    const host = l.host === s.nickname;
    const queued = l.queue !== null;
    const n = l.members.length;
    if (l.queue) this.size = l.queue.size;
    else if (host && this.size < n && n <= SIZES.length) this.size = n;
    for (const c of this.chips) {
      const size = Number(c.dataset.size);
      c.classList.toggle('on', size === this.size);
      c.classList.toggle('off', queued || !host || size < n);
    }
    this.party.replaceChildren();
    for (const m of l.members) {
      const row = div(this.party, 'rk-member');
      avatarEl(this.avatars, m.nickname, 'rk-av', row);
      div(row, 'rk-mname', `${m.nickname}${n > 1 && m.nickname === l.host ? ' ★' : ''}`);
      row.appendChild(rankBadge(m.rank));
    }
    this.inviteBtn.classList.toggle('off', queued || l.inMatch);
    const tooMany = n > SIZES.length;
    this.startBtn.classList.toggle('off', l.inMatch || (!queued && (!host || tooMany)));
    this.startBtn.classList.toggle('waiting', queued);
    if (!queued) {
      this.startBtn.textContent = l.inMatch ? '일행이 경기 중입니다' : tooMany ? '일행은 5명까지' : host ? '매칭 시작' : '방장이 매칭을 시작합니다';
    }
  }
}

/** 매칭 중 막대: 다른 화면에 있어도 보인다. 기다린 시간은 서버가 알려 준 값에 이어서 센다 */
export class QueueBar {
  private readonly root: HTMLDivElement;
  private readonly text: HTMLDivElement;
  private queue: QueueInfo | null = null;
  private at = 0;
  private timer = 0;

  constructor(private readonly screen: RankedScreen, onCancel: () => void) {
    this.root = div(document.body, 'queue-bar hidden');
    this.text = div(this.root, 'qb-text');
    tap(div(this.root, 'qb-cancel', '취소'), onCancel);
  }

  setQueue(q: QueueInfo | null): void {
    this.queue = q;
    this.at = performance.now() - (q ? q.waited * 1000 : 0);
    clearInterval(this.timer);
    if (q) this.timer = window.setInterval(() => this.render(), 500);
    this.render();
  }

  /** 랭크전 화면이 열려 있으면 그 화면의 버튼이 대신 보여 준다 */
  render(): void {
    const q = this.queue;
    this.root.classList.toggle('hidden', !q || this.screen.visible);
    if (!q) return;
    const waited = (performance.now() - this.at) / 1000;
    this.text.textContent = `랭크전 ${q.size}대${q.size} 매칭 중 · ${clock(waited)} · ${q.waiting}/${q.size * 2}명`;
    if (this.screen.visible) this.screen.showWait(q, waited);
  }
}
