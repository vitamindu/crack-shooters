/**
 * 온라인 화면(§J-2): 로그인·가입, 발로란트 스타일 사용자 설정 방 로비(5대5 슬롯·맵 프리뷰·모드),
 * 그리고 독립 친구 창(사용자 설정 방 우측 사이드바 + 메인 메뉴에서 단독 드로어 열기).
 */
import type { MatchMode } from '../game/match';
import { MAP_INFO, mapAllowsMode, matchMapById, type MatchMapId } from '../data/maps/index';
import type { NetClient, NetStatus } from '../net/client';
import {
  ERROR_TEXT, LOBBY_MAX, PRESENCE_TEXT, isValidNickname, isValidPassword, isValidUsername,
  type AccountState, type ChatChannel, type ChatMsg, type ClientRequest, type ErrorCode, type LobbyTeam, type MatchDetail, type MatchRecord, type ProfileInfo,
} from '../net/protocol';
import { ChatBook } from '../net/chat-book';
import { ChatBox } from './chat-box';
import { renderMatchDetail } from './match-detail';
import { rankOf } from '../game/rank';
import { rankBadge, rankEmblem, rankProgress, signed } from './rank-badge';
import { AvatarBook, avatarEl, bindAvatar, makeAvatar, pickImage } from './avatars';

function el<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}

/** 누르면 실행(터치·마우스 공통, 뒤 화면으로 새지 않게) */
function tap(e: HTMLElement, fn: () => void): void {
  e.addEventListener('pointerup', (ev) => {
    ev.stopPropagation();
    if (!e.classList.contains('off')) fn();
  });
}

const STATUS_TEXT: Record<NetStatus, string> = {
  idle: '',
  connecting: '서버에 연결 중… (서버가 잠들어 있으면 10초쯤 걸립니다)',
  open: '연결됨',
  closed: '연결이 끊겼습니다. 다시 연결하는 중…',
};

const MODE_NAME: Record<MatchMode, string> = { bomb: '폭파', tdm: '팀 데스매치' };
const MODE_DESC: Record<MatchMode, string> = {
  bomb: '공격·수비 교대 · 13선승 폭파전',
  tdm: '리스폰 교전 · 먼저 50킬 달성',
};

const TEAM_CAP = LOBBY_MAX / 2;

/** 맵 데이터로 전술 청사진 스타일 미니맵 프리뷰를 그린다 */
function drawMapPreview(canvas: HTMLCanvasElement, mapId: MatchMapId): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // 어두운 전술 배경 + 미세 격자
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0c1522');
  bg.addColorStop(1, '#111b2a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(236, 232, 225, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 24) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 24; y < h; y += 24) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  const map = matchMapById(mapId);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const b of map.boxes) {
    if (b.max[1] <= 0) continue;
    minX = Math.min(minX, b.min[0]); maxX = Math.max(maxX, b.max[0]);
    minZ = Math.min(minZ, b.min[2]); maxZ = Math.max(maxZ, b.max[2]);
  }
  const pad = 16;
  const scale = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxZ - minZ));
  const ox = (w - (maxX - minX) * scale) / 2;
  const oz = (h - (maxZ - minZ) * scale) / 2;
  const px = (x: number): number => ox + (x - minX) * scale;
  const pz = (z: number): number => oz + (z - minZ) * scale;

  // 바닥 영역
  ctx.fillStyle = 'rgba(236, 232, 225, 0.08)';
  ctx.fillRect(px(minX), pz(minZ), (maxX - minX) * scale, (maxZ - minZ) * scale);

  // 건물·엄폐물 박스
  const sorted = [...map.boxes].filter((b) => b.max[1] > 0).sort((a, b) => a.max[1] - b.max[1]);
  for (const b of sorted) {
    const isRoof = b.min[1] >= 4 && b.mat !== 'crate' && (b.max[0] - b.min[0]) >= 2 && (b.max[2] - b.min[2]) >= 2;
    if (isRoof) continue;
    const x = px(b.min[0]);
    const z = pz(b.min[2]);
    const bw = Math.max(1.5, (b.max[0] - b.min[0]) * scale);
    const bh = Math.max(1.5, (b.max[2] - b.min[2]) * scale);
    if (b.mat === 'crate') ctx.fillStyle = 'rgba(217, 152, 74, 0.72)';
    else if (b.mat === 'shadeCoral') ctx.fillStyle = 'rgba(184, 109, 104, 0.78)';
    else if (b.mat === 'shadeSage') ctx.fillStyle = 'rgba(84, 122, 107, 0.8)';
    else if (b.mat === 'shadeTower') ctx.fillStyle = 'rgba(130, 149, 168, 0.82)';
    else if (b.mat === 'water') ctx.fillStyle = 'rgba(47, 143, 176, 0.55)';
    else if (b.mat === 'lava') ctx.fillStyle = 'rgba(255, 106, 26, 0.8)';
    else if (b.mat === 'gold') ctx.fillStyle = 'rgba(224, 178, 58, 0.85)';
    else if (b.max[1] <= 3.5) ctx.fillStyle = 'rgba(98, 148, 174, 0.75)';
    else ctx.fillStyle = 'rgba(46, 62, 82, 0.92)';
    ctx.fillRect(x, z, bw, bh);
  }

  // 지점 하이라이트(고지대 바닥 위에도 보이도록 박스 뒤에 그린다)
  for (const s of map.match?.sites ?? []) {
    const sx = px(s.zone.min[0]);
    const sz = pz(s.zone.min[2]);
    const sw = (s.zone.max[0] - s.zone.min[0]) * scale;
    const sh = (s.zone.max[2] - s.zone.min[2]) * scale;
    ctx.fillStyle = 'rgba(255, 70, 85, 0.28)';
    ctx.fillRect(sx, sz, sw, sh);
    ctx.strokeStyle = 'rgba(255, 110, 122, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(sx, sz, sw, sh);
  }

  // 지점 글자
  ctx.font = '700 13px "Rajdhani", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ff9aa3';
  for (const s of map.match?.sites ?? []) {
    ctx.fillText(s.id, px((s.zone.min[0] + s.zone.max[0]) / 2), pz((s.zone.min[2] + s.zone.max[2]) / 2));
  }

  // 스폰 점
  for (const sp of map.match?.spawns.attack ?? []) {
    ctx.fillStyle = '#3d8bff';
    ctx.beginPath(); ctx.arc(px(sp.pos[0]), pz(sp.pos[2]), 2.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const sp of map.match?.spawns.defend ?? []) {
    ctx.fillStyle = '#ff5a4a';
    ctx.beginPath(); ctx.arc(px(sp.pos[0]), pz(sp.pos[2]), 2.5, 0, Math.PI * 2); ctx.fill();
  }
}

export interface OnlineCallbacks {
  onBack: () => void;
  /** 메인 메뉴에서 독립 친구 창을 닫았을 때 */
  onCloseFriends?: () => void;
  /** 로비에서 랭크전 자동 매칭 화면으로(일행 그대로) */
  onRanked?: () => void;
  /** 독립 친구 창에서 초대를 수락해 사용자 설정 방으로 전환할 때 */
  onEnterLobby?: () => void;
}

export class OnlineScreen {
  private readonly root: HTMLDivElement;
  private readonly statusEl: HTMLDivElement;
  private readonly logoutBtn: HTMLDivElement;
  private readonly backBtn: HTMLDivElement;
  private readonly titleEl: HTMLDivElement;
  private readonly friendsToggleBtn: HTMLDivElement;
  private readonly friendsToggleBadge: HTMLSpanElement;
  /** 게임 시작 전 로그인 화면(이때는 메뉴로 돌아갈 수 없다) */
  private gate = false;
  /** 저장된 로그인으로 자동 로그인을 확인하는 중 */
  private checking = false;
  private loggedIn = false;
  /** 메인 메뉴에서 친구 창만 독립 드로어로 연 상태 */
  private friendsOnly = false;
  /** 사용자 설정 방 안에서 우측 친구 창 표시 여부 */
  private friendsOpen = true;
  private readonly loginBox: HTMLDivElement;
  private readonly mainBox: HTMLDivElement;
  private readonly err: HTMLDivElement;
  private signup = false;
  private readonly inUser: HTMLInputElement;
  private readonly inPass: HTMLInputElement;
  private readonly inNick: HTMLInputElement;
  private readonly nickRow: HTMLDivElement;
  private readonly tabLogin: HTMLDivElement;
  private readonly tabSignup: HTMLDivElement;
  private readonly submit: HTMLDivElement;
  private readonly me: HTMLDivElement;
  private readonly meAvatar: HTMLDivElement;
  private readonly dmAvatar: HTMLDivElement;
  /** 프로필 사진 캐시(§J-7). 메뉴·점수판도 같이 쓴다 */
  readonly avatars: AvatarBook;
  /** 전적 창(§J-5 J5-6) */
  private readonly profileBox: HTMLDivElement;
  private readonly friendsCol: HTMLDivElement;
  private readonly friendsCount: HTMLSpanElement;
  private readonly friendInput: HTMLInputElement;
  private readonly invitesBox: HTMLDivElement;
  private readonly friendsBox: HTMLDivElement;
  private readonly lobbyTitle: HTMLDivElement;
  private readonly mapCanvas: HTMLCanvasElement;
  private readonly mapNameEl: HTMLDivElement;
  private readonly mapSubEl: HTMLDivElement;
  private readonly modeDescEl: HTMLDivElement;
  private readonly modeRow: HTMLDivElement;
  private readonly mapRow: HTMLDivElement;
  private readonly teamACount: HTMLSpanElement;
  private readonly teamBCount: HTMLSpanElement;
  private readonly teamA: HTMLDivElement;
  private readonly teamB: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  private readonly shuffleBtn: HTMLDivElement;
  private readonly kindRow: HTMLDivElement;
  private readonly queueBtn: HTMLDivElement;
  private readonly startBtn: HTMLDivElement;
  private readonly leaveBtn: HTMLDivElement;
  private readonly cb: OnlineCallbacks;
  private state: AccountState | null = null;
  private busy = false;
  private confirmRemove: string | null = null;
  private drawnMap: MatchMapId | null = null;
  /** 채팅(§J-6): 개인·로비 채팅 보관 */
  private readonly book = new ChatBook();
  private readonly lobbyChat: ChatBox;
  private readonly dmPanel: HTMLDivElement;
  private readonly dmTitle: HTMLDivElement;
  private readonly dmStatus: HTMLDivElement;
  private readonly dmBox: ChatBox;
  /** 열어 둔 개인 채팅 상대 */
  private dmWith: string | null = null;
  private lobbyId: number | null = null;

  constructor(private readonly net: NetClient, cb: OnlineCallbacks | (() => void)) {
    this.cb = typeof cb === 'function' ? { onBack: cb } : cb;
    this.avatars = new AvatarBook(async (nickname) => {
      const r = await this.net.request({ t: 'avatarGet', nickname });
      return r.ok && r.avatar ? r.avatar : null;
    });
    this.root = el(document.body, 'div', 'hidden');
    this.root.id = 'online';

    // 독립 친구 창 모드에서 배경(왼쪽 빈 영역)을 누르면 닫힌다
    this.root.addEventListener('pointerup', (ev) => {
      if (this.friendsOnly && ev.target === this.root) this.closeFriendsDrawer();
    });

    // ── 상단 전술 헤더 바
    const top = el(this.root, 'div', 'on-top');
    this.backBtn = el(top, 'div', 'on-btn on-back', '← 메뉴');
    tap(this.backBtn, () => this.cb.onBack());
    const titleWrap = el(top, 'div', 'on-title-wrap');
    this.titleEl = el(titleWrap, 'div', 'on-title', '사용자 설정 게임');
    el(titleWrap, 'div', 'on-subtitle', 'CUSTOM MATCH');
    this.statusEl = el(top, 'div', 'on-status');

    this.friendsToggleBtn = el(top, 'div', 'on-btn on-friends-toggle');
    el(this.friendsToggleBtn, 'span', '', '친구');
    this.friendsToggleBadge = el(this.friendsToggleBtn, 'span', 'on-badge', '0');
    tap(this.friendsToggleBtn, () => {
      this.friendsOpen = !this.friendsOpen;
      this.layout();
    });

    this.logoutBtn = el(top, 'div', 'on-btn on-logout', '로그아웃');
    tap(this.logoutBtn, () => this.net.logout());

    // ── 로그인·가입
    this.loginBox = el(this.root, 'div', 'on-login');
    const loginHead = el(this.loginBox, 'div', 'on-login-head');
    el(loginHead, 'div', 'on-login-brand', 'CRACK SHOOTERS');
    el(loginHead, 'div', 'on-login-sub', '계정으로 접속해 전적과 친구를 동기화합니다');
    const tabs = el(this.loginBox, 'div', 'on-tabs');
    this.tabLogin = el(tabs, 'div', 'on-tab on', '로그인');
    this.tabSignup = el(tabs, 'div', 'on-tab', '가입');
    tap(this.tabLogin, () => this.setSignup(false));
    tap(this.tabSignup, () => this.setSignup(true));
    const field = (label: string, type: string, auto: AutoFill): [HTMLDivElement, HTMLInputElement] => {
      const row = el(this.loginBox, 'div', 'on-field');
      el(row, 'label', '', label);
      const input = el(row, 'input');
      input.type = type;
      input.autocomplete = auto;
      input.spellcheck = false;
      input.autocapitalize = 'off';
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') void this.doLogin();
      });
      return [row, input];
    };
    [, this.inUser] = field('아이디', 'text', 'username');
    this.inUser.name = 'username';
    [, this.inPass] = field('비밀번호', 'password', 'current-password');
    this.inPass.name = 'password';
    [this.nickRow, this.inNick] = field('닉네임', 'text', 'off');
    this.inNick.name = 'nickname';
    this.submit = el(this.loginBox, 'div', 'on-btn on-primary on-login-submit', '로그인');
    tap(this.submit, () => void this.doLogin());
    el(this.loginBox, 'div', 'on-note', '아이디 3~12자, 비밀번호 6자 이상, 닉네임 2~10자(화면에 보이는 이름). 이메일은 받지 않습니다.');
    this.err = el(this.root, 'div', 'on-err');
    this.setSignup(false);

    // ── 로그인 뒤: 발로란트 스타일 사용자 설정 방 (좌) + 독립 친구 창 (우)
    this.mainBox = el(this.root, 'div', 'on-main');

    // 좌측/중앙: 사용자 설정 방 스테이지
    const lobby = el(this.mainBox, 'div', 'on-col on-lobby');
    const lobbyBar = el(lobby, 'div', 'on-lobby-bar');
    this.lobbyTitle = el(lobbyBar, 'div', 'on-h', '내 로비 · 1/10');
    const barActions = el(lobbyBar, 'div', 'on-bar-actions');
    // 일반전·랭크전(방장, §O O-14)과 자동 매칭 화면
    this.kindRow = el(barActions, 'div', 'on-kind');
    for (const [id, name] of [['normal', '일반전'], ['ranked', '랭크전']] as const) {
      const c = el(this.kindRow, 'div', 'menu-chip', name);
      c.dataset.kind = id;
      tap(c, () => void this.req({ t: 'lobbyRanked', on: id === 'ranked' }));
    }
    this.queueBtn = el(barActions, 'div', 'on-btn on-ghost', '자동 매칭');
    tap(this.queueBtn, () => this.cb.onRanked?.());
    this.shuffleBtn = el(barActions, 'div', 'on-btn on-ghost', '무작위 섞기');
    tap(this.shuffleBtn, () => void this.req({ t: 'lobbyShuffle' }));
    this.leaveBtn = el(barActions, 'div', 'on-btn on-ghost', '로비 나가기');
    tap(this.leaveBtn, () => void this.req({ t: 'lobbyLeave' }));

    // 3열 커스텀 매치 스테이지: A팀 | 중앙 맵·설정 | B팀
    const stage = el(lobby, 'div', 'on-custom-stage');

    const colA = el(stage, 'div', 'on-team on-team-a');
    const headA = el(colA, 'div', 'on-team-head');
    el(headA, 'div', 'on-team-h a', '공격 · A팀');
    this.teamACount = el(headA, 'span', 'on-team-count a', `0/${TEAM_CAP}`);
    this.teamA = el(colA, 'div', 'on-team-list');

    // 중앙 컨트롤 기둥(맵 프리뷰 + 모드 + 맵 선택 + 시작)
    const center = el(stage, 'div', 'on-center-panel');
    const mapCard = el(center, 'div', 'on-map-card');
    this.mapCanvas = el(mapCard, 'canvas', 'on-map-canvas');
    this.mapCanvas.width = 280;
    this.mapCanvas.height = 176;
    const mapOverlay = el(mapCard, 'div', 'on-map-overlay');
    el(mapOverlay, 'div', 'on-map-kicker', 'MAP');
    this.mapNameEl = el(mapOverlay, 'div', 'on-map-name', 'TWINROOF');
    this.mapSubEl = el(mapOverlay, 'div', 'on-map-sub', MAP_INFO.twinroof.sub);

    const mapSec = el(center, 'div', 'on-sec');
    el(mapSec, 'div', 'on-sec-label', '전장 선택');
    this.mapRow = el(mapSec, 'div', 'on-modes on-maps');
    for (const m of Object.keys(MAP_INFO) as MatchMapId[]) {
      const c = el(this.mapRow, 'div', 'menu-chip on-map', MAP_INFO[m].name);
      c.dataset.map = m;
      tap(c, () => void this.req({ t: 'lobbyMap', map: m }));
    }

    const modeSec = el(center, 'div', 'on-sec');
    el(modeSec, 'div', 'on-sec-label', '게임 모드');
    this.modeRow = el(modeSec, 'div', 'on-modes');
    for (const m of ['bomb', 'tdm'] as MatchMode[]) {
      const c = el(this.modeRow, 'div', 'menu-chip on-mode', MODE_NAME[m]);
      c.dataset.mode = m;
      tap(c, () => void this.req({ t: 'lobbyMode', mode: m }));
    }
    this.modeDescEl = el(modeSec, 'div', 'on-mode-desc', MODE_DESC.bomb);

    const colB = el(stage, 'div', 'on-team on-team-b');
    const headB = el(colB, 'div', 'on-team-head');
    el(headB, 'div', 'on-team-h b', '수비 · B팀');
    this.teamBCount = el(headB, 'span', 'on-team-count b', `0/${TEAM_CAP}`);
    this.teamB = el(colB, 'div', 'on-team-list');

    // 하단 발로란트 스타일 시작 바
    const footer = el(lobby, 'div', 'on-actions');
    // 로비 채팅(양 팀 공통, §J-6)
    this.lobbyChat = new ChatBox(
      footer, 'on-lobby-chat', '로비 채팅 · 양 팀 모두에게', (text) => this.sendChat('lobby', text),
      '로비 채팅: 이 로비의 모두(양 팀)가 봅니다.',
    );
    const side = el(footer, 'div', 'on-actions-side');
    this.hint = el(side, 'div', 'on-note on-hint');
    this.startBtn = el(side, 'div', 'on-btn on-primary on-start', '경기 시작');
    tap(this.startBtn, () => void this.req({ t: 'lobbyStart' }));

    // 우측: 독립 친구 창 (소셜 패널)
    this.friendsCol = el(this.mainBox, 'div', 'on-col on-friends');
    const fHeader = el(this.friendsCol, 'div', 'on-friends-head');
    const fTitleGroup = el(fHeader, 'div', 'on-friends-title-group');
    el(fTitleGroup, 'div', 'on-h', '친구');
    this.friendsCount = el(fTitleGroup, 'span', 'on-friends-count', '0/0');
    const fClose = el(fHeader, 'div', 'on-btn on-friends-close', '×');
    tap(fClose, () => {
      if (this.friendsOnly) this.closeFriendsDrawer();
      else {
        this.friendsOpen = false;
        this.layout();
      }
    });

    const meRow = el(this.friendsCol, 'div', 'on-me-row');
    this.meAvatar = avatarEl(null, '?', 'on-me-av', meRow);
    this.meAvatar.title = '눌러서 프로필 사진 바꾸기';
    tap(this.meAvatar, () => void this.changeAvatar());
    this.me = el(meRow, 'div', 'on-me');
    const recBtn = el(meRow, 'div', 'on-btn on-record-btn', '전적');
    tap(recBtn, () => void this.openProfile());

    const add = el(this.friendsCol, 'div', 'on-add');
    this.friendInput = el(add, 'input');
    this.friendInput.placeholder = '닉네임으로 친구 추가';
    this.friendInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void this.addFriend();
    });
    const addBtn = el(add, 'div', 'on-btn on-add-btn', '추가');
    tap(addBtn, () => void this.addFriend());

    this.invitesBox = el(this.friendsCol, 'div', 'on-invites');
    this.friendsBox = el(this.friendsCol, 'div', 'on-list');

    // 친구 개인 채팅(친구 창 위에 겹쳐 연다, §J-6)
    this.dmPanel = el(this.friendsCol, 'div', 'on-dm hidden');
    const dmHead = el(this.dmPanel, 'div', 'on-dm-head');
    const dmBack = el(dmHead, 'div', 'on-btn on-dm-back', '← 친구');
    tap(dmBack, () => this.closeDm());
    this.dmAvatar = avatarEl(null, '?', 'on-dm-av', dmHead);
    const dmNames = el(dmHead, 'div', 'on-dm-names');
    this.dmTitle = el(dmNames, 'div', 'on-dm-title');
    this.dmStatus = el(dmNames, 'div', 'on-dm-status');
    this.dmBox = new ChatBox(
      this.dmPanel, 'on-dm-box', '메시지 입력',
      (text) => (this.dmWith ? this.sendChat('dm', text, this.dmWith) : Promise.resolve('bad_request' as const)),
      '아직 나눈 이야기가 없습니다. 접속하지 않은 친구에게도 보낼 수 있습니다.',
    );

    this.profileBox = el(this.root, 'div', 'on-profile hidden');
    tap(this.profileBox, () => this.profileBox.classList.add('hidden'));
    this.setSession(false);
  }

  /** 프로필 사진 바꾸기(§J-7): 사진첩에서 골라 가운데를 잘라 올린다 */
  private async changeAvatar(): Promise<void> {
    const me = this.state?.nickname;
    if (!me || this.busy) return;
    const file = await pickImage();
    if (!file) return;
    const data = await makeAvatar(file);
    if (!data) {
      this.error('사진을 읽지 못했습니다(다른 사진을 골라 주세요)');
      return;
    }
    if (await this.req({ t: 'avatarSet', data })) {
      this.avatars.setLocal(me, data);
      if (!this.profileBox.classList.contains('hidden')) void this.openProfile();
    }
  }

  private async removeAvatar(): Promise<void> {
    const me = this.state?.nickname;
    if (!me) return;
    if (await this.req({ t: 'avatarSet', data: null })) {
      this.avatars.setLocal(me, null);
      void this.openProfile();
    }
  }

  /** 전적 창 열기: 닉네임이 없으면 나 */
  private async openProfile(nickname?: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error(null);
    try {
      const r = await this.net.request(nickname === undefined ? { t: 'profile' } : { t: 'profile', nickname });
      if (!r.ok || !r.profile) this.showCode(r.err ?? 'bad_request');
      else this.showProfile(r.profile);
    } finally {
      this.busy = false;
    }
  }

  private showProfile(p: ProfileInfo): void {
    const r = p.record;
    const box = this.profileBox;
    box.replaceChildren();
    const card = el(box, 'div', 'pf-card');
    this.avatars.note(p.nickname, p.av ?? 0);
    const head = el(card, 'div', 'pf-head');
    avatarEl(this.avatars, p.nickname, 'pf-av', head);
    const headText = el(head, 'div', 'pf-head-text');
    el(headText, 'div', 'pf-name', `${p.nickname}의 전적`);
    if (p.nickname === this.state?.nickname) {
      const acts = el(headText, 'div', 'pf-av-actions');
      tap(el(acts, 'div', 'on-btn pf-av-change', '사진 바꾸기'), () => void this.changeAvatar());
      if (p.av) tap(el(acts, 'div', 'on-btn pf-av-remove', '사진 지우기'), () => void this.removeAvatar());
    }
    const rank = rankOf(r.rank ?? 0);
    const rankBox = el(head, 'div', 'pf-rank');
    const rankText = el(rankBox, 'div');
    el(rankText, 'div', 'pf-rank-name', rank.name);
    el(rankText, 'div', 'pf-rank-sub', rankProgress(rank));
    rankBox.appendChild(rankEmblem(r.rank ?? 0));
    const rate = r.matches > 0 ? Math.round((r.wins / r.matches) * 100) : 0;
    const kd = r.deaths > 0 ? (r.kills / r.deaths).toFixed(2) : r.kills.toFixed(2);
    const hs = r.kills > 0 ? Math.round((r.headKills / r.kills) * 100) : 0;
    const sum = el(card, 'div', 'pf-sum');
    const stat = (label: string, value: string): void => {
      const s = el(sum, 'div', 'pf-stat');
      el(s, 'div', 'pf-val', value);
      el(s, 'div', 'pf-lab', label);
    };
    stat('경기', String(r.matches));
    stat('승 · 패 · 무', `${r.wins} · ${r.losses} · ${r.draws}`);
    stat('승률', `${rate}%`);
    stat('K/D', kd);
    stat('킬 · 데스 · 도움', `${r.kills} · ${r.deaths} · ${r.assists}`);
    stat('머리 킬', `${hs}%`);
    stat('MVP', String(r.mvps));
    el(card, 'div', 'on-h', '최근 경기');
    const list = el(card, 'div', 'pf-recent');
    if (r.recent.length === 0) el(list, 'div', 'on-note', '아직 온라인 경기가 없습니다.');
    const RESULT = { win: '승리', loss: '패배', draw: '무승부' } as const;
    for (const m of r.recent) {
      const row = el(list, 'div', `pf-row ${m.result}`);
      const d = new Date(m.at);
      el(row, 'div', 'pf-date', `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
      el(row, 'div', 'pf-res', RESULT[m.result]);
      el(row, 'div', 'pf-mode', `${m.rank ? '랭크 · ' : ''}${MODE_NAME[m.mode]} · ${MAP_INFO[m.map as MatchMapId]?.name ?? m.map}`);
      el(row, 'div', 'pf-kda', `${m.kills} / ${m.deaths} / ${m.assists}${m.mvp ? ' ★' : ''}`);
      if (m.rank) {
        const diff = m.rank.after - m.rank.before;
        el(row, 'div', `pf-delta ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}`, signed(diff));
      }
      const detail = m.detail;
      if (detail) {
        row.classList.add('open');
        el(row, 'div', 'pf-more', '상세 ›');
        tap(row, () => this.showDetail(p, m, detail));
      }
    }
    el(card, 'div', 'on-note', '온라인 경기만 기록됩니다 · 경기를 누르면 상세(1.0.0부터) · 빈 곳을 누르면 닫기');
    box.classList.remove('hidden');
  }

  /** 최근 경기 한 판의 상세(O-10). '‹ 전적'을 누르면 전적으로 돌아간다 */
  private showDetail(p: ProfileInfo, m: MatchRecord, d: MatchDetail): void {
    this.profileBox.replaceChildren();
    const card = el(this.profileBox, 'div', 'pf-card md-card');
    tap(el(card, 'div', 'on-btn md-back', '‹ 전적'), () => this.showProfile(p));
    renderMatchDetail(card, m, d, (name) => avatarEl(this.avatars, name, 'st-av'));
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden');
  }

  get isFriendsOnly(): boolean {
    return this.friendsOnly && this.visible;
  }

  show(): void {
    this.friendsOnly = false;
    this.root.classList.remove('hidden', 'friends-only');
    this.layout();
    this.error(null);
    if (this.dmWith) void this.openDm(this.dmWith);
  }

  /** 메인 로비에서 독립 친구 창만 우측 드로어로 연다 */
  openFriendsDrawer(): void {
    this.friendsOnly = true;
    this.friendsOpen = true;
    this.root.classList.remove('hidden');
    this.root.classList.add('friends-only');
    this.layout();
    this.error(null);
    if (this.dmWith) void this.openDm(this.dmWith);
  }

  /** 독립 친구 창 닫기 */
  closeFriendsDrawer(): void {
    if (!this.friendsOnly) return;
    this.friendsOnly = false;
    this.root.classList.add('hidden');
    this.root.classList.remove('friends-only');
    this.cb.onCloseFriends?.();
  }

  hide(): void {
    this.friendsOnly = false;
    this.root.classList.add('hidden');
    this.root.classList.remove('friends-only');
  }

  // ── 채팅(§J-6) ─────────────────────────────────────
  private async sendChat(ch: ChatChannel, text: string, to?: string): Promise<ErrorCode | null> {
    const r = await this.net.request(to === undefined ? { t: 'chat', ch, text } : { t: 'chat', ch, text, to });
    return r.ok ? null : r.err ?? 'bad_request';
  }

  get dmPartner(): string | null {
    return this.dmWith;
  }

  /** 친구와의 개인 채팅 열기(기록을 받아 오고 읽음으로) */
  async openDm(nickname: string): Promise<void> {
    this.dmWith = nickname;
    this.dmPanel.classList.remove('hidden');
    this.dmTitle.textContent = nickname;
    bindAvatar(this.dmAvatar, this.avatars, nickname);
    this.renderDm();
    const r = await this.net.request({ t: 'dmHistory', nickname });
    if (this.dmWith !== nickname) return;
    if (r.ok && r.chat) {
      this.book.setDm(nickname, r.chat);
      this.renderDm();
    } else if (!r.ok) this.dmBox.note(ERROR_TEXT[r.err ?? 'bad_request']);
  }

  closeDm(): void {
    this.dmWith = null;
    this.dmPanel.classList.add('hidden');
    this.dmBox.blur();
  }

  private renderDm(): void {
    if (!this.dmWith) return;
    const f = this.state?.friends.find((x) => x.nickname === this.dmWith);
    this.dmStatus.textContent = f ? PRESENCE_TEXT[f.status] : '';
    this.dmStatus.className = `on-dm-status ${f?.status ?? 'offline'}`;
    this.dmBox.render(this.book.dm(this.dmWith), this.state?.nickname ?? '');
  }

  private renderLobbyChat(): void {
    const members = this.state?.lobby.members ?? [];
    this.lobbyChat.render(this.book.lobby, this.state?.nickname ?? '', (m) => {
      const t = members.find((x) => x.nickname === m.from)?.team;
      return { cls: t === 'A' ? 'team-a' : t === 'B' ? 'team-b' : '' };
    });
  }

  /** 서버에서 온 개인·로비 채팅 한 줄 */
  addChat(m: ChatMsg): void {
    const me = this.state?.nickname ?? '';
    const other = this.book.add(m, me);
    if (other !== null) {
      if (other === this.dmWith && this.visible) {
        this.renderDm();
        if (m.from !== me) void this.net.request({ t: 'dmRead', nickname: other });
      }
    } else if (m.ch === 'lobby') this.renderLobbyChat();
  }

  setStatus(s: NetStatus): void {
    this.statusEl.textContent = STATUS_TEXT[s];
    this.statusEl.classList.toggle('ok', s === 'open');
  }

  setSession(loggedIn: boolean): void {
    this.loggedIn = loggedIn;
    this.checking = false;
    if (!loggedIn) {
      this.state = null;
      this.book.clear();
      this.lobbyId = null;
      this.closeDm();
      this.renderLobbyChat();
    }
    this.layout();
  }

  /** 게임 시작 전 로그인 화면으로 쓴다(뒤로 가기 없음, 로그인되면 바깥에서 메뉴로 넘긴다) */
  setGate(on: boolean, checking = false): void {
    this.gate = on;
    this.checking = on && checking;
    this.titleEl.textContent = on ? '로그인' : '사용자 설정 게임';
    this.layout();
  }

  private layout(): void {
    const showMain = this.loggedIn && !this.gate;
    this.backBtn.classList.toggle('hidden', this.gate);
    this.loginBox.classList.toggle('hidden', this.loggedIn || this.checking || this.friendsOnly);
    this.mainBox.classList.toggle('hidden', !showMain);
    this.logoutBtn.classList.toggle('hidden', !showMain || this.friendsOnly);
    this.friendsToggleBtn.classList.toggle('hidden', !showMain || this.friendsOnly);
    this.friendsToggleBtn.classList.toggle('on', this.friendsOpen);
    this.friendsCol.classList.toggle('collapsed', !this.friendsOnly && !this.friendsOpen);
    this.mainBox.classList.toggle('friends-collapsed', !this.friendsOnly && !this.friendsOpen);
  }

  error(text: string | null): void {
    this.err.textContent = text ?? '';
    this.err.classList.toggle('hidden', !text);
  }

  showCode(code: ErrorCode): void {
    this.error(ERROR_TEXT[code] ?? code);
  }

  private setSignup(on: boolean): void {
    this.signup = on;
    this.tabLogin.classList.toggle('on', !on);
    this.tabSignup.classList.toggle('on', on);
    this.nickRow.classList.toggle('hidden', !on);
    this.submit.textContent = on ? '가입하고 시작' : '로그인';
    this.inPass.autocomplete = on ? 'new-password' : 'current-password';
    this.error(null);
  }

  private async doLogin(): Promise<void> {
    if (this.busy) return;
    const username = this.inUser.value.trim();
    const password = this.inPass.value;
    const nickname = this.inNick.value.trim();
    if (!isValidUsername(username)) return this.showCode('invalid_username');
    if (!isValidPassword(password)) return this.showCode('weak_password');
    if (this.signup && !isValidNickname(nickname)) return this.showCode('invalid_nickname');
    const ok = await this.req(this.signup ? { t: 'signup', username, password, nickname } : { t: 'login', username, password });
    if (ok) this.inPass.value = '';
  }

  private async addFriend(): Promise<void> {
    const nickname = this.friendInput.value.trim();
    if (!nickname) return;
    if (await this.req({ t: 'friendAdd', nickname })) this.friendInput.value = '';
  }

  private async req(m: ClientRequest): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    this.error(null);
    try {
      const r = await this.net.request(m);
      if (!r.ok) this.showCode(r.err ?? 'bad_request');
      return r.ok;
    } finally {
      this.busy = false;
    }
  }

  setState(s: AccountState | null): void {
    this.state = s;
    if (!s) return;
    this.me.textContent = `나: ${s.nickname}`;
    this.avatars.note(s.nickname, s.av);
    for (const f of s.friends) this.avatars.note(f.nickname, f.av ?? 0);
    for (const m of s.lobby.members) this.avatars.note(m.nickname, m.av ?? 0);
    bindAvatar(this.meAvatar, this.avatars, s.nickname);
    if (this.dmWith) bindAvatar(this.dmAvatar, this.avatars, this.dmWith);
    const lobby = s.lobby;
    const host = lobby.host === s.nickname;
    const inLobby = new Set(lobby.members.map((m) => m.nickname));

    // 친구 수 집계
    const onlineCnt = s.friends.filter((f) => f.status !== 'offline').length;
    const alerts = s.invites.length + s.friends.reduce((n, f) => n + (f.unread ?? 0), 0);
    this.friendsCount.textContent = `${onlineCnt}/${s.friends.length}`;
    this.friendsToggleBadge.textContent = alerts > 0 ? `+${alerts}` : String(onlineCnt);
    this.friendsToggleBadge.classList.toggle('alert', alerts > 0);

    // 받은 초대
    this.invitesBox.replaceChildren();
    for (const inv of s.invites) {
      const row = el(this.invitesBox, 'div', 'on-invite');
      el(row, 'div', 'on-invite-text', `${inv.from}님의 로비 초대`);
      const btns = el(row, 'div', 'on-invite-btns');
      const yes = el(btns, 'div', 'on-btn on-primary', '수락');
      tap(yes, async () => {
        const ok = await this.req({ t: 'inviteAnswer', from: inv.from, accept: true });
        if (ok && this.friendsOnly) {
          this.friendsOnly = false;
          this.root.classList.remove('friends-only');
          this.layout();
          this.cb.onEnterLobby?.();
        }
      });
      const no = el(btns, 'div', 'on-btn', '거절');
      tap(no, () => void this.req({ t: 'inviteAnswer', from: inv.from, accept: false }));
    }

    // 친구 목록(온라인/로비/경기 중 우선 정렬)
    this.friendsBox.replaceChildren();
    if (s.friends.length === 0) {
      el(this.friendsBox, 'div', 'on-note on-empty-friends', '친구가 없습니다. 닉네임으로 추가하면 서로 친구가 됩니다.');
    }
    const order = { lobby: 0, online: 1, match: 2, offline: 3 } as const;
    const sortedFriends = [...s.friends].sort((a, b) => order[a.status] - order[b.status]);
    for (const f of sortedFriends) {
      const row = el(this.friendsBox, 'div', `on-friend ${f.status}`);
      row.dataset.nick = f.nickname;
      el(row, 'div', `on-dot ${f.status}`);
      const fav = avatarEl(this.avatars, f.nickname, 'on-friend-av', row);
      tap(fav, () => void this.openProfile(f.nickname));
      const info = el(row, 'div', 'on-finfo');
      const fname = el(info, 'div', 'on-fname', f.nickname);
      fname.appendChild(rankEmblem(f.rank, 'rk-mini'));
      tap(fname, () => void this.openProfile(f.nickname));
      el(info, 'div', 'on-fstatus', inLobby.has(f.nickname) ? '같은 로비' : PRESENCE_TEXT[f.status]);
      const talk = el(row, 'div', 'on-btn on-chat-btn', '대화');
      if ((f.unread ?? 0) > 0) el(talk, 'span', 'on-unread', String(f.unread));
      tap(talk, () => void this.openDm(f.nickname));
      if (f.status !== 'offline' && !inLobby.has(f.nickname)) {
        const inv = el(row, 'div', 'on-btn on-invite-btn', '초대');
        tap(inv, () => void this.req({ t: 'invite', nickname: f.nickname }));
      }
      const del = el(row, 'div', 'on-btn on-del', this.confirmRemove === f.nickname ? '삭제?' : '×');
      tap(del, () => {
        if (this.confirmRemove === f.nickname) {
          this.confirmRemove = null;
          void this.req({ t: 'friendRemove', nickname: f.nickname });
        } else {
          this.confirmRemove = f.nickname;
          if (this.state) this.setState(this.state);
        }
      });
    }

    // 개인 채팅: 친구가 아니게 되면 닫는다
    if (this.dmWith && !s.friends.some((f) => f.nickname === this.dmWith)) this.closeDm();
    else this.renderDm();
    // 로비가 바뀌면 로비 채팅을 비운다
    if (this.lobbyId !== lobby.id) {
      this.lobbyId = lobby.id;
      this.book.clearLobby();
    }
    this.renderLobbyChat();

    // 로비 헤더 · 맵 프리뷰 · 모드
    const solo = lobby.members.length === 1;
    this.lobbyTitle.textContent = solo
      ? `내 로비 · ${lobby.members.length}/${LOBBY_MAX}`
      : `로비 · 방장 ${lobby.host} · ${lobby.members.length}/${LOBBY_MAX}`;

    const mapId = (lobby.map in MAP_INFO ? lobby.map : 'twinroof') as MatchMapId;
    this.mapNameEl.textContent = MAP_INFO[mapId].name;
    this.mapSubEl.textContent = MAP_INFO[mapId].sub;
    if (this.drawnMap !== mapId) {
      drawMapPreview(this.mapCanvas, mapId);
      this.drawnMap = mapId;
    }
    this.modeDescEl.textContent = MODE_DESC[lobby.mode];

    for (const c of this.modeRow.querySelectorAll<HTMLDivElement>('.on-mode')) {
      c.classList.toggle('on', c.dataset.mode === lobby.mode);
      c.classList.toggle('off', !host || lobby.inMatch);
    }
    for (const c of this.mapRow.querySelectorAll<HTMLDivElement>('.on-map')) {
      c.classList.toggle('on', c.dataset.map === lobby.map);
      c.classList.toggle('off', !host || lobby.inMatch);
      // 데스매치 전용 맵은 폭파 모드에서 숨긴다(서버도 거절한다)
      c.classList.toggle('hidden', !mapAllowsMode(c.dataset.map ?? '', lobby.mode));
    }

    // 5대5 발로란트 스타일 팀 슬롯
    const fill = (box: HTMLDivElement, team: LobbyTeam): number => {
      box.replaceChildren();
      const list = lobby.members.filter((m) => m.team === team);
      for (const m of list) {
        const chip = el(box, 'div', `on-member ${team === 'A' ? 'a' : 'b'}${m.nickname === s.nickname ? ' me' : ''}`);
        chip.dataset.nick = m.nickname;
        const avatar = avatarEl(this.avatars, m.nickname, 'on-avatar', chip);
        avatar.setAttribute('aria-hidden', 'true');
        const body = el(chip, 'div', 'on-member-body');
        const nameRow = el(body, 'div', 'on-member-name', m.nickname + (m.nickname === lobby.host ? ' ★' : ''));
        if (m.nickname === s.nickname) nameRow.classList.add('is-me');
        const role = el(body, 'div', 'on-member-role', m.nickname === lobby.host ? '방장' : '참가자');
        role.appendChild(rankBadge(m.rank));
        if (host && !lobby.inMatch) {
          chip.classList.add('movable');
          el(chip, 'div', 'on-swap', '⇄');
          tap(chip, () => void this.req({ t: 'lobbyTeam', nickname: m.nickname, team: team === 'A' ? 'B' : 'A' }));
        }
      }
      for (let i = list.length; i < TEAM_CAP; i++) {
        const empty = el(box, 'div', 'on-slot-empty');
        el(empty, 'span', 'on-slot-num', `0${i + 1}`);
        el(empty, 'span', 'on-slot-label', '빈 슬롯');
        tap(empty, () => {
          if (!this.friendsOpen) {
            this.friendsOpen = true;
            this.layout();
          }
          this.friendInput.focus();
        });
      }
      return list.length;
    };
    const a = fill(this.teamA, 'A');
    const b = fill(this.teamB, 'B');
    this.teamACount.textContent = `${a}/${TEAM_CAP}`;
    this.teamBCount.textContent = `${b}/${TEAM_CAP}`;

    const even = a === b && a >= 1;
    for (const c of this.kindRow.querySelectorAll<HTMLDivElement>('.menu-chip')) {
      c.classList.toggle('on', (c.dataset.kind === 'ranked') === lobby.ranked);
      c.classList.toggle('off', !host || lobby.inMatch);
    }
    this.queueBtn.classList.toggle('off', lobby.inMatch);
    this.shuffleBtn.classList.toggle('off', !host || lobby.inMatch || solo);
    this.startBtn.classList.toggle('off', !host || lobby.inMatch || !even || lobby.queue !== null);
    this.leaveBtn.classList.toggle('off', solo || lobby.inMatch);
    this.hint.textContent = lobby.inMatch
      ? '경기 중입니다. 끝나면 이 로비로 돌아옵니다.'
      : solo
        ? '우측 친구 창에서 친구를 초대하세요. 온라인은 사람끼리만 진행됩니다.'
        : !host
          ? '방장이 팀을 나누고 경기를 시작합니다.'
          : even
            ? `${a}대${a} ${lobby.ranked ? '랭크전 ' : ''}${MODE_NAME[lobby.mode]} 준비 완료 · 카드를 눌러 팀 이동`
            : '양 팀 인원이 같아야 시작할 수 있습니다 · 카드를 눌러 팀 이동';
  }
}
