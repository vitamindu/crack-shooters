/** 경기 HUD(3·4단계): 점수판, 발로란트 스타일 킬로그(무기 이미지·헤드샷 스코프·팀별 색 반전), 에이스 배너, 라운드 배너, 설치·해체 진행, 경기 결과 화면. */
import { isPc } from './pc-controls';
import { TDM } from '../data/match';
import { WEAPONS, type WeaponId } from '../data/weapons';
import { aliveCount, teamCount, type KillEntry, type MatchState } from '../game/match';
import type { DeathCause } from '../game/player';
import { renderWeaponPhoto } from '../render/weapon-thumbnail';
import { setText } from './dom';
import { ICON } from './icons';
import type { FighterStats } from '../game/stats';
import type { RankChange } from '../net/protocol';
import { rankChangeLine } from './rank-badge';
import { agentFace } from './agent-face';
import { mvpLine, renderScoreTable, type AvatarFor } from './score-table';

const killPhoto = (id: WeaponId): string => renderWeaponPhoto(id, 'default', 160, 64);
const photoQueue = Object.keys(WEAPONS) as WeaponId[];

/** 킬로그 총 사진을 한 장 미리 찍는다. 찍을 것이 없었으면 false */
export function warmKillPhoto(): boolean {
  const id = photoQueue.pop();
  if (id) killPhoto(id);
  return id !== undefined;
}

const FEED_LIFE = 5.5;
const FEED_MAX = 5;
const ACE_DURATION = 4.2;

const CAUSE_NAME: Record<DeathCause, string> = { fall: '낙하', grenade: '수류탄', bomb: '폭탄', shot: '총격', left: '탈주', fire: '화염병', rift: '결투장' };

/** 헤드샷 스코프(조준경) 미니 표식 SVG */
const HEADSHOT_SCOPE_SVG = `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="헤드샷">
  <circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="2"/>
  <circle cx="12" cy="12" r="2.2" fill="currentColor"/>
  <path d="M12 1.5V6M12 18V22.5M1.5 12H6M18 12H22.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
</svg>`;

/** 불사 상태를 쓰러뜨린 표식(킬이 아니다): 고리 안에 불꽃 날개와 씨앗 */
const UNDYING_SVG = `<svg viewBox="0 0 28 28" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-label="불사">
  <circle cx="14" cy="14" r="12.4" fill="none" stroke="currentColor" stroke-width="2"/>
  <path d="M14 6.4C16.2 10.4 16.2 15 14 20.4C11.8 15 11.8 10.4 14 6.400Z"/>
  <path d="M12 20.600C8 19.6 5.4 15.6 6 9.400C7.2 11.2 8.6 12 10.2 12.800C10.2 16 10.8 18.4 12 20.600ZM16 20.600C20 19.6 22.6 15.6 22 9.400C20.8 11.2 19.4 12 17.8 12.800C17.8 16 17.2 18.4 16 20.600Z" opacity=".85"/>
</svg>`;

/** 관통 킬 표식: 총알이 지나간 자리에서 파편이 위아래로 갈라진다 */
const PENETRATION_SVG = `<svg viewBox="0 0 28 26" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-label="관통">
  <path d="M0 9.6H2V10.2H8.6C11.6 10.2 14 11.4 15.6 13C14 14.6 11.6 15.8 8.6 15.8H2V16.4H0Z"/>
  <path d="M5 1.2L13.8 4.4L13 0L20.2 4.6L24.6 0L27.4 10.4C18.6 9.4 10.4 6.4 5 1.2Z"/>
  <path d="M5 24.8L13.8 21.6L13 26L20.2 21.4L24.6 26L27.4 15.6C18.6 16.6 10.4 19.6 5 24.8Z"/>
</svg>`;

/** 폭탄·수류탄·낙하 등 비무기 킬 아이콘 SVG */
const CAUSE_ICON_SVG: Record<DeathCause, string> = {
  bomb: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="11" cy="14" r="6.5" fill="currentColor"/><path d="M15 8L18 5M19 3L21 5M16 4L18 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  grenade: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="7" y="8" width="10" height="12" rx="4" fill="currentColor"/><path d="M9 8V5H15V8M15 6H18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  fall: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 4V18M7 13L12 19L17 13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  shot: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="6" stroke="currentColor" stroke-width="2"/></svg>`,
  fire: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12.5 1.5C13 6 18.5 8.5 18.5 14.5A6.5 7 0 0 1 5.5 14.5C5.5 11.5 7 9.8 8 8C8.7 9.6 9.3 10.3 10 10.6C9.7 7 10.5 4 12.5 1.5Z" fill="currentColor"/></svg>`,
  rift: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 1.5L20 12L12 22.5L4 12Z" stroke="currentColor" stroke-width="2"/><path d="M12 6.5L15.5 12L12 17.5L8.5 12Z" fill="currentColor"/></svg>`,
  left: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 6L18 18M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`,
};

/** 에이스 배너 배경 전술 문양 SVG */
const ACE_EMBLEM_SVG = `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
  <polygon points="60,8 106,34 106,86 60,112 14,86 14,34" stroke="currentColor" stroke-width="2.5"/>
  <polygon points="60,22 93,41 93,79 60,98 27,79 27,41" stroke="currentColor" stroke-width="1.5"/>
  <path d="M60 2V16M60 104V118M2 60H16M104 60H118" stroke="currentColor" stroke-width="2"/>
</svg>`;

/** 발로란트 스타일 경기 종료(승리/패배) 전술 다이아몬드 문양 SVG */
const ENDING_EMBLEM_SVG = `<svg viewBox="0 0 220 220" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <polygon points="110,12 208,110 110,208 12,110" stroke="currentColor" stroke-width="2" opacity="0.55"/>
  <polygon points="110,34 186,110 110,186 34,110" stroke="currentColor" stroke-width="1.5" opacity="0.8"/>
  <polygon points="110,64 156,110 110,156 64,110" fill="currentColor" opacity="0.14" stroke="currentColor" stroke-width="1.8"/>
  <path d="M110 0V28M110 192V220M0 110H28M192 110H220" stroke="currentColor" stroke-width="2.2" opacity="0.85"/>
  <path d="M44 44L62 62M176 44L158 62M44 176L62 158M176 176L158 158" stroke="currentColor" stroke-width="1.6" opacity="0.5"/>
</svg>`;

export type EndingOutcome = 'win' | 'lose' | 'draw';

/** 킬로그 팀 색상 방향 판별 (아군 킬: 좌 민트·우 빨강 / 아군 피격: 좌 빨강·우 민트 / 기타: 중립) */
export type KillFeedPolarity = 'us-kill' | 'us-death' | 'world';

export function killFeedPolarity(e: Pick<KillEntry, 'killer' | 'victim' | 'killerTeam' | 'victimTeam'>): KillFeedPolarity {
  if (!e.killerTeam || e.killer === e.victim) return 'world';
  if (e.killerTeam === 'us') return 'us-kill';
  if (e.victimTeam === 'us') return 'us-death';
  return 'world';
}

/** 3킬 이상 연속 킬 로마 숫자 표기(III, IV, V, ...) */
export function romanStreak(n: number): string {
  if (n < 3) return '';
  const map: readonly (readonly [number, string])[] = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let rem = n;
  let out = '';
  for (const [v, sym] of map) {
    while (rem >= v) {
      out += sym;
      rem -= v;
    }
  }
  return out;
}

/** 킬로그 좌측 불타는 연속 킬 배지 SVG */
const STREAK_FLAME_SVG = `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M16 2C17.5 7 22 9.5 22 15.5C22 17 21.5 18.4 20.6 19.5C22.4 18.4 23.8 16.4 24.3 14C26.3 16.4 27 19.3 26.2 22.3C24.9 26.8 20.8 30 16 30C10.5 30 6 25.7 6 20.2C6 15.6 8.8 12.1 11.4 9.2C11.2 11.4 12.1 13.1 13.3 14C12.3 10.5 13.4 5.8 16 2Z" fill="currentColor"/>
</svg>`;

/** 5킬 에이스·연속 킬 판정기 (폭파: 라운드 내 킬 수, 팀 데스매치: 사망 전 연속 킬 수) */
export class AceTracker {
  private readonly counts = new Map<string, number>();

  reset(): void {
    this.counts.clear();
  }

  /** 킬을 기록하고 이번 킬의 누적 수(streak)와 5킬 에이스 달성 여부(isAce)를 반환한다 */
  record(e: Pick<KillEntry, 'killer' | 'victim' | 'killerTeam'>, mode: 'bomb' | 'tdm'): { streak: number; isAce: boolean } {
    if (mode === 'tdm') {
      this.counts.delete(e.victim);
    }
    if (!e.killerTeam || e.killer === e.victim) return { streak: 0, isAce: false };
    const streak = (this.counts.get(e.killer) ?? 0) + 1;
    this.counts.set(e.killer, streak);
    const isAce = mode === 'bomb' ? streak === 5 : streak > 0 && streak % 5 === 0;
    return { streak, isAce };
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
  private bannerSuppressed = false;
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
  private resultRank: HTMLDivElement;
  private resultTable: HTMLDivElement;
  /** 발로란트 스타일 슬로우 모션 경기 종료 시네마틱 오버레이 */
  private ending: HTMLDivElement;
  private endingWord: HTMLDivElement;
  private endingTitle: HTMLDivElement;
  private endingScore: HTMLDivElement;
  private onEndingSkip: (() => void) | null = null;
  /** 경기 중 점수판(오른쪽 위 점수표 버튼으로 연다, §J-5 J5-3) */
  private tablePanel: HTMLDivElement;
  private tableBody: HTMLDivElement;
  private tableSource: (() => { list: readonly FighterStats[]; myId: number }) | null = null;
  private retryBtn: HTMLDivElement;
  private menuBtn: HTMLDivElement;
  /** 데스매치 태어난 무적 남은 시간 */
  private shield: HTMLDivElement;

  constructor(hud: HTMLElement, onRetry: () => void, onMenu: () => void) {
    this.root = div(hud, 'match-hud hidden');
    const board = div(this.root, 'scoreboard');
    const tableBtn = div(this.root, 'score-btn');
    tableBtn.setAttribute('aria-label', '점수표');
    tableBtn.innerHTML = ICON.scores;
    tableBtn.addEventListener('pointerup', (e) => {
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
    this.shield = div(this.root, 'spawn-shield hidden');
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

    // 발로란트 스타일 경기 종료 엔딩 화면 (슬로우 모션 중 표시, 탭으로 결과표 스킵 가능)
    this.ending = div(hud, 'match-ending hidden');
    div(this.ending, 'me-bar me-bar-top');
    div(this.ending, 'me-bar me-bar-bot');
    const meCenter = div(this.ending, 'me-center');
    div(meCenter, 'me-beam');
    const meEmblem = div(meCenter, 'me-emblem');
    meEmblem.innerHTML = ENDING_EMBLEM_SVG;
    this.endingWord = div(meCenter, 'me-word');
    div(meCenter, 'me-rule');
    this.endingTitle = div(meCenter, 'me-title');
    this.endingScore = div(meCenter, 'me-score');
    this.ending.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.onEndingSkip?.();
    });

    this.result = div(hud, 'match-result hidden');
    this.resultTitle = div(this.result, 'mr-title');
    this.resultSub = div(this.result, 'mr-sub');
    this.resultMvp = div(this.result, 'mr-mvp');
    this.resultRank = div(this.result, 'mr-rank');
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
    this.tableTitle = div(this.tablePanel, 'sp-title');
    this.tableBody = div(this.tablePanel, 'score-table');
    this.tablePanel.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.toggleTable(false);
    });
  }

  private readonly tableTitle: HTMLDivElement;
  private avatarFor: AvatarFor | null = null;

  /** 결과 창이 떠 있는가 */
  get resultOpen(): boolean {
    return !this.result.classList.contains('hidden');
  }

  /** 점수판(경기 중·결과) 이름 앞의 요원 초상화 */
  setFaces(fn: AvatarFor | null): void {
    this.avatarFor = fn;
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
    this.tableTitle.textContent = isPc() ? '점수판' : '점수판 · 눌러서 닫기';
    if (open) this.refreshTable();
  }

  /** 열려 있으면 다시 그린다(킬이 날 때) */
  refreshTable(): void {
    if (!this.tableOpen || !this.tableSource) return;
    const { list, myId } = this.tableSource();
    renderScoreTable(this.tableBody, list, myId, null, this.avatarFor ?? undefined);
  }

  /** 온라인 경기면 결과 버튼을 '로비로'(자동 매칭은 '랭크전으로')·'온라인 나가기'로 바꾼다 */
  setOnline(on: boolean, matched = false): void {
    this.retryBtn.textContent = on ? (matched ? '랭크전으로' : '로비로') : '다시 하기';
    this.menuBtn.textContent = on ? '온라인 나가기' : '메뉴로';
  }

  setVisible(on: boolean): void {
    this.root.classList.toggle('hidden', !on);
    if (!on) {
      this.toggleTable(false);
      this.hideEnding();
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
    const inv = st.mode === 'tdm' && st.player.alive ? st.player.invulnerable : 0;
    const guard = st.player.alive ? st.player.shieldLeft : 0;
    this.shield.classList.toggle('hidden', inv <= 0 && guard <= 0);
    if (inv > 0) setText(this.shield, `무적 ${inv.toFixed(1)}초`);
    else if (guard > 0) setText(this.shield, `보호막 ${guard.toFixed(1)}초`);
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

  /** 발로란트 스타일 우측 상단 킬로그 추가 (streak >= 3이면 좌측에 III·IV·V 불타는 배지 표시) */
  kill(e: KillEntry, streak = 0): void {
    const polarity = killFeedPolarity(e);
    const selfKill = e.killer === '나' && e.killerTeam === 'us';
    const row = div(this.feed, `kf-row kf-row-${polarity}`);

    if (streak >= 3 && polarity !== 'world') {
      const badge = div(row, `kf-streak kf-streak-${polarity}`);
      const flame = div(badge, 'kf-flame');
      flame.innerHTML = STREAK_FLAME_SVG;
      div(badge, 'kf-streak-num', romanStreak(streak));
    }

    const item = div(row, `kf-item kf-${polarity}${selfKill ? ' kf-self' : ''}`);

    // 초상화: 위아래를 자른 눈매 띠를 이름 뒤에 연하게. 처치자는 오른쪽, 당한 쪽은 왼쪽을 봐서 마주 본다(§P P-6)
    // 좌측: 킬러 영역
    const leftSide = div(item, 'kf-side kf-left');
    if (e.killer && e.killer !== e.victim) {
      if (e.killerAgent) agentFace(e.killerAgent, 'us', 'kf-face', leftSide);
      div(leftSide, 'kf-name', e.killer);
    }

    // 처치자 쪽: 무기 실루엣 + 헤드샷 + 관통 표식(색 경계에 걸치지 않는다)
    const mid = div(leftSide, 'kf-mid');
    if (e.weapon in WEAPONS) {
      const wId = e.weapon as WeaponId;
      const photoUrl = killPhoto(wId);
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
    if (e.undying) {
      const u = div(mid, 'kf-undying');
      u.innerHTML = UNDYING_SVG;
      u.title = '불사';
    }
    if (e.pen) {
      const pen = div(mid, 'kf-pen');
      pen.innerHTML = PENETRATION_SVG;
    }

    // 우측: 피해자 영역
    const rightSide = div(item, 'kf-side kf-right');
    if (e.victimAgent) agentFace(e.victimAgent, 'them', 'kf-face', rightSide);
    div(rightSide, 'kf-name', e.victim);

    this.feedItems.push({ el: row, left: FEED_LIFE });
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

  /** 설정·상점 오버레이가 열려 있는 동안 라운드 안내 배너를 가린다 */
  setBannerSuppressed(suppressed: boolean): void {
    if (this.bannerSuppressed === suppressed) return;
    this.bannerSuppressed = suppressed;
    if (suppressed) this.banner.classList.add('hidden');
    else if (this.bannerLeft > 0) this.banner.classList.remove('hidden');
  }

  showBanner(title: string, sub: string, kind: 'win' | 'lose' | 'info', seconds: number): void {
    this.bannerTitle.textContent = title;
    this.bannerSub.textContent = sub;
    this.banner.className = `round-banner ${kind}${this.bannerSuppressed ? ' hidden' : ''}`;
    this.bannerLeft = seconds;
  }

  /** 설치·해체 진행(0~1). null이면 숨긴다 */
  setProgress(label: string | null, frac: number): void {
    this.progress.classList.toggle('hidden', label === null);
    if (label === null) return;
    this.progressLabel.textContent = label;
    this.progressFill.style.width = `${Math.min(100, frac * 100).toFixed(1)}%`;
  }

  /** 발로란트 스타일 슬로우 모션 경기 종료 화면을 표시한다 */
  showEnding(outcome: EndingOutcome, scoreText: string, onSkip?: () => void): void {
    this.toggleTable(false);
    this.banner.classList.add('hidden');
    this.bannerLeft = 0;
    this.onEndingSkip = onSkip ?? null;
    this.endingWord.textContent = outcome === 'win' ? 'VICTORY' : outcome === 'lose' ? 'DEFEAT' : 'DRAW';
    this.endingTitle.textContent = outcome === 'win' ? '승리' : outcome === 'lose' ? '패배' : '무승부';
    this.endingScore.textContent = scoreText;
    this.ending.className = `match-ending ${outcome}`;
    // CSS 애니메이션 재트리거
    void this.ending.offsetWidth;
    this.ending.classList.add('anim');
  }

  hideEnding(): void {
    this.onEndingSkip = null;
    this.ending.className = 'match-ending hidden';
  }

  showResult(title: string, sub: string, win: boolean | null, stats?: { list: readonly FighterStats[]; myId: number; mvp: number | null }): void {
    this.hideEnding();
    this.toggleTable(false);
    this.resultTitle.textContent = title;
    this.resultSub.textContent = sub;
    if (stats) {
      renderScoreTable(this.resultTable, stats.list, stats.myId, stats.mvp, this.avatarFor ?? undefined);
      this.resultMvp.textContent = mvpLine(stats.list, stats.mvp, stats.myId);
    } else {
      this.resultTable.replaceChildren();
      this.resultMvp.textContent = '';
    }
    this.result.className = `match-result ${win === null ? '' : win ? 'win' : 'lose'}`;
  }

  /** 랭크전 점수 변화(결과 화면의 MVP 아래). null이면 지운다 */
  setRankChange(c: RankChange | null): void {
    this.resultRank.replaceChildren(...(c ? [rankChangeLine(c)] : []));
  }

  hideResult(): void {
    this.hideEnding();
    this.result.classList.add('hidden');
  }
}
