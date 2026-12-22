/** 시작 메뉴 / 로비(D2-4, K-1, J-2): 발로란트 스타일 좌측 메뉴(플레이·사용자 설정·컬렉션) + 플레이 가로 모드 선택 패널 */
import { GAME_VERSION } from '../config';
import { BOT_SKILL, DIFFICULTY_ORDER, type BotDifficulty } from '../data/bots';
import { DEFAULT_MAP_ID, MAP_INFO, isMatchMapId, mapAllowsMode, mapForMode, type MatchMapId } from '../data/maps/index';
import { TEAM_SIZE } from '../data/match';
import { EMBLEM_SVG } from './boot-screen';
import { canFullscreen, isFullscreen, onFullscreenChange, toggleFullscreen } from './fullscreen';
import { ICON } from './icons';

export type MenuChoice = 'practice' | 'bomb-attack' | 'bomb-defend' | 'tdm' | 'online' | 'ranked';
type PlayModeChoice = Exclude<MenuChoice, 'online' | 'ranked'>;

export interface MenuOptions {
  teamSize: number;
  difficulty: BotDifficulty;
  /** 경기 맵(§G-1-2 G2-5) */
  map: MatchMapId;
}

interface PlayModeItem {
  id: PlayModeChoice;
  title: string;
  en: string;
  sub: string;
  hasMatchOpts: boolean;
}

const PLAY_MODES: readonly PlayModeItem[] = [
  { id: 'bomb-attack', title: '폭파 — 공격', en: 'ATTACK', sub: '폭탄 설치 · 13선승', hasMatchOpts: true },
  { id: 'bomb-defend', title: '폭파 — 수비', en: 'DEFEND', sub: '지점 수비·해체 · 13선승', hasMatchOpts: true },
  { id: 'tdm', title: '팀 데스매치', en: 'DEATHMATCH', sub: '리스폰 교전 · 먼저 50킬', hasMatchOpts: true },
  { id: 'practice', title: '연습장', en: 'RANGE', sub: '사격장 · 무기 및 감도 시험', hasMatchOpts: false },
];

const STORE_KEY = 'cs.menu';

function load(): MenuOptions {
  const fallback: MenuOptions = { teamSize: 5, difficulty: 'normal', map: DEFAULT_MAP_ID };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return fallback;
    const v = JSON.parse(raw) as Partial<MenuOptions>;
    const size = Math.round(Number(v.teamSize));
    return {
      // 양 팀 인원만 같으면 된다(1대1~5대5, 명세 A-1)
      teamSize: size >= 1 && size <= TEAM_SIZE ? size : fallback.teamSize,
      difficulty: DIFFICULTY_ORDER.includes(v.difficulty as BotDifficulty) ? (v.difficulty as BotDifficulty) : fallback.difficulty,
      map: isMatchMapId(v.map) ? v.map : fallback.map,
    };
  } catch {
    return fallback;
  }
}

export class Menu {
  private root: HTMLDivElement;
  readonly headerRightSlot: HTMLDivElement;
  /** 설정 화면 열기(§F-2 F2-2) */
  readonly settingsButton: HTMLDivElement;
  /** 컬렉션(총기 저장 창고 · 스킨) 화면 열기 */
  readonly armoryButton: HTMLDivElement;
  /** 독립 친구 창 열기 */
  readonly friendsButton: HTMLDivElement;
  private readonly friendsBadge: HTMLSpanElement;
  private onPick: (c: MenuChoice, o: MenuOptions) => void = () => undefined;
  private readonly accountName: HTMLSpanElement;
  /** 내 프로필 사진(§J-7, main이 칠한다) */
  readonly accountAvatar: HTMLDivElement;
  /** 로그아웃을 누르면 */
  onLogout: () => void = () => undefined;
  readonly options: MenuOptions = load();
  private mapTag!: HTMLSpanElement;
  private readonly playPanel: HTMLDivElement;
  private readonly playDetail: HTMLDivElement;
  private readonly playModeTitle: HTMLDivElement;
  private readonly playModeSub: HTMLDivElement;
  private readonly playOptsBox: HTMLDivElement;
  private readonly playPracticeNote: HTMLDivElement;
  private readonly playModeCards = new Map<PlayModeChoice, HTMLDivElement>();
  private selectedPlayMode: PlayModeChoice = 'bomb-attack';

  constructor(title: string) {
    this.root = document.createElement('div');
    this.root.id = 'menu';
    this.root.className = 'hidden';

    // 좌측 그라데이션 패널(중앙·우측은 3D 배경을 시원하게 열어 둔다)
    const rail = document.createElement('div');
    rail.className = 'lobby-rail';

    // 상단 브랜드
    const brand = document.createElement('div');
    brand.className = 'lobby-brand';
    const logo = document.createElement('div');
    logo.className = 'lobby-emblem';
    logo.innerHTML = EMBLEM_SVG;
    const t = document.createElement('div');
    t.className = 'menu-title';
    t.textContent = title;
    brand.append(logo, t);

    // 좌측 수직 핵심 메뉴: 플레이 · 사용자 설정 · 컬렉션
    const list = document.createElement('nav');
    list.className = 'menu-list';

    const makeNavItem = (label: string, sub: string, primary: boolean, onClick: () => void): HTMLDivElement => {
      const b = document.createElement('div');
      b.className = primary ? 'menu-item primary' : 'menu-item';
      const mark = document.createElement('span');
      mark.className = 'mi-diamond';
      const text = document.createElement('div');
      text.className = 'mi-text';
      const a = document.createElement('div');
      a.className = 'mi-title';
      a.textContent = label;
      const s = document.createElement('div');
      s.className = 'mi-sub';
      s.textContent = sub;
      text.append(a, s);
      b.append(mark, text);
      b.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        onClick();
      });
      list.appendChild(b);
      return b;
    };

    const playBtn = makeNavItem('플레이', '폭파 · 팀 데스매치 · 연습장', true, () => {
      this.openPlayPanel();
    });
    playBtn.dataset.action = 'play';

    const rankedBtn = makeNavItem('랭크전', '자동 매칭 · 1대1~5대5', false, () => {
      this.closePlayPanel();
      this.hide();
      this.onPick('ranked', { ...this.options });
    });
    rankedBtn.dataset.choice = 'ranked';

    const customBtn = makeNavItem('사용자 설정', '온라인 · 친구 초대 · 1대1~5대5', false, () => {
      this.closePlayPanel();
      this.hide();
      this.onPick('online', { ...this.options });
    });
    customBtn.dataset.choice = 'online';

    this.armoryButton = makeNavItem('컬렉션', '총기 저장 창고 · 스킨 장착', false, () => {
      // main.ts에서 컬렉션(ArmoryScreen) 열기 리스너를 연결한다
    });
    this.armoryButton.dataset.action = 'collection';

    // 하단 설정 + 전체화면 버튼
    const footerActions = document.createElement('div');
    footerActions.className = 'menu-footer-actions';
    this.settingsButton = document.createElement('div');
    this.settingsButton.className = 'menu-settings';
    this.settingsButton.innerHTML = `${ICON.gear}<span>설정</span>`;
    footerActions.append(this.settingsButton);

    if (canFullscreen()) {
      const fsBtn = document.createElement('div');
      fsBtn.className = 'menu-settings menu-fullscreen';
      const syncMenuFs = (full: boolean): void => {
        fsBtn.innerHTML = `${full ? ICON.fullscreenExit : ICON.fullscreenEnter}<span>${full ? '창 모드' : '전체화면'}</span>`;
        fsBtn.classList.toggle('on', full);
      };
      syncMenuFs(isFullscreen());
      onFullscreenChange(syncMenuFs);
      fsBtn.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        toggleFullscreen();
      });
      footerActions.append(fsBtn);
    }

    rail.append(brand, list, footerActions);

    // 우측 상단 미니멀 상태 태그 + 친구 버튼 + 계정
    this.headerRightSlot = document.createElement('div');
    this.headerRightSlot.className = 'lobby-corner-meta';
    this.headerRightSlot.innerHTML = `
      <span class="lobby-map-tag"></span>
      <span class="lobby-ver-tag">v${GAME_VERSION}</span>
    `;
    this.mapTag = this.headerRightSlot.querySelector('.lobby-map-tag')!;
    this.mapTag.textContent = MAP_INFO[this.options.map].name;

    // 독립 친구 창 열기 버튼
    this.friendsButton = document.createElement('div');
    this.friendsButton.className = 'lobby-friends-btn';
    const fLabel = document.createElement('span');
    fLabel.textContent = '친구';
    this.friendsBadge = document.createElement('span');
    this.friendsBadge.className = 'lobby-friends-badge hidden';
    this.friendsButton.append(fLabel, this.friendsBadge);

    // 로그인한 계정
    const account = document.createElement('div');
    account.className = 'lobby-account';
    this.accountName = document.createElement('span');
    this.accountName.className = 'lobby-account-name';
    const out = document.createElement('div');
    out.className = 'lobby-logout';
    out.textContent = '로그아웃';
    out.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.onLogout();
    });
    this.accountAvatar = document.createElement('div');
    this.accountAvatar.className = 'avatar lobby-account-av';
    account.append(this.accountAvatar, this.accountName, out);
    this.headerRightSlot.prepend(this.friendsButton, account);

    // ── 플레이 모드 선택 오버레이 패널 (가로 4모드 + 내부 맵·난이도 선택)
    this.playPanel = document.createElement('div');
    this.playPanel.className = 'play-panel hidden';
    this.playPanel.addEventListener('pointerup', (e) => {
      if (e.target === this.playPanel) this.closePlayPanel();
    });

    const sheet = document.createElement('div');
    sheet.className = 'play-sheet';

    const head = document.createElement('div');
    head.className = 'play-head';
    const back = document.createElement('div');
    back.className = 'play-back';
    back.textContent = '← 뒤로';
    back.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.closePlayPanel();
    });
    const headTitle = document.createElement('div');
    headTitle.className = 'play-head-title';
    headTitle.innerHTML = `<span class="ph-main">플레이</span><span class="ph-en">SELECT MODE</span>`;
    head.append(back, headTitle);

    // 가로 4개 모드 탭
    const modeRow = document.createElement('div');
    modeRow.className = 'play-mode-row';
    for (const m of PLAY_MODES) {
      const card = document.createElement('div');
      card.className = 'play-mode-card';
      card.dataset.choice = m.id;
      card.innerHTML = `
        <div class="pm-en">${m.en}</div>
        <div class="pm-title">${m.title}</div>
        <div class="pm-sub">${m.sub}</div>
      `;
      card.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.selectPlayMode(m.id);
      });
      this.playModeCards.set(m.id, card);
      modeRow.appendChild(card);
    }

    // 선택한 모드 내부 설정(맵 · 난이도 + 시작 버튼)
    this.playDetail = document.createElement('div');
    this.playDetail.className = 'play-detail';

    const detailHead = document.createElement('div');
    detailHead.className = 'play-detail-head';
    this.playModeTitle = document.createElement('div');
    this.playModeTitle.className = 'pd-title';
    this.playModeSub = document.createElement('div');
    this.playModeSub.className = 'pd-sub';
    detailHead.append(this.playModeTitle, this.playModeSub);

    this.playOptsBox = document.createElement('div');
    this.playOptsBox.className = 'play-opts';
    this.row(
      this.playOptsBox,
      '맵 선택',
      'map',
      (Object.keys(MAP_INFO) as MatchMapId[]).map((m) => ({ value: m, label: MAP_INFO[m].name, sub: MAP_INFO[m].sub })),
      this.options.map,
      (v) => {
        this.options.map = v as MatchMapId;
        this.mapTag.textContent = MAP_INFO[this.options.map].name;
      },
    );
    this.row(
      this.playOptsBox,
      '인원',
      'size',
      Array.from({ length: TEAM_SIZE }, (_, i) => ({ value: String(i + 1), label: `${i + 1}대${i + 1}` })),
      String(this.options.teamSize),
      (v) => {
        this.options.teamSize = Number(v);
      },
    );
    this.row(
      this.playOptsBox,
      '봇 난이도',
      'difficulty',
      DIFFICULTY_ORDER.map((d) => ({ value: d, label: BOT_SKILL[d].name })),
      this.options.difficulty,
      (v) => {
        this.options.difficulty = v as BotDifficulty;
      },
    );

    this.playPracticeNote = document.createElement('div');
    this.playPracticeNote.className = 'play-practice-note hidden';
    this.playPracticeNote.textContent = '연습장에서는 모든 무기와 스킨, 감도·반동을 자유롭게 시험할 수 있습니다.';

    const footer = document.createElement('div');
    footer.className = 'play-footer';
    const startBtn = document.createElement('div');
    startBtn.className = 'play-start-btn';
    startBtn.textContent = '게임 시작';
    startBtn.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      const chosen = this.selectedPlayMode;
      this.closePlayPanel();
      this.hide();
      this.onPick(chosen, { ...this.options });
    });
    footer.appendChild(startBtn);

    this.playDetail.append(detailHead, this.playOptsBox, this.playPracticeNote, footer);
    sheet.append(head, modeRow, this.playDetail);
    this.playPanel.appendChild(sheet);

    this.selectPlayMode('bomb-attack');

    this.root.append(rail, this.headerRightSlot, this.playPanel);
    document.body.appendChild(this.root);
  }

  private openPlayPanel(): void {
    this.selectPlayMode(this.selectedPlayMode);
    this.playPanel.classList.remove('hidden');
  }

  private closePlayPanel(): void {
    this.playPanel.classList.add('hidden');
  }

  private selectPlayMode(id: PlayModeChoice): void {
    this.selectedPlayMode = id;
    for (const [k, el] of this.playModeCards) {
      el.classList.toggle('on', k === id);
    }
    const info = PLAY_MODES.find((m) => m.id === id) ?? PLAY_MODES[0]!;
    this.playModeTitle.textContent = info.title;
    this.playModeSub.textContent = info.sub;
    this.playOptsBox.classList.toggle('hidden', !info.hasMatchOpts);
    this.playPracticeNote.classList.toggle('hidden', info.hasMatchOpts);
    // 데스매치 전용 맵은 폭파 모드에서 숨기고, 골라져 있었으면 기본 맵으로 돌린다
    const mode = id === 'tdm' ? 'tdm' : 'bomb';
    this.options.map = mapForMode(this.options.map, mode);
    this.mapTag.textContent = MAP_INFO[this.options.map].name;
    for (const c of this.playOptsBox.querySelectorAll<HTMLDivElement>('.play-chip-group.map .play-chip')) {
      const m = c.dataset.map ?? '';
      c.classList.toggle('hidden', !mapAllowsMode(m, mode));
      c.classList.toggle('on', m === this.options.map);
    }
  }

  private row(
    parent: HTMLElement,
    label: string,
    key: string,
    items: { value: string; label: string; sub?: string }[],
    current: string,
    set: (v: string) => void,
  ): void {
    const row = document.createElement('div');
    row.className = 'play-opt-row';
    const l = document.createElement('div');
    l.className = 'play-opt-label';
    l.textContent = label;
    row.appendChild(l);
    const group = document.createElement('div');
    group.className = `play-chip-group ${key}`;
    const chips: HTMLDivElement[] = [];
    for (const it of items) {
      const c = document.createElement('div');
      c.className = 'menu-chip play-chip';
      c.dataset[key] = it.value;
      if (it.sub) {
        c.innerHTML = `<span class="pc-main">${it.label}</span><span class="pc-sub">${it.sub}</span>`;
      } else {
        c.textContent = it.label;
      }
      c.classList.toggle('on', it.value === current);
      c.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        set(it.value);
        for (const x of chips) x.classList.toggle('on', x === c);
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify(this.options));
        } catch {
          // 저장이 막힌 브라우저는 이번 실행에서만 기억한다
        }
      });
      chips.push(c);
      group.appendChild(c);
    }
    row.appendChild(group);
    parent.appendChild(row);
  }

  setAccount(nickname: string): void {
    this.accountName.textContent = nickname;
  }

  /** alertCount: 받은 초대 + 안 읽은 개인 채팅(§J-6) */
  setFriendBadge(onlineCount: number, alertCount: number): void {
    const show = onlineCount > 0 || alertCount > 0;
    this.friendsBadge.classList.toggle('hidden', !show);
    this.friendsBadge.classList.toggle('alert', alertCount > 0);
    this.friendsBadge.textContent = alertCount > 0 ? `+${alertCount}` : String(onlineCount);
  }

  show(onPick: (c: MenuChoice, o: MenuOptions) => void): void {
    this.onPick = onPick;
    this.closePlayPanel();
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.closePlayPanel();
    this.root.classList.add('hidden');
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden');
  }
}
