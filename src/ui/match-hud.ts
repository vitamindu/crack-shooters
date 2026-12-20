/** 경기 HUD(3·4단계): 점수판, 발로란트 스타일 킬로그(무기 이미지·헤드샷 스코프·팀별 색 반전), 에이스 배너, 라운드 배너, 설치·해체 진행, 경기 결과 화면. */
import { TDM } from '../data/match';
import { WEAPONS, type WeaponId } from '../data/weapons';
import { aliveCount, teamCount, type KillEntry, type MatchState } from '../game/match';
import type { DeathCause } from '../game/player';
import { renderWeaponPhoto } from '../render/weapon-thumbnail';
import { setText } from './dom';
import type { FighterStats } from '../game/stats';
import { mvpLine, renderScoreTable } from './score-table';

const FEED_LIFE = 5.5;
const FEED_MAX = 5;
const ACE_DURATION = 4.2;

const CAUSE_NAME: Record<DeathCause, string> = { fall: '낙하', grenade: '수류탄', bomb: '폭탄', shot: '총격', left: '탈주' };

/** 헤드샷 스코프(조준경) 미니 표식 SVG */
const HEADSHOT_SCOPE_SVG = `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="헤드샷">
  <circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="2"/>
  <circle cx="12" cy="12" r="2.2" fill="currentColor"/>
  <path d="M12 1.5V6M12 18V22.5M1.5 12H6M18 12H22.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
</svg>`;

/** 폭탄·수류탄·낙하 등 비무기 킬 아이콘 SVG */
const CAUSE_ICON_SVG: Record<DeathCause, string> = {
  bomb: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="11" cy="14" r="6.5" fill="currentColor"/><path d="M15 8L18 5M19 3L21 5M16 4L18 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  grenade: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="7" y="8" width="10" height="12" rx="4" fill="currentColor"/><path d="M9 8V5H15V8M15 6H18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  fall: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 4V18M7 13L12 19L17 13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  shot: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="6" stroke="currentColor" stroke-width="2"/></svg>`,
  left: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 6L18 18M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`,
};

/** 에이스 배너 배경 전술 문양 SVG */
const ACE_EMBLEM_SVG = `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
  <polygon points="60,8 106,34 106,86 60,112 14,86 14,34" stroke="currentColor" stroke-width="2.5"/>
  <polygon points="60,22 93,41 93,79 60,98 27,79 27,41" stroke="currentColor" stroke-width="1.5"/>
  <path d="M60 2V16M60 104V118M2 60H16M104 60H118" stroke="currentColor" stroke-width="2"/>
</svg>`;

/** 킬로그 팀 색상 방향 판별 (아군 킬: 좌 민트·우 빨강 / 아군 피격: 좌 빨강·우 민트 / 기타: 중립) */
export type KillFeedPolarity = 'us-kill' | 'us-death' | 'world';

export function killFeedPolarity(e: Pick<KillEntry, 'killer' | 'victim' | 'killerTeam' | 'victimTeam'>): KillFeedPolarity {
  if (!e.killerTeam || e.killer === e.victim) return 'world';
  if (e.killerTeam === 'us') return 'us-kill';
  if (e.victimTeam === 'us') return 'us-death';
  return 'world';
}

/** 5킬 에이스 판정기 (폭파: 라운드 내 5킬, 팀 데스매치: 사망 전 연속 5킬) */
export class AceTracker {
  private readonly counts = new Map<string, number>();

  reset(): void {
    this.counts.clear();
  }

  /** 킬을 기록하고, 이번 킬로 5킬 에이스를 달성했으면 true를 반환한다 */
  record(e: Pick<KillEntry, 'killer' | 'victim' | 'killerTeam'>, mode: 'bomb' | 'tdm'): boolean {
    if (mode === 'tdm') {
      this.counts.delete(e.victim);
    }
    if (!e.killerTeam || e.killer === e.victim) return false;
    const next = (this.counts.get(e.killer) ?? 0) + 1;
    this.counts.set(e.killer, next);
    if (mode === 'bomb') return next === 5;
    return next > 0 && next % 5 === 0;
  }
}

function div(parent: HTMLElement, className: string, text = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  if (text) el.textContent = text;
  parent.appendChild(el);
  return el;
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class MatchHud {
  private root: HTMLDivElement;
  private usScore: HTMLDivElement;
  private themScore: HTMLDivElement;
  private timer: HTMLDivElement;
  private roundLine: HTMLDivElement;
  private usPips: HTMLDivElement;
  private themPips: HTMLDivElement;
  private feed: HTMLDivElement;
  private feedItems: { el: HTMLDivElement; left: number }[] = [];
  private banner: HTMLDivElement;
  private bannerTitle: HTMLDivElement;
  private bannerSub: HTMLDivElement;
  private bannerLeft = 0;
  /** 5킬 에이스 전용 배너 */
  private aceBanner: HTMLDivElement;
  private aceHero: HTMLDivElement;
  private aceLeft = 0;
  private progress: HTMLDivElement;
  private progressLabel: HTMLDivElement;
  private progressFill: HTMLDivElement;
  private result: HTMLDivElement;
  private resultTitle: HTMLDivElement;
  private resultSub: HTMLDivElement;
  private resultMvp: HTMLDivElement;
  private resultTable: HTMLDivElement;
  /** 경기 중 점수판(점수를 누르면 열린다, §J-5 J5-3) */
  private tablePanel: HTMLDivElement;
  private tableBody: HTMLDivElement;
  private tableSource: (() => { list: readonly FighterStats[]; myId: number }) | null = null;
  private retryBtn: HTMLDivElement;
  private menuBtn: HTMLDivElement;

  constructor(hud: HTMLElement, onRetry: () => void, onMenu: () => void) {
    this.root = div(hud, 'match-hud hidden');
    const board = div(this.root, 'scoreboard');
    board.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.toggleTable();
    });
    const row = div(board, 'sb-row');
    this.usPips = div(row, 'sb-pips us');
    this.usScore = div(row, 'sb-score us', '0');
    this.timer = div(row, 'sb-timer', '0:00');
    this.themScore = div(row, 'sb-score them', '0');
    this.themPips = div(row, 'sb-pips them');
    this.roundLine = div(board, 'sb-round');
    this.feed = div(this.root, 'killfeed');
    this.banner = div(this.root, 'round-banner hidden');
    this.bannerTitle = div(this.banner, 'rb-title');
    this.bannerSub = div(this.banner, 'rb-sub');

    // 5킬 에이스 배너 (상단 중앙 "에이스" + 하단 주인공 이름)
    this.aceBanner = div(this.root, 'ace-banner hidden');
    const acePlate = div(this.aceBanner, 'ace-plate');
    const aceBg = div(acePlate, 'ace-emblem');
    aceBg.innerHTML = ACE_EMBLEM_SVG;
    div(acePlate, 'ace-title', '에이스');
    const aceSubWrap = div(this.aceBanner, 'ace-hero-bar');
    this.aceHero = div(aceSubWrap, 'ace-hero-name');

    this.progress = div(this.root, 'bomb-progress hidden');
    this.progressLabel = div(this.progress, 'bp-label');
    this.progressFill = div(div(this.progress, 'bp-bar'), 'bp-fill');

    this.result = div(hud, 'match-result hidden');
    this.resultTitle = div(this.result, 'mr-title');
    this.resultSub = div(this.result, 'mr-sub');
    this.resultMvp = div(this.result, 'mr-mvp');
    this.resultTable = div(this.result, 'score-table');
    const btns = div(this.result, 'mr-buttons');
    const retry = div(btns, 'mr-btn', '다시 하기');
    const menu = div(btns, 'mr-btn', '메뉴로');
    this.retryBtn = retry;
    this.menuBtn = menu;
    retry.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      onRetry();
    });
    menu.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      onMenu();
    });

    this.tablePanel = div(hud, 'score-panel hidden');
    div(this.tablePanel, 'sp-title', '점수판 · 눌러서 닫기');
    this.tableBody = div(this.tablePanel, 'score-table');
    this.tablePanel.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.toggleTable(false);
    });
  }

  /** 경기 중 점수판이 읽을 기록 */
  setTableSource(src: () => { list: readonly FighterStats[]; myId: number }): void {
    this.tableSource = src;
  }

  get tableOpen(): boolean {
    return !this.tablePanel.classList.contains('hidden');
  }

  toggleTable(open = !this.tableOpen): void {
    this.tablePanel.classList.toggle('hidden', !open);
    if (open) this.refreshTable();
  }

  /** 열려 있으면 다시 그린다(킬이 날 때) */
  refreshTable(): void {
    if (!this.tableOpen || !this.tableSource) return;
    const { list, myId } = this.tableSource();
    renderScoreTable(this.tableBody, list, myId, null);
  }

  /** 온라인 경기면 결과 버튼을 '로비로'·'온라인 나가기'로 바꾼다 */
  setOnline(on: boolean): void {
    this.retryBtn.textContent = on ? '로비로' : '다시 하기';
    this.menuBtn.textContent = on ? '온라인 나가기' : '메뉴로';
  }

  setVisible(on: boolean): void {
    this.root.classList.toggle('hidden', !on);
    if (!on) {
      this.toggleTable(false);
      this.result.classList.add('hidden');
      this.banner.classList.add('hidden');
      this.aceBanner.classList.add('hidden');
      this.aceLeft = 0;
      for (const f of this.feedItems) f.el.remove();
      this.feedItems = [];
    }
  }

  private pips(el: HTMLDivElement, alive: number, total: number): void {
    if (el.childElementCount !== total) {
      el.textContent = '';
      for (let i = 0; i < total; i++) div(el, 'pip');
    }
    Array.from(el.children).forEach((c, i) => c.classList.toggle('dead', i >= alive));
  }

  update(st: MatchState, dt: number): void {
    setText(this.usScore, String(st.score.us));
    setText(this.themScore, String(st.score.them));
    const planted = st.phase === 'planted';
    this.timer.classList.toggle('planted', planted);
    this.timer.classList.toggle('buy', st.phase === 'buy');
    if (st.mode === 'tdm') {
      setText(this.timer, clock(st.phaseLeft));
      setText(this.roundLine, `팀 데스매치 · 먼저 ${TDM.killTarget}킬`);
      setText(this.usPips, '');
      setText(this.themPips, '');
    } else {
      setText(this.timer, planted ? `폭탄 ${clock(st.phaseLeft)}` : st.phase === 'buy' ? `구매 ${clock(st.phaseLeft)}` : clock(st.phaseLeft));
      const side = st.side === 'attack' ? '공격' : '수비';
      const bomb = st.bomb.status === 'carried' ? ' · 폭탄 소지' : st.bomb.status === 'dropped' ? ' · 폭탄 떨어짐' : '';
      setText(this.roundLine, `라운드 ${st.round} · ${side}${bomb}`);
      this.pips(this.usPips, aliveCount(st, 'us'), teamCount(st, 'us'));
      this.pips(this.themPips, aliveCount(st, 'them'), teamCount(st, 'them'));
    }

    for (const f of [...this.feedItems]) {
      f.left -= dt;
      f.el.style.opacity = String(Math.min(1, f.left));
      if (f.left <= 0) {
        f.el.remove();
        this.feedItems.splice(this.feedItems.indexOf(f), 1);
      }
    }
    if (this.bannerLeft > 0) {
      this.bannerLeft -= dt;
      if (this.bannerLeft <= 0) this.banner.classList.add('hidden');
    }
    if (this.aceLeft > 0) {
      this.aceLeft -= dt;
      if (this.aceLeft <= 0) this.aceBanner.classList.add('hidden');
    }
  }

  /** 발로란트 스타일 우측 상단 킬로그 추가 */
  kill(e: KillEntry): void {
    const polarity = killFeedPolarity(e);
    const selfKill = e.killer === '나' && e.killerTeam === 'us';
    const item = div(this.feed, `kf-item kf-${polarity}${selfKill ? ' kf-self' : ''}`);

    // 좌측: 킬러 영역
    const leftSide = div(item, 'kf-side kf-left');
    if (e.killer && e.killer !== e.victim) {
      div(leftSide, 'kf-name', e.killer);
    }

    // 중앙: 무기 미니 이미지 + 헤드샷 스코프 표식
    const mid = div(item, 'kf-mid');
    if (e.weapon in WEAPONS) {
      const wId = e.weapon as WeaponId;
      const photoUrl = renderWeaponPhoto(wId, 'default', 160, 64);
      if (photoUrl) {
        const img = document.createElement('img');
        img.className = 'kf-weapon-img';
        img.src = photoUrl;
        img.alt = WEAPONS[wId].name;
        img.draggable = false;
        mid.appendChild(img);
      } else {
        div(mid, 'kf-weapon-fallback', WEAPONS[wId].name);
      }
    } else {
      const cause = e.weapon as DeathCause;
      const icon = div(mid, 'kf-cause-icon');
      icon.innerHTML = CAUSE_ICON_SVG[cause] ?? '';
      icon.title = CAUSE_NAME[cause] ?? '';
    }

    if (e.head) {
      const scope = div(mid, 'kf-head-scope');
      scope.innerHTML = HEADSHOT_SCOPE_SVG;
    }

    // 우측: 피해자 영역
    const rightSide = div(item, 'kf-side kf-right');
    div(rightSide, 'kf-name', e.victim);

    this.feedItems.push({ el: item, left: FEED_LIFE });
    while (this.feedItems.length > FEED_MAX) this.feedItems.shift()?.el.remove();
  }

  /** 5킬 달성 시 화면 상단 중앙에 "에이스" 배너와 주인공 이름을 출력한다 */
  showAce(heroName: string, seconds = ACE_DURATION): void {
    this.aceHero.textContent = heroName;
    this.aceBanner.classList.remove('hidden', 'anim');
    // 애니메이션 재트리거
    void this.aceBanner.offsetWidth;
    this.aceBanner.classList.add('anim');
    this.aceLeft = seconds;
  }

  showBanner(title: string, sub: string, kind: 'win' | 'lose' | 'info', seconds: number): void {
    this.bannerTitle.textContent = title;
    this.bannerSub.textContent = sub;
    this.banner.className = `round-banner ${kind}`;
    this.bannerLeft = seconds;
  }

  /** 설치·해체 진행(0~1). null이면 숨긴다 */
  setProgress(label: string | null, frac: number): void {
    this.progress.classList.toggle('hidden', label === null);
    if (label === null) return;
    this.progressLabel.textContent = label;
    this.progressFill.style.width = `${Math.min(100, frac * 100).toFixed(1)}%`;
  }

  showResult(title: string, sub: string, win: boolean | null, stats?: { list: readonly FighterStats[]; myId: number; mvp: number | null }): void {
    this.toggleTable(false);
    this.resultTitle.textContent = title;
    this.resultSub.textContent = sub;
    if (stats) {
      renderScoreTable(this.resultTable, stats.list, stats.myId, stats.mvp);
      this.resultMvp.textContent = mvpLine(stats.list, stats.mvp, stats.myId);
    } else {
      this.resultTable.replaceChildren();
      this.resultMvp.textContent = '';
    }
    this.result.className = `match-result ${win === null ? '' : win ? 'win' : 'lose'}`;
  }

  hideResult(): void {
    this.result.classList.add('hidden');
  }
}
