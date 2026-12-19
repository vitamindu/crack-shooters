/**
 * 온라인 화면(§J-2): 로그인·가입, 친구(추가·삭제·초대), 받은 초대, 로비(팀 배치·섞기·모드·시작).
 */
import type { MatchMode } from '../game/match';
import { MAP_INFO, type MatchMapId } from '../data/maps/index';
import type { NetClient, NetStatus } from '../net/client';
import {
  ERROR_TEXT, LOBBY_MAX, PRESENCE_TEXT, isValidNickname, isValidPassword, isValidUsername,
  type AccountState, type ClientRequest, type ErrorCode, type LobbyTeam, type ProfileInfo,
} from '../net/protocol';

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

export class OnlineScreen {
  private readonly root: HTMLDivElement;
  private readonly statusEl: HTMLDivElement;
  private readonly logoutBtn: HTMLDivElement;
  private readonly backBtn: HTMLDivElement;
  private readonly titleEl: HTMLDivElement;
  /** 게임 시작 전 로그인 화면(이때는 메뉴로 돌아갈 수 없다) */
  private gate = false;
  /** 저장된 로그인으로 자동 로그인을 확인하는 중 */
  private checking = false;
  private loggedIn = false;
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
  /** 전적 창(§J-5 J5-6) */
  private readonly profileBox: HTMLDivElement;
  private readonly friendInput: HTMLInputElement;
  private readonly invitesBox: HTMLDivElement;
  private readonly friendsBox: HTMLDivElement;
  private readonly lobbyTitle: HTMLDivElement;
  private readonly modeRow: HTMLDivElement;
  private readonly mapRow: HTMLDivElement;
  private readonly teamA: HTMLDivElement;
  private readonly teamB: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  private readonly shuffleBtn: HTMLDivElement;
  private readonly startBtn: HTMLDivElement;
  private readonly leaveBtn: HTMLDivElement;
  private state: AccountState | null = null;
  private busy = false;
  private confirmRemove: string | null = null;

  constructor(private readonly net: NetClient, onBack: () => void) {
    this.root = el(document.body, 'div', 'hidden');
    this.root.id = 'online';
    const top = el(this.root, 'div', 'on-top');
    this.backBtn = el(top, 'div', 'on-btn', '← 메뉴');
    tap(this.backBtn, onBack);
    this.titleEl = el(top, 'div', 'on-title', '온라인');
    this.statusEl = el(top, 'div', 'on-status');
    this.logoutBtn = el(top, 'div', 'on-btn on-logout', '로그아웃');
    tap(this.logoutBtn, () => this.net.logout());

    // 로그인·가입
    this.loginBox = el(this.root, 'div', 'on-login');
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
    this.submit = el(this.loginBox, 'div', 'on-btn on-primary', '로그인');
    tap(this.submit, () => void this.doLogin());
    el(this.loginBox, 'div', 'on-note', '아이디 3~12자, 비밀번호 6자 이상, 닉네임 2~10자(화면에 보이는 이름). 이메일은 받지 않습니다.');
    this.err = el(this.root, 'div', 'on-err');
    this.setSignup(false);

    // 로그인 뒤: 친구 | 로비
    this.mainBox = el(this.root, 'div', 'on-main');
    const left = el(this.mainBox, 'div', 'on-col on-friends');
    const meRow = el(left, 'div', 'on-me-row');
    this.me = el(meRow, 'div', 'on-me');
    const recBtn = el(meRow, 'div', 'on-btn on-record-btn', '전적');
    tap(recBtn, () => void this.openProfile());
    el(left, 'div', 'on-h', '친구');
    const add = el(left, 'div', 'on-add');
    this.friendInput = el(add, 'input');
    this.friendInput.placeholder = '닉네임으로 친구 추가';
    this.friendInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void this.addFriend();
    });
    const addBtn = el(add, 'div', 'on-btn', '추가');
    tap(addBtn, () => void this.addFriend());
    this.invitesBox = el(left, 'div', 'on-invites');
    this.friendsBox = el(left, 'div', 'on-list');

    const right = el(this.mainBox, 'div', 'on-col on-lobby');
    this.lobbyTitle = el(right, 'div', 'on-h');
    this.modeRow = el(right, 'div', 'on-modes');
    for (const m of ['bomb', 'tdm'] as MatchMode[]) {
      const c = el(this.modeRow, 'div', 'menu-chip on-mode', MODE_NAME[m]);
      c.dataset.mode = m;
      tap(c, () => void this.req({ t: 'lobbyMode', mode: m }));
    }
    this.mapRow = el(right, 'div', 'on-modes on-maps');
    for (const m of Object.keys(MAP_INFO) as MatchMapId[]) {
      const c = el(this.mapRow, 'div', 'menu-chip on-map', MAP_INFO[m].name);
      c.dataset.map = m;
      tap(c, () => void this.req({ t: 'lobbyMap', map: m }));
    }
    const teams = el(right, 'div', 'on-teams');
    const colA = el(teams, 'div', 'on-team');
    el(colA, 'div', 'on-team-h a', 'A팀');
    this.teamA = el(colA, 'div', 'on-team-list');
    const colB = el(teams, 'div', 'on-team');
    el(colB, 'div', 'on-team-h b', 'B팀');
    this.teamB = el(colB, 'div', 'on-team-list');
    this.hint = el(right, 'div', 'on-note');
    const actions = el(right, 'div', 'on-actions');
    this.shuffleBtn = el(actions, 'div', 'on-btn', '무작위 섞기');
    tap(this.shuffleBtn, () => void this.req({ t: 'lobbyShuffle' }));
    this.startBtn = el(actions, 'div', 'on-btn on-primary on-start', '경기 시작');
    tap(this.startBtn, () => void this.req({ t: 'lobbyStart' }));
    this.leaveBtn = el(actions, 'div', 'on-btn', '로비 나가기');
    tap(this.leaveBtn, () => void this.req({ t: 'lobbyLeave' }));
    this.profileBox = el(this.root, 'div', 'on-profile hidden');
    tap(this.profileBox, () => this.profileBox.classList.add('hidden'));
    this.setSession(false);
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
    el(card, 'div', 'pf-name', `${p.nickname}의 전적`);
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
      el(row, 'div', 'pf-mode', `${MODE_NAME[m.mode]} · ${MAP_INFO[m.map as MatchMapId]?.name ?? m.map}`);
      el(row, 'div', 'pf-kda', `${m.kills} / ${m.deaths} / ${m.assists}${m.mvp ? ' ★' : ''}`);
    }
    el(card, 'div', 'on-note', '온라인 경기만 기록됩니다 · 눌러서 닫기');
    box.classList.remove('hidden');
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(): void {
    this.root.classList.remove('hidden');
    this.error(null);
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  setStatus(s: NetStatus): void {
    this.statusEl.textContent = STATUS_TEXT[s];
    this.statusEl.classList.toggle('ok', s === 'open');
  }

  setSession(loggedIn: boolean): void {
    this.loggedIn = loggedIn;
    this.checking = false;
    if (!loggedIn) this.state = null;
    this.layout();
  }

  /** 게임 시작 전 로그인 화면으로 쓴다(뒤로 가기 없음, 로그인되면 바깥에서 메뉴로 넘긴다) */
  setGate(on: boolean, checking = false): void {
    this.gate = on;
    this.checking = on && checking;
    this.titleEl.textContent = on ? '로그인' : '온라인';
    this.layout();
  }

  private layout(): void {
    this.backBtn.classList.toggle('hidden', this.gate);
    this.loginBox.classList.toggle('hidden', this.loggedIn || this.checking);
    this.mainBox.classList.toggle('hidden', !this.loggedIn || this.gate);
    this.logoutBtn.classList.toggle('hidden', !this.loggedIn || this.gate);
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
    const lobby = s.lobby;
    const host = lobby.host === s.nickname;
    const inLobby = new Set(lobby.members.map((m) => m.nickname));

    // 받은 초대
    this.invitesBox.replaceChildren();
    for (const inv of s.invites) {
      const row = el(this.invitesBox, 'div', 'on-invite');
      el(row, 'div', 'on-invite-text', `${inv.from}님의 로비 초대`);
      const yes = el(row, 'div', 'on-btn on-primary', '수락');
      tap(yes, () => void this.req({ t: 'inviteAnswer', from: inv.from, accept: true }));
      const no = el(row, 'div', 'on-btn', '거절');
      tap(no, () => void this.req({ t: 'inviteAnswer', from: inv.from, accept: false }));
    }

    // 친구 목록
    this.friendsBox.replaceChildren();
    if (s.friends.length === 0) el(this.friendsBox, 'div', 'on-note', '친구가 없습니다. 닉네임으로 추가하면 서로 친구가 됩니다.');
    for (const f of s.friends) {
      const row = el(this.friendsBox, 'div', 'on-friend');
      row.dataset.nick = f.nickname;
      el(row, 'div', `on-dot ${f.status}`);
      const fname = el(row, 'div', 'on-fname', f.nickname);
      tap(fname, () => void this.openProfile(f.nickname));
      el(row, 'div', 'on-fstatus', inLobby.has(f.nickname) ? '같은 로비' : PRESENCE_TEXT[f.status]);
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

    // 로비
    const solo = lobby.members.length === 1;
    this.lobbyTitle.textContent = solo
      ? `내 로비 · ${lobby.members.length}/${LOBBY_MAX}`
      : `로비 · 방장 ${lobby.host} · ${lobby.members.length}/${LOBBY_MAX}`;
    for (const c of this.modeRow.querySelectorAll<HTMLDivElement>('.on-mode')) {
      c.classList.toggle('on', c.dataset.mode === lobby.mode);
      c.classList.toggle('off', !host || lobby.inMatch);
    }
    for (const c of this.mapRow.querySelectorAll<HTMLDivElement>('.on-map')) {
      c.classList.toggle('on', c.dataset.map === lobby.map);
      c.classList.toggle('off', !host || lobby.inMatch);
    }
    const fill = (box: HTMLDivElement, team: LobbyTeam): number => {
      box.replaceChildren();
      const list = lobby.members.filter((m) => m.team === team);
      for (const m of list) {
        const chip = el(box, 'div', `on-member${m.nickname === s.nickname ? ' me' : ''}`, m.nickname + (m.nickname === lobby.host ? ' ★' : ''));
        chip.dataset.nick = m.nickname;
        if (host && !lobby.inMatch) {
          chip.classList.add('movable');
          tap(chip, () => void this.req({ t: 'lobbyTeam', nickname: m.nickname, team: team === 'A' ? 'B' : 'A' }));
        }
      }
      return list.length;
    };
    const a = fill(this.teamA, 'A');
    const b = fill(this.teamB, 'B');
    const even = a === b && a >= 1;
    this.shuffleBtn.classList.toggle('off', !host || lobby.inMatch || solo);
    this.startBtn.classList.toggle('off', !host || lobby.inMatch || !even);
    this.leaveBtn.classList.toggle('off', solo || lobby.inMatch);
    this.hint.textContent = lobby.inMatch
      ? '경기 중입니다. 끝나면 이 로비로 돌아옵니다.'
      : solo
        ? '친구를 초대해서 로비를 만드세요(친구 목록의 "초대"). 온라인은 사람끼리만 합니다.'
        : !host
          ? '방장이 팀을 나누고 시작합니다.'
          : even
            ? `${a}대${a} ${MODE_NAME[lobby.mode]} 준비 완료. 이름을 누르면 팀을 옮깁니다.`
            : '양 팀 인원이 같아야 시작할 수 있습니다. 이름을 누르면 팀을 옮깁니다.';
  }
}
