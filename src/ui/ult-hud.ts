/**
 * 궁극기 화면 표시(§P-1): 버튼의 %, 안내 글, 남은 시간 막대, 업로드 게이지(우리 팀)와 "무성 업로드 중..."(상대),
 * 결투장으로 넘어가는 번쩍임과 표식에서 되살아나는 화면.
 */
import { ULT } from '../data/ults';
import { setText } from './dom';

function div(parent: HTMLElement, cls: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  parent.appendChild(d);
  return d;
}

export type UltBar = 'undying' | 'rocket' | 'duel';
const BAR_TEXT: Record<UltBar, string> = { undying: '불사', rocket: '물감포', duel: '결투' };

export class UltHud {
  private readonly bars: Record<UltBar, { root: HTMLDivElement; fill: HTMLDivElement; sec: HTMLDivElement }>;
  private readonly tip: HTMLDivElement;
  private readonly upload: { root: HTMLDivElement; label: HTMLDivElement; fill: HTMLDivElement };
  private readonly warn: HTMLDivElement;
  private readonly flash: HTMLDivElement;
  /** 불사인 동안 화면 가장자리에 타는 빛 */
  private readonly edge: HTMLDivElement;
  private tipText = '';
  private flashed: string | null = null;
  private noticeText = '';
  private noticeLeft = 0;
  private flashLeft = 0;

  constructor(hud: HTMLElement, before: HTMLElement) {
    const wrap = div(hud, 'ult-bars');
    const bar = (id: UltBar): (typeof this.bars)[UltBar] => {
      const root = div(wrap, `ult-bar ${id} hidden`);
      div(root, 'ub-name').textContent = BAR_TEXT[id];
      const fill = div(div(root, 'ub-track'), 'ub-fill');
      return { root, fill, sec: div(root, 'ub-sec') };
    };
    this.bars = { undying: bar('undying'), rocket: bar('rocket'), duel: bar('duel') };
    this.tip = div(hud, 'ult-tip hidden');
    const up = div(hud, 'ult-upload hidden');
    this.upload = { root: up, label: div(up, 'uu-label'), fill: div(div(up, 'uu-track'), 'uu-fill') };
    this.warn = div(hud, 'ult-warn hidden');
    this.warn.textContent = '무성 업로드 중...';
    // 피격 막(before)은 맞았을 때만 보이므로 그 안이 아니라 바로 앞에 둔다
    this.edge = div(document.body, 'undying-edge hidden');
    this.flash = div(document.body, 'ult-flash hidden');
    before.parentElement?.insertBefore(this.edge, before);
    before.parentElement?.insertBefore(this.flash, before);
  }

  /** 남은 초와 전체 초. null이면 숨긴다 */
  bar(id: UltBar, left: number | null, total: number): void {
    const b = this.bars[id];
    b.root.classList.toggle('hidden', left === null);
    if (id === 'undying') this.edge.classList.toggle('hidden', left === null);
    if (left === null) return;
    b.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, left / total)).toFixed(3)})`;
    setText(b.sec, String(Math.ceil(left)));
    b.root.classList.toggle('low', left <= 3);
  }

  /** 잠깐 뜨는 안내(못 쓰는 이유 등) */
  notice(text: string, seconds = 1.8): void {
    this.noticeText = text;
    this.noticeLeft = seconds;
  }

  /** ours: 우리 팀이 업로드 중이면 시작한 뒤 지난 시간, theirs: 상대가 업로드 중인가 */
  scan(ours: number | null, theirs: boolean): void {
    this.upload.root.classList.toggle('hidden', ours === null);
    this.warn.classList.toggle('hidden', !theirs);
    if (ours === null) return;
    const { first, again } = ULT.scan;
    const second = ours >= first;
    const [t, total] = second ? [ours - first, again] : [ours, first];
    setText(this.upload.label, `위치 추출 ${second ? 2 : 1}/2 · ${Math.max(0, total - t).toFixed(1)}초`);
    this.upload.fill.style.transform = `scaleX(${Math.min(1, t / total).toFixed(3)})`;
  }

  /** 화면 번쩍임: 결투장 이동(보라), 불사 켜기(불꽃이 번진다), 쓰러져 타 버린 뒤 표식에서 재조립(초록) */
  play(kind: 'rift' | 'ignite' | 'life'): void {
    this.flash.className = 'ult-flash hidden';
    void this.flash.offsetWidth;
    this.flash.className = `ult-flash ${kind}`;
    this.flashed = kind;
    this.flashLeft = kind === 'rift' ? 0.7 : kind === 'ignite' ? 0.8 : ULT.undying.rebirth;
  }

  /** steady: 상황에 맞는 안내(없으면 null). 잠깐 안내가 먼저다 */
  update(steady: string | null, dt: number): void {
    this.noticeLeft = Math.max(0, this.noticeLeft - dt);
    const text = this.noticeLeft > 0 ? this.noticeText : (steady ?? '');
    if (text !== this.tipText) {
      this.tipText = text;
      this.tip.classList.toggle('hidden', text === '');
      if (text) this.tip.textContent = text;
    }
    if (!this.flashed) return;
    this.flashLeft -= dt;
    if (this.flashLeft > 0) return;
    this.flashed = null;
    this.flash.className = 'ult-flash hidden';
  }
}
