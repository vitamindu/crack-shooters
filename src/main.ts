import '@fontsource/noto-sans-kr/700.css';
import '@fontsource/noto-sans-kr/900.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import './styles.css';
import './ui/title-lobby.css';
import './ui/ranked.css';
import './ui/online-lobby.css';
import './ui/collection.css';

import * as THREE from 'three';
import { ReloadCues } from './audio/reload-cues';
import { SoundEngine } from './audio/sound';
import { GAME_TITLE, GAME_VERSION } from './config';
import { VIEW } from './data/controls';
import { DAMAGE_FX, RECOIL_FX, damageFlashOpacity, headHitKick } from './data/effects';
import { BOMB_MODE, TDM } from './data/match';
import { TEST_BOX_MAP } from './data/maps/test-box';
import { TWINROOF_MAP } from './data/maps/twinroof';
import { mapForMode, matchMapById } from './data/maps/index';
import { PLAYER_STATS, SIM } from './data/movement';
import { PRACTICE } from './data/practice';
import { WEAPONS } from './data/weapons';
import { AllyCover, type Cover } from './render/ally-cover';
import { throughSmoke, type Bot } from './game/bots';
import { EnemySpotter, type Watcher } from './game/spotting';
import { BOT_NAMES, BOT, BOT_SKILL } from './data/bots';
import { GRENADE } from './data/throwables';
import { anchorDistance, anchorSpot } from './game/anchor';
import { worldFromMap, type MapData, type Vec3, type World } from './game/map';
import {
  NO_ITEM_INPUT, PLAYER_ID, canChooseWeapon, canShop, meFighter, canDefuse, createMatch, fighters, matchWorlds, plantableSite, stepMatch,
  type KillEntry, type MatchEvent, type MatchState, type MatchWorlds, type RoundReason, spawnYawAt,
} from './game/match';
import { clampPitch, eyeHeight } from './game/player';
import { createPractice, respawnPlayer, stepPractice, type PracticeInput, type PracticeState } from './game/practice';
import { launch, previewPath } from './game/throwables';
import { currentSpread, currentWeapon, giveWeapon, scopeZoom } from './game/weapons';
import { BombCues } from './audio/bomb-cues';
import { BombView } from './render/bomb-view';
import { AutoQuality } from './render/auto-quality';
import { BotsView, type BotPose } from './render/bots-view';
import { DummiesView } from './render/dummies-view';
import { WorldEffects } from './render/effects';
import { createGameView, type CameraPose } from './render/scene';
import { loadMapArt } from './render/map-art';
import { equippedSkinFor, loadEquippedSkins, saveEquippedSkins } from './data/skins';
import { resolveViewModelPose, ViewModel } from './render/viewmodel';
import { ArmoryScreen } from './ui/armory-screen';
import { waitForFirstTouch } from './ui/boot';
import { decorateBootScreen } from './ui/boot-screen';
import { canFullscreen, isFullscreen, onFullscreenChange, toggleFullscreen } from './ui/fullscreen';
import { Hud } from './ui/hud';
import { KillBanner } from './ui/kill-banner';
import { applyDesignFit, fitDesign, type DesignFit } from './ui/layout';
import { MapOverlay, type MapMarkers } from './ui/map-overlay';
import { AGENTS, type AgentId } from './data/agents';
import { AgentScreen, type AgentTeammate } from './ui/agent-screen';
import { LoadingScreen, type LoadingInfo, type LoadingPlayer } from './ui/loading-screen';
import { AceTracker, MatchHud, warmKillPhoto, type EndingOutcome } from './ui/match-hud';
import { QueueBar, RankedScreen } from './ui/ranked';
import { signed } from './ui/rank-badge';
import { Menu, type MenuChoice, type MenuOptions } from './ui/menu';
import { TouchControls } from './ui/touch';
import { SlotBar } from './ui/slot-bar';
import { Shop } from './ui/shop';
import { ItemButtons } from './ui/item-buttons';
import { DropsView } from './render/drops-view';
import { SkillView, type ShownFire } from './render/skill-view';
import { launchMolotov } from './game/skills';
import { UltView } from './render/ult-view';
import { UltHud } from './ui/ult-hud';
import { ULT } from './data/ults';
import { aimedCorpse, sameRealm, ultReady, worldOf } from './game/ults';
import { TrapsView, type ShownTrap } from './render/traps-view';
import { dodgeOf, trapPlace, wireDistance, type Wire } from './game/trap';
import { AnchorsView, type ShownAnchor } from './render/anchors-view';
import { HealsView } from './render/heals-view';
import { agentFace } from './ui/agent-face';
import { bindAvatar } from './ui/avatars';
import { canBuy, sellableItems } from './game/economy';
import { swapCandidate } from './game/drops';
import { isThrowable } from './data/economy';
import { ICON, throwIcon, ultIcon } from './ui/icons';
import { OnlineScreen } from './ui/online';
import { NetClient } from './net/client';
import { NetMatch } from './net/online-match';
import { REJOIN_SEC } from './net/protocol';
import { NetLost } from './ui/net-lost';
import { GameChat } from './ui/game-chat';
import type { AgentSelectInfo, MatchStartInfo } from './net/protocol';
import { setText } from './ui/dom';
import { SettingsStore } from './ui/settings-store';
import { SettingsScreen } from './ui/settings-screen';
import { HealFx, ShieldFx, TrapFx, WarpFx, flashOrigin } from './ui/screen-fx';
import { ButtonEditor } from './ui/button-editor';
import { Gyro } from './ui/gyro';
import { PcControls, isPc, wantsPc } from './ui/pc-controls';
import { aimOnTarget } from './game/aim-assist';
import { AIM_ASSIST, GRAPHICS } from './data/settings';
import { mvpOf, type FighterStats } from './game/stats';


function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} 요소가 없다`);
  return found as T;
}

const canvas = el<HTMLCanvasElement>('game');
const hudRoot = el<HTMLDivElement>('hud');
const boot = el<HTMLDivElement>('boot');
const input = el<HTMLDivElement>('input');

document.title = GAME_TITLE;
el('boot-title').textContent = GAME_TITLE;
decorateBootScreen(boot, GAME_VERSION);
el('hud-version').textContent = `v${GAME_VERSION}`;
const fpsLabel = el('hud-fps');
/** 온라인 경기 중 핑(왕복 ms, v0.10.6 사용자 요청). FPS 표시와 같이 켜고 끈다 */
const pingLabel = el('hud-ping');
let pingNext = 0;
const healthLabel = el('hud-health-value');
// 방어구(§E-2 E2-6): 체력 옆에 작게
const armorLabel = document.createElement('span');
armorLabel.className = 'hud-armor hidden';
healthLabel.parentElement?.appendChild(armorLabel);
const deathLabel = el('hud-death');
const damageVignette = el('damage-vignette');

type Mode = 'practice' | 'bomb' | 'tdm';

let mode: Mode = 'practice';
let map: MapData = TEST_BOX_MAP;
let world: World = worldFromMap(map);
let worlds: MatchWorlds | null = null;
let st: PracticeState = createPractice(map, 1);
/** 메뉴가 떠 있는 동안은 시뮬레이션을 멈춘다 */
let paused = true;
let lastChoice: MenuChoice = 'practice';
let lastOptions: MenuOptions = { teamSize: 5, difficulty: 'normal', map: 'twinroof' };
let seed = 1;

/** 온라인 경기 중이면 그림자 상태와 예측(§J-3) */
let net: NetMatch | null = null;

function match(): MatchState | null {
  return mode === 'practice' ? null : (st as MatchState);
}

let fit: DesignFit = fitDesign(window.innerWidth, window.innerHeight);
// 설정(§F-2): 이 기기에 저장. 계단 보정만 시작할 때 정한다(F2-8)
const settings = new SettingsStore();
const view = createGameView(canvas, TWINROOF_MAP, settings.value.graphics !== 'low');
const viewModel = new ViewModel();
const effects = new WorldEffects();
const dummiesView = new DummiesView();
const bombView = new BombView();
const botsView = new BotsView();
const dropsView = new DropsView();
const healsView = new HealsView();
const anchorsView = new AnchorsView();
const skillView = new SkillView();
const trapsView = new TrapsView();
const ultView = new UltView();
/** 들고 있는 앵커가 놓일 자리 */
let anchorAim: Vec3 | null = null;
/** 다음 타는 소리까지(초) */
let crackleIn = 0;
view.scene.add(effects.group, dummiesView.group, bombView.group, botsView.group, dropsView.group, healsView.group, anchorsView.group, skillView.group, trapsView.group, ultView.group);
const controls = new TouchControls(input, hudRoot, () => fit);
const slotBar = new SlotBar(hudRoot);
const itemButtons = new ItemButtons(hudRoot);
const shop = new Shop(hudRoot, () => sound.click());
const sound = new SoundEngine();
const hud = new Hud(hudRoot, (id) => {
  const m = match();
  if (m && !canChooseWeapon(m)) return;
  // 온라인: 다음 입력에 실어 서버가 지급한다(예측도 같이)
  if (net) net.pick = id;
  else giveWeapon(st.loadout, id);
  sound.click();
});
const killBanner = new KillBanner(hudRoot);
const loadingScreen = new LoadingScreen(document.body);
const agentScreen = new AgentScreen(document.body, () => sound.click());
let killStreak = 0;
const ACE_KILLS = 5;
const reloadCues = new ReloadCues();
/** 방금 내가 쓰러뜨린 상대들(에이스가 내 것인지 판단). 킬 처리 때 뺀다 */
const myKills = new Set<number>();
const aceTracker = new AceTracker();
const menu = new Menu(GAME_TITLE);
const gyro = new Gyro();
/** 설정 창이 열려 있는가(연습·봇 경기는 멈춘다, F2-2) */
let settingsOpen = false;
const settingsScreen = new SettingsScreen(settings, {
  onOpenChange: (open) => {
    settingsOpen = open;
    controls.reset();
    gyro.take();
  },
  onEditButtons: () => buttonEditor.open(),
  onClick: () => sound.click(),
});
let equippedSkins = loadEquippedSkins();
const armoryScreen = new ArmoryScreen({
  getEquipped: () => equippedSkins,
  onEquip: (weapon, skin) => {
    equippedSkins = { ...equippedSkins, [weapon]: skin };
    saveEquippedSkins(equippedSkins);
    sound.click();
    needWarm = true;
  },
  onPreviewSound: (weapon, skin) => {
    sound.shot(weapon, null, skin.soundPreset);
  },
});
menu.armoryButton.addEventListener('pointerup', (e) => {
  e.stopPropagation();
  sound.click();
  armoryScreen.open();
});
menu.settingsButton.addEventListener('pointerup', (e) => {
  e.stopPropagation();
  sound.click();
  settingsScreen.open();
});
const settingsBtn = document.createElement('div');
settingsBtn.className = 'settings-btn';
settingsBtn.setAttribute('aria-label', '설정');
settingsBtn.innerHTML = ICON.gear;
settingsBtn.addEventListener('pointerup', (e) => {
  e.stopPropagation();
  sound.click();
  settingsScreen.open();
});
hudRoot.appendChild(settingsBtn);

const fullscreenBtn = document.createElement('div');
fullscreenBtn.className = 'fullscreen-btn';
const syncFsBtn = (full: boolean): void => {
  fullscreenBtn.innerHTML = full ? ICON.fullscreenExit : ICON.fullscreenEnter;
  fullscreenBtn.setAttribute('aria-label', full ? '전체화면 나가기' : '전체화면');
  fullscreenBtn.classList.toggle('on', full);
};
syncFsBtn(isFullscreen());
onFullscreenChange(syncFsBtn);
if (!canFullscreen()) fullscreenBtn.classList.add('hidden');
fullscreenBtn.addEventListener('pointerup', (e) => {
  e.stopPropagation();
  sound.click();
  toggleFullscreen();
});
hudRoot.appendChild(fullscreenBtn);
/** 컴퓨터 조작(§F-3) */
const pc = new PcControls(input, hudRoot, controls, {
  slot: (s) => slotBar.select(s),
  throwable: (n) => slotBar.selectThrow(n),
  drop: () => itemButtons.press('drop'),
  dropBomb: () => itemButtons.press('dropBomb'),
  pickup: () => itemButtons.press('pickup'),
  shop: () => (mode === 'bomb' ? shop.toggle() : hud.toggleWeaponPanel()),
  map: () => mapOverlay.toggle(),
  scores: (open) => {
    if (!open || match()) matchHud.toggleTable(open);
  },
  closePanel: () => {
    if (settingsOpen) settingsScreen.close();
    shop.toggle(false);
    hud.closeWeaponPanel();
  },
  click: () => hud.tapSpectate(),
  settings: () => settingsScreen.open(),
  fullscreen: () => toggleFullscreen(),
  exit: (el) => pressExit(el),
});
const buttonEditor = new ButtonEditor(settings, controls, () => fit, () => sound.click());
/** 자동 그래픽(F2-8): 끊겨서 해상도를 몇 단계 낮췄는가(0 그대로, 1 중간, 2 낮음) */
const autoQuality = new AutoQuality();
/** 지도를 다시 그릴 때까지 남은 시간(초) */
let mapWait = 0;
let warmedLow: boolean | null = null;
function applyGraphics(): void {
  const g = settings.value.graphics;
  const low = g === 'low';
  view.setQuality(low ? GRAPHICS.lowPixelRatio : g === 'auto' ? autoQuality.pixelRatio : GRAPHICS.highPixelRatio, !low);
  // 그림자를 바꿀 때만 셰이더가 새로 필요하다. 해상도만 바뀔 때 다시 준비하면 경기 중에 멈칫한다
  if (low !== warmedLow) needWarm = true;
  warmedLow = low;
}
const spotter = new EnemySpotter();
let spotRound = -1;
const mapOverlay = new MapOverlay(hudRoot);
mapOverlay.setMap(map);
const matchHud = new MatchHud(
  hudRoot,
  () => (net ? endOnline(null) : chooseAgent(lastChoice, lastOptions)),
  () => (net ? leaveOnline() : openMenu()),
);
// 경기 채팅(온라인만, §J-6)
const gameChat = new GameChat(hudRoot, async (ch, text) => {
  const r = await netClient.request({ t: 'chat', ch, text });
  return r.ok ? null : r.err ?? 'bad_request';
});
// 경기 중 점수판(점수를 누르면, §J-5 J5-3)
matchHud.setFaces((s) => {
  const m = match();
  const agent = m ? (s.id === PLAYER_ID ? meFighter(m).agent : m.bots.find((b) => b.id === s.id)?.agent) : undefined;
  return agentFace(agent ?? 'soldier', s.team, 'st-av');
});
matchHud.setTableSource(() => ({ list: Object.values(match()?.stats.byId ?? {}), myId: PLAYER_ID }));

// 연결이 끊겨도 자리가 남아 있는 동안 다시 잇는다(§J-1)
const netLost = new NetLost(hudRoot, REJOIN_SEC);
/** 돌아온 뒤 첫 스냅샷에서 서버가 아는 방향으로 시점을 맞춘다(앱을 새로 켰을 때) */
let faceServer = false;

// 온라인: 서버 연결과 로비 화면
const netClient = new NetClient({
  status: (s) => {
    onlineScreen.setStatus(s);
    if (s === 'closed' && (net || selecting)) netLost.begin();
  },
  session: (loggedIn) => {
    onlineScreen.setSession(loggedIn);
    if (loggedIn && pendingLogout) netClient.logout();
    else if (!loggedIn) {
      pendingLogout = false;
      // 다른 기기에서 같은 계정으로 들어왔다
      if (selecting) cancelSelect(null);
      endOnline(null);
      // 온라인 화면에서 로그아웃했거나 다른 기기에서 같은 계정으로 들어왔다: 다시 로그인 화면으로
      if (!gate && !net && (onlineScreen.visible || rankedScreen.visible)) {
        rankedScreen.hide();
        openGate();
      }
    }
  },
  state: (s) => {
    onlineScreen.setState(s);
    rankedScreen.setState(s);
    queueBar.setQueue(s?.lobby.queue ?? null);
    if (!s) return;
    menu.setAccount(s.nickname);
    onlineScreen.avatars.note(s.nickname, s.av);
    bindAvatar(menu.accountAvatar, onlineScreen.avatars, s.nickname);
    const onlineCnt = s.friends.filter((f) => f.status !== 'offline').length;
    menu.setFriendBadge(onlineCnt, s.invites.length + s.friends.reduce((n, f) => n + f.unread, 0));
    if (gate && !pendingLogout && netClient.loggedIn) finishGate();
    // 하던 경기가 남아 있으면 상태보다 먼저 온다. 안 왔으면 그 경기는 끝났다
    if (netLost.lost) {
      if (selecting) cancelSelect('끊긴 사이에 경기가 취소됐습니다');
      else endOnline('끊긴 사이에 경기가 끝났습니다');
    }
  },
  select: (m) => {
    if (pendingLogout) return;
    if (gate) finishGate();
    netLost.end();
    selectOnline(m);
  },
  start: (m) => {
    if (pendingLogout) return;
    if (gate) finishGate();
    netLost.end();
    if (m.resume && net?.info.seed === m.seed) resumeOnline(m);
    else startOnline(m);
  },
  snap: (s) => {
    if (!net) return;
    netLost.heard();
    net.applySnap(s, performance.now() / 1000);
    if (faceServer) {
      faceServer = false;
      controls.setView(net.st.player.yaw, net.st.player.pitch);
    }
  },
  away: (list) => netLost.setAway(list),
  stats: (s) => {
    net?.applyStats(s);
    matchHud.refreshTable();
  },
  chat: (m) => {
    if (m.ch === 'team' || m.ch === 'all') gameChat.add(m);
    else onlineScreen.addChat(m);
  },
  rank: (r) => {
    // 경기를 나간 뒤에 온 것(탈주)은 돌아온 화면에 알린다
    if (net) matchHud.setRankChange(r);
    else notice(`경기를 나가 랭크 점수가 바뀌었습니다: ${signed(r.after - r.before)}점`);
  },
  end: (why) => (selecting ? cancelSelect(why === 'dodge' ? '요원을 고르는 중에 나간 사람이 있어 경기가 취소됐습니다' : null) : endOnline(null)),
  error: (c) => {
    if (c === 'version') endOnline(null);
    onlineScreen.showCode(c);
  },
});
const onlineScreen = new OnlineScreen(netClient, {
  onBack: () => {
    onlineScreen.hide();
    // 연결은 그대로 둔다(친구에게 온라인으로 보이게, §J-2). 남이 있는 로비에서는 나온다
    if ((netClient.account?.lobby.members.length ?? 0) > 1) void netClient.request({ t: 'lobbyLeave' });
    openMenu();
  },
  onEnterLobby: () => {
    menu.hide();
    rankedScreen.hide();
    queueBar.render();
  },
  onRanked: () => {
    sound.click();
    openRanked();
  },
});
const rankedScreen = new RankedScreen(netClient, onlineScreen.avatars, {
  onBack: () => {
    rankedScreen.hide();
    queueBar.render();
    openMenu();
  },
  onInvite: () => onlineScreen.openFriendsDrawer(),
  onClick: () => sound.click(),
});
const queueBar = new QueueBar(rankedScreen, () => {
  sound.click();
  void netClient.request({ t: 'queueLeave' });
});

menu.friendsButton.addEventListener('pointerup', (e) => {
  e.stopPropagation();
  sound.click();
  onlineScreen.openFriendsDrawer();
  netClient.connect();
});

const exitBtn = document.createElement('div');
exitBtn.className = 'exit-btn';
exitBtn.textContent = '나가기';
let exitConfirm = 0;
exitBtn.addEventListener('pointerup', (e) => {
  e.stopPropagation();
  pressExit(exitBtn);
});

function pressExit(exitBtn: HTMLElement): void {
  if (!net) {
    openMenu();
    return;
  }
  // 온라인: 한 번 더 눌러야 나간다(나가면 탈주, J7)
  if (performance.now() - exitConfirm < 3000) leaveOnline();
  else {
    exitConfirm = performance.now();
    exitBtn.textContent = net.info.ranked ? '한 번 더: 탈주 −120점' : '한 번 더: 탈주';
    window.setTimeout(() => {
      exitBtn.textContent = '나가기';
    }, 3000);
  }
}
hudRoot.appendChild(exitBtn);

/** 직전 틱의 눈 위치(화면 보간용) */
let prev = { x: st.player.x, y: st.player.y + eyeHeight(st.player), z: st.player.z };
let prevDummies = st.dummies.map((d) => ({ x: d.x, z: d.z }));
let deadFor = 0;
let shownFov: number = VIEW.fovY;
/** 대쉬할 때 시야가 잠깐 넓어진다(도, 초) */
const DASH_FX = { fov: 9, time: 0.2 } as const;
let dashFx = 0;
let shownKickPitch = 0;
let shownKickYaw = 0;
/** 폭파 모드 관전 시점 전환(0 → 1) */
let spectate = 0;
let damageFlash = 0;
/** 이번 프레임에 맞았다: 긴 프레임이어도 첫 화면은 온전한 밝기로 보여 준다 */
let damageFresh = false;
const allyCover = new AllyCover();
const healFx = new HealFx(damageVignette);
const warpFx = new WarpFx(damageVignette);
const shieldFx = new ShieldFx(damageVignette);
const trapFx = new TrapFx(hudRoot, canvas);
const ultHud = new UltHud(hudRoot, damageVignette);
/** 궁극기가 다 찬 순간을 알리려고 지난 프레임 값을 둔다 */
let ultWas = 0;
/** 결투장에 가기 전에 보던 쪽 */
let duelYaw = 0;
/** 업로드로 드러난 적(지도용)과 남은 시간 */
let revealed: { id: number; x: number; z: number; seen: true }[] = [];
let revealLeft = 0;
/** 가까운 폭발에 화면이 흔들린다(남은 시간, 세기). 판정과 무관 */
let shakeLeft = 0;
let shakePower = 0;
const SHAKE_TIME = 0.45;
/** 머리를 맞은 뒤 지난 시간과 맞은 쪽(오른쪽 1, 왼쪽 -1) */
let headHitAge = Infinity;
let headHitSide = 1;
/** 폭발이 가까울수록 크게. reach(m) 밖은 없음 */
function shakeFrom(pos: Vec3, reach: number): void {
  const c = view.camera.position;
  const near = 1 - Math.hypot(pos[0] - c.x, pos[1] - c.y, pos[2] - c.z) / reach;
  if (near <= 0) return;
  shakeLeft = SHAKE_TIME;
  shakePower = 0.022 * near;
}
let footDist = 0;
let queued: MatchEvent[] = [];
const bombCues = new BombCues();
/** 봇 보간용 지난 틱 위치와 발소리 누적 거리 */
let prevBots = new Map<number, { x: number; y: number; z: number }>();
const botSteps = new Map<number, number>();
/** 폭파 모드에서 죽은 뒤 관전하는 아군 봇 */
let spectateId: number | null = null;
/** 현재 프레임에서 실제로 1인칭 관전 중인 아군 ID */
let spectatingAllyId: number | null = null;
let deadShown = 0;
/** 내가 죽은 뒤 지난 시간(사망 연출 §H1-4) */
let deathCam = 0;
const deathFx = el('hud-death-fx');

/** 요원 능력 버튼(§P): 지금 쓸 수 있으면 밝게, 아니면 흐리게 하고 아래에 남은 조건을 쓴다 */
function updateSkillButtons(m: MatchState | null, p: PracticeState['player']): void {
  const def = m ? AGENTS[meFighter(m).agent] : null;
  const dash = def?.dash ?? null;
  const anchor = def?.anchor ?? null;
  const trap = def?.trap ?? null;
  const oneShot = !!(def?.shield ?? def?.molotov);
  controls.setButtonVisible('skill', p.alive && (dash !== null || anchor !== null || trap !== null || oneShot));
  controls.setButtonVisible('recall', p.alive && ((anchor !== null && (p.anchor !== null || p.anchorHeld)) || p.molotovHeld || p.trapHeld));
  let note = '';
  if (dash) {
    controls.setIcon('skill', ICON.dash);
    if (!p.dashReady) note = `${p.skillKills}/${dash.kills}킬`;
  } else if (anchor) {
    controls.setIcon('skill', p.anchor ? ICON.teleport : ICON.anchor);
    const far = anchorDistance(p);
    if (p.anchorCool > 0) note = `${Math.ceil(p.anchorCool)}초`;
    else if (p.anchor && far > anchor.range) note = `${Math.round(far)}m`;
  } else if (trap) {
    controls.setIcon('skill', ICON.trap);
    if (p.trapsLeft <= 0) note = '0개';
  } else if (oneShot) {
    controls.setIcon('skill', def?.shield ? ICON.shield : ICON.molotov);
    if (p.skillUsed) note = p.shieldLeft > 0 ? `${Math.ceil(p.shieldLeft)}초` : `${p.skillKills}/${(def?.shield ?? def?.molotov)!.kills}킬`;
  }
  if (p.duel) note = '잠김';
  const btn = controls.buttons.skill;
  btn.classList.toggle('spent', note !== '');
  // 앵커·화염병을 들고 있다: 한 번 더 누르면 설치·던지기
  btn.classList.toggle('armed', p.anchorHeld || p.molotovHeld || p.trapHeld);
  const count = trap && p.trapsLeft > 0 ? String(p.trapsLeft) : '';
  if ((btn.dataset.count ?? '') !== count) btn.dataset.count = count;
  if (btn.dataset.note !== note) btn.dataset.note = note;
}

/** 궁극기 버튼(§P-1): 충전 %, 쓰는 중이면 남은 칼날·탄·초 */
function updateUltButton(m: MatchState | null, p: PracticeState['player'], elapsed: number): void {
  const def = m ? AGENTS[meFighter(m).agent].ult : undefined;
  controls.setButtonVisible('ult', p.alive && def !== undefined);
  if (!m || !def) {
    ultWas = 0;
    return;
  }
  const btn = controls.buttons.ult;
  controls.setIcon('ult', ultIcon(def.id));
  const charge = m.wallet.ult;
  if (charge >= 100 && ultWas < 100) sound.ult('ready', null);
  ultWas = charge;
  const w = m.loadout.ult;
  const scan = m.scans.find((x) => x.owner === PLAYER_ID);
  const left = p.undying?.left ?? (p.duel ? (m.duels.find((d) => d.slot === p.duel!.slot)?.left ?? 0) : null);
  const note = w ? (w.id === 'rocket' ? `${Math.ceil(m.loadout.ultLeft)}초` : `${w.mag}발`)
    : left !== null ? `${Math.ceil(left)}초` : scan ? '업로드' : `${Math.floor(charge)}%`;
  if (btn.dataset.note !== note) btn.dataset.note = note;
  const active = w !== null || left !== null || p.riftHeld || scan !== undefined;
  btn.classList.toggle('active', active);
  btn.classList.toggle('ready', !active && charge >= 100);
  const ring = String(active ? 100 : Math.floor(charge));
  if (btn.dataset.ring !== ring) {
    btn.dataset.ring = ring;
    btn.style.setProperty('--p', ring);
  }
  ultHud.bar('undying', p.alive && p.undying ? p.undying.left : null, ULT.undying.time);
  ultHud.bar('rocket', w?.id === 'rocket' && w.mag > 0 ? m.loadout.ultLeft : null, ULT.rocket.time);
  ultHud.bar('duel', p.alive && p.duel ? (left ?? 0) : null, ULT.rift.time);
  const tip = p.riftHeld ? (isPc() ? '왼쪽 클릭으로 파동을 날려 · X는 취소' : '발사 버튼으로 파동을 날려 · 궁극기 버튼은 취소')
    : def.id === 'scan' && p.alive && ultReady(m.wallet) && m.phase !== 'buy' && corpseAimed() !== null ? (isPc() ? 'X로 업로드' : '궁극기 버튼으로 업로드') : null;
  ultHud.update(tip, elapsed);
}

/** 지금 조준한 적 시체 표식(MUSEONG) */
function corpseAimed(): number | null {
  const m = match();
  if (!m || !worlds || !m.player.alive || m.player.duel) return null;
  return aimedCorpse(worlds.world, { ...m.player, yaw: controls.yaw, pitch: clampPitch(controls.pitch) }, 'us', m.corpses)?.id ?? null;
}

/** 궁극기 버튼을 눌렀는데 못 쓰는 때면 이유를 알려 준다 */
function explainUlt(m: MatchState): void {
  const p = m.player;
  const def = AGENTS[meFighter(m).agent].ult;
  if (!def || !p.alive || p.rebirth > 0 || p.riftHeld || p.undying || m.loadout.ult) return;
  if (p.duel) ultHud.notice('결투 중에는 능력을 쓸 수 없어');
  else if (!ultReady(m.wallet)) {
    ultHud.notice(m.mode === 'tdm' ? `궁극기 ${Math.floor(m.wallet.ult)}% · 상대에게 준 피해로 찬다`
      : `궁극기 ${Math.round((m.wallet.ult * ULT.points) / 100)}/${ULT.points}점 · 킬·죽음·설치·해체마다 1점`);
  } else if (m.phase === 'buy') ultHud.notice('라운드가 시작되면 쓸 수 있어');
  else if (def.id === 'scan' && corpseAimed() === null) ultHud.notice(`적이 쓰러진 자리(눈 표식)를 ${ULT.scan.reach}m 안에서 조준해`);
}

/** 궁극기의 월드 모습 */
function updateUltView(m: MatchState | null, poses: ReadonlyMap<number, { x: number; y: number; z: number }>, viewer: PracticeState['player'], hiddenId: number | null, dt: number): void {
  if (!m) {
    ultView.update({ marks: [], undying: [], posts: [], waves: [], fields: [], corpses: [], scans: [], arena: null }, dt);
    return;
  }
  const all = fighters(m);
  const aimed = meFighter(m).agent === 'museong' && ultReady(m.wallet) ? corpseAimed() : null;
  const duel = viewer.duel ? m.duels.find((d) => d.slot === viewer.duel!.slot) : undefined;
  ultView.update({
    marks: all.flatMap((f) => (f.p.alive && f.p.undying ? [{ id: f.id, pos: [f.p.undying.x, f.p.undying.y, f.p.undying.z] as Vec3, team: f.team }] : [])),
    undying: all.flatMap((f) => (f.id !== PLAYER_ID && f.id !== hiddenId && f.p.alive && f.p.undying && sameRealm(viewer, f.p) ? [{ ...(poses.get(f.id) ?? f.p), team: f.team }] : [])),
    posts: m.duels.flatMap((d) => [d.posA, d.posB]),
    waves: m.waves,
    fields: m.fields.map((f) => ({ ...f, team: all.find((x) => x.id === f.owner)?.team ?? 'them' })),
    corpses: meFighter(m).agent === 'museong' && m.player.alive ? m.corpses.filter((c) => c.team === 'them').map((c) => ({ ...c, aimed: c.id === aimed })) : [],
    scans: m.scans.map((s) => {
      const o = all.find((f) => f.id === s.owner)?.p;
      return { ...s, from: o && !o.duel ? [o.x, o.y + 1.6, o.z] as Vec3 : s.pos };
    }),
    arena: viewer.duel ? { slot: viewer.duel.slot, barrier: duel !== undefined && duel.left > ULT.rift.time - ULT.rift.barrier } : null,
  }, dt);
}

/** 세워진 앵커들(§P P-8) */
/** 불길과 보이는 사람들의 보호막 */
function updateSkillView(m: MatchState | null, poses: ReadonlyMap<number, { x: number; y: number; z: number }>, dt: number): void {
  const teamOf = (id: number): ShownFire['owner'] => (id === PLAYER_ID ? 'me' : (m?.bots.find((b) => b.id === id)?.team ?? 'them'));
  const fires = (m?.fires ?? []).map((f) => ({ id: f.id, pos: f.pos, left: f.left, owner: teamOf(f.owner) }));
  const shields = (m ? (net ? net.visibleBots() : m.bots) : []).filter((b) => b.p.alive && b.p.shieldLeft > 0).map((b) => ({ ...(poses.get(b.id) ?? b.p), team: b.team }));
  skillView.update(worlds?.world ?? null, fires, shields, dt);
  crackleIn -= dt;
  if (crackleIn > 0 || dt <= 0) return;
  crackleIn = 0.36;
  for (const f of fires) sound.crackle(f.pos);
}

/** 지도에 그릴 내 앵커 사거리: 세워 둔 앵커, 들고 있으면 놓일 자리 */
function anchorRange(m: MatchState, p: PracticeState['player']): MapMarkers['range'] {
  const def = AGENTS[meFighter(m).agent].anchor;
  const pos = p.anchor?.pos ?? (p.anchorHeld ? anchorAim : null);
  if (!def || !p.alive || !pos) return null;
  return { pos, r: def.range, near: Math.hypot(pos[0] - p.x, pos[1] - p.y, pos[2] - p.z) <= def.range };
}

function anchorsOf(m: MatchState): ShownAnchor[] {
  return fighters(m).flatMap((f) => (f.p.anchor && f.p.alive ? [{ pos: f.p.anchor.pos, team: f.team }] : []));
}

/** 쳐 둔 트랩들(§P P-11). 상대 것은 가까울수록 진하지만 끝까지 반투명하고, 누가 걸려 있으면 또렷하다 */
function trapsOf(m: MatchState, poses: ReadonlyMap<number, BotPose>, cam: { x: number; z: number }): ShownTrap[] {
  const near = AGENTS.museong.trap!.near;
  const all = fighters(m);
  return all.flatMap((o) => (o.p.alive ? o.p.traps : []).map((t) => {
    const hit = all.find((f) => f.p.alive && f.p.snare?.owner === o.id && f.p.snare?.trap === t.id);
    // 내가 걸렸으면 줄이 눈앞을 가리지 않게 허리로 온다
    const at = hit && (hit.id === PLAYER_ID ? { x: prev.x, y: hit.p.y, z: prev.z } : (poses.get(hit.id) ?? hit.p));
    const far = wireDistance(t, cam.x, cam.z);
    return {
      a: t.a, b: t.b, team: o.team, off: t.cool > 0,
      victim: at ? [at.x, at.y + 0.9, at.z] as Vec3 : null,
      alpha: hit ? 1 : o.team === 'us' ? 0.9 : Math.max(0, Math.min(0.4, ((near - far) / near) * 0.7)),
    };
  }));
}

function snapBots(): void {
  const m = match();
  prevBots = new Map((m ? m.bots : []).map((b) => [b.id, { x: b.p.x, y: b.p.y, z: b.p.z }]));
}

/** 관전할 아군 봇(살아 있는 우리 팀). 없으면 null */
function spectateTarget(m: MatchState, next = false): Bot | null {
  const allies = m.bots.filter((b) => b.team === 'us' && b.p.alive);
  if (allies.length === 0) return null;
  let i = allies.findIndex((b) => b.id === spectateId);
  if (i < 0) i = 0;
  else if (next) i = (i + 1) % allies.length;
  spectateId = allies[i]!.id;
  return allies[i]!;
}

/** 경기 종료 슬로우 모션 엔딩(발로란트 스타일, 2.6초 후 결과 점수판으로 전환) */
const ENDING_DURATION = 2.6;
const ENDING_SLOW_SCALE = 0.22;
const ENDING_RAMP = 0.3;

interface EndingSequence {
  elapsed: number;
  duration: number;
  title: string;
  sub: string;
  win: boolean | null;
  stats?: { list: readonly FighterStats[]; myId: number; mvp: number | null };
}
let ending: EndingSequence | null = null;

function clearEnding(): void {
  ending = null;
  matchHud.hideEnding();
}

function finishEnding(): void {
  if (!ending) return;
  const done = ending;
  ending = null;
  matchHud.showResult(done.title, done.sub, done.win, done.stats);
}

/** 플레이어가 새로 놓였을 때(부활·라운드 시작) 카메라 관련 상태를 맞춘다 */
function resetView(full: boolean): void {
  const p = st.player;
  prev = { x: p.x, y: p.y + eyeHeight(p), z: p.z };
  prevDummies = st.dummies.map((d) => ({ x: d.x, z: d.z }));
  if (full) {
    controls.reset();
    clearEnding();
  }
  controls.crouch = false;
  // 온라인에서는 서버 상태의 방향이 태어나기 전 시점 입력으로 덮여 있어서 스폰 방향을 다시 구한다
  const m = match();
  const face = m && p.alive ? spawnYawAt(map, m.mode, p.x, p.z) : null;
  controls.setView(face ?? p.yaw, p.pitch);
  shownFov = VIEW.fovY;
  shownKickPitch = 0;
  shownKickYaw = 0;
  spectate = 0;
  damageFlash = 0;
  healFx.clear();
  warpFx.clear();
  shieldFx.clear();
  trapFx.update(0, 0);
  shakeLeft = 0;
  headHitAge = Infinity;
  deadFor = 0;
  deadShown = 0;
  deathCam = 0;
  deathFx.style.opacity = '0';
  spectateId = null;
  spectatingAllyId = null;
  deathLabel.classList.add('hidden');
  snapBots();
}

/** 봇전: 요원을 고른 다음 시작한다. 연습과 온라인·랭크전 화면은 바로 */
function chooseAgent(choice: MenuChoice, opts: MenuOptions = lastOptions): void {
  if (choice === 'online' || choice === 'ranked' || choice === 'practice') {
    startSession(choice, opts);
    return;
  }
  paused = true;
  const tdm = choice === 'tdm';
  const mate = (name: string, me: boolean): AgentTeammate => ({ name, me, bot: !me, agent: 'soldier', locked: !me });
  agentScreen.show({
    map: matchMapById(mapForMode(opts.map, tdm ? 'tdm' : 'bomb')).name,
    label: `${tdm ? '팀 데스매치' : choice === 'bomb-defend' ? '폭파 수비' : '폭파 공격'} · ${opts.teamSize}대${opts.teamSize}`,
    team: [mate(netClient.account?.nickname ?? '나', true), ...BOT_NAMES.us.slice(0, opts.teamSize - 1).map((n) => mate(n, false))],
    left: null,
    onLock: (id) => {
      agentScreen.hide();
      startSession(choice, opts, id);
    },
    onBack: openMenu,
  });
}

function startSession(choice: MenuChoice, opts: MenuOptions = lastOptions, agent: AgentId = 'soldier'): void {
  if (choice === 'online') {
    openOnline();
    return;
  }
  if (choice === 'ranked') {
    openRanked();
    return;
  }
  // 봇전·연습을 시작하면 매칭은 그만둔다(경기 중에 갑자기 넘어가지 않게)
  if (netClient.account?.lobby.queue) void netClient.request({ t: 'queueLeave' });
  lastChoice = choice;
  lastOptions = opts;
  mode = choice === 'practice' ? 'practice' : choice === 'tdm' ? 'tdm' : 'bomb';
  map = mode === 'practice' ? TEST_BOX_MAP : matchMapById(mapForMode(opts.map, mode));
  world = worldFromMap(map);
  view.setMap(map);
  seed += 1;
  if (mode === 'practice') {
    worlds = null;
    st = createPractice(map, seed);
  } else {
    worlds = matchWorlds(map);
    st = createMatch(map, mode, choice === 'bomb-defend' ? 'defend' : 'attack', seed, { teamSize: opts.teamSize, difficulty: opts.difficulty, agents: { 0: agent } });
  }
  const m = match();
  if (m && map.match) bombView.setBarriers(map.match.barriers[m.side]);
  effects.clearDecals();
  ultView.clear();
  botsView.clear();
  hud.closeWeaponPanel();
  mapOverlay.setMap(map);
  mapOverlay.close();
  spotter.reset();
  matchHud.setVisible(mode !== 'practice');
  matchHud.setOnline(false);
  gameChat.setEnabled(false);
  matchHud.hideResult();
  queued = [];
  killStreak = 0;
  aceTracker.reset();
  killBanner.clear();
  resetView(true);
  paused = false;
  const label = mode === 'practice' ? '연습' : `${mode === 'tdm' ? '팀 데스매치' : '폭파'} · ${opts.teamSize}대${opts.teamSize}`;
  void prepareMatch(label, m ? loadingTeams(m, BOT_SKILL[opts.difficulty].name, new Map()) : null, () => {
    if (!m) return;
    if (m.mode === 'bomb') {
      matchHud.showBanner('라운드 1', sideHint(m), 'info', 3);
    } else {
      matchHud.showBanner('팀 데스매치', `${opts.teamSize}대${opts.teamSize} · 먼저 ${TDM.killTarget}킬 · ${Math.round(TDM.timeLimit / 60)}분`, 'info', 3);
    }
    sound.roundStart();
  });
}

/** 로딩 화면이 떠 있나(봇 경기·연습은 그동안 멈춰 있다) */
let loading = false;
/** 로딩 도중 나가거나 새 경기를 시작하면 앞의 준비는 그만둔다 */
let loadingRun = 0;
/** 온라인은 서버 경기가 이미 시작됐으므로 꼭 필요한 준비가 끝난 뒤 이만큼만 더 준비한다(초). 남은 소리는 뒤에서 이어 굽는다 */
const ONLINE_EXTRA_LOAD = 1.5;

/** 두 팀을 보여 주는 최소 시간(초) */
const MIN_LOADING = 2;

/** 로딩 화면의 두 팀. ranks는 온라인에서 받은 닉네임 → 랭크 점수 */
function loadingTeams(m: MatchState, difficulty: string | null, ranks: ReadonlyMap<string, number | undefined>): LoadingInfo['teams'] {
  const agentName = (id: AgentId): string => AGENTS[id].name;
  const me = netClient.account;
  const others = (team: 'us' | 'them'): LoadingPlayer[] => m.bots.filter((b) => b.team === team).map((b) => ({
    name: b.name, me: false, bot: difficulty, rank: ranks.get(b.name) ?? null, agent: difficulty ? null : agentName(b.agent), face: b.agent,
  }));
  const attack = m.side === 'attack';
  const title = (ours: boolean): string => (m.mode !== 'bomb' ? (ours ? '우리 팀' : '상대 팀') : attack === ours ? '공격' : '수비');
  return {
    us: { title: title(true), players: [{ name: me?.nickname ?? '나', me: true, bot: null, rank: me?.rank ?? null, agent: agentName(meFighter(m).agent), face: meFighter(m).agent }, ...others('us')] },
    them: { title: title(false), players: others('them') },
  };
}

function stopLoading(): void {
  loadingRun++;
  loading = false;
  loadingScreen.hide();
}

/** 맵 그림·모델: 켜자마자 뒤에서 받아 두고, 경기 중이 아닐 때만 화면에 붙인다 */
let mapArt: 'loading' | 'ready' | 'shown' = 'loading';
function showMapArt(): void {
  if (mapArt !== 'ready') return;
  mapArt = 'shown';
  view.refreshMap();
}
void loadMapArt().then(() => {
  mapArt = 'ready';
});
/** 로딩 화면에서 맵 그림을 기다리는 최대 시간(초). 넘으면 예전 무늬로 시작한다 */
const MAP_ART_WAIT = { offline: 10, online: 3 } as const;

/** 경기 중에 처음 만들면 멈칫하는 것을 로딩 화면 뒤에서 모두 만든다(F2-13) */
async function prepareMatch(label: string, teams: LoadingInfo['teams'], onReady: () => void): Promise<void> {
  const run = ++loadingRun;
  loading = true;
  const shownAt = performance.now();
  loadingScreen.show({ map: map.name, label, teams });
  // 막대가 화면에 그려질 틈을 준다. 끊긴 준비면 false
  const breathe = async (): Promise<boolean> => {
    await new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0)));
    return run === loadingRun;
  };
  // 두 프레임이면 frame()이 캐릭터 모델까지 만들어 둔다
  if (!(await breathe()) || !(await breathe())) return;
  if (mapArt === 'loading') {
    await Promise.race([loadMapArt(), new Promise((res) => setTimeout(res, (net ? MAP_ART_WAIT.online : MAP_ART_WAIT.offline) * 1000))]);
    if (run !== loadingRun) return;
  }
  showMapArt();
  view.renderAerial(map);
  loadingScreen.reveal();
  loadingScreen.progress(0.15, '무기를 준비하는 중');
  if (!(await breathe())) return;
  viewModel.prepareAll(equippedSkins);
  loadingScreen.progress(0.35, '화면을 준비하는 중');
  if (!(await breathe())) return;
  warmScene();
  const deadline = net ? performance.now() + ONLINE_EXTRA_LOAD * 1000 : Infinity;
  loadingScreen.progress(0.6, '무기 그림을 준비하는 중');
  if (!(await breathe())) return;
  // 한 번에 30ms씩만 일하고 막대를 고친다
  const chunk = async (step: () => boolean, tell: () => void): Promise<boolean> => {
    for (let more = true; more && performance.now() < deadline; ) {
      const until = performance.now() + 30;
      while (more && performance.now() < until) more = step();
      tell();
      if (!(await breathe())) return false;
    }
    return true;
  };
  if (!(await chunk(warmKillPhoto, () => undefined))) return;
  if (!(await chunk(() => sound.bakeStep(), () => loadingScreen.progress(0.7 + 0.3 * sound.bakeProgress, '소리를 준비하는 중')))) return;
  loadingScreen.progress(1, '준비 완료');
  // 준비가 금방 끝나도 상대가 누구인지 볼 시간은 준다
  const rest = teams ? MIN_LOADING * 1000 - (performance.now() - shownAt) : 0;
  if (rest > 0) await new Promise((res) => setTimeout(res, rest));
  if (run !== loadingRun) return;
  loading = false;
  autoQuality.pause();
  // 첫 화면을 그린 다음에 걷는다
  if (!(await breathe())) return;
  loadingScreen.hide();
  onReady();
}

/** 셰이더·도형을 GPU에 올린다. 먼저 viewModel.prepareAll을 부른다 */
function warmScene(): void {
  needWarm = false;
  view.warm({ scene: viewModel.scene, camera: viewModel.camera });
  viewModel.releaseSpares();
  // 준비하느라 멈춘 시간은 프레임 측정에서 뺀다
  autoQuality.pause();
}

/** 게임 시작 전 로그인 화면(로그인해야 게임을 할 수 있다) */
let gate = false;
/** 메뉴에서 로그아웃: 서버에 접속해서 로그인 정보를 지운다 */
let pendingLogout = false;
function openGate(): void {
  gate = true;
  paused = true;
  menu.hide();
  onlineScreen.setGate(true, netClient.token !== null);
  onlineScreen.show();
  netClient.connect();
}

/** 로그인됐다: 메뉴로. 연결은 유지한다(게임을 켜 두면 친구에게 온라인으로 보인다) */
function finishGate(): void {
  gate = false;
  onlineScreen.setGate(false);
  onlineScreen.hide();
  openMenu();
}

/**
 * 화면을 안 보고 있으면(다른 앱·화면 꺼짐) 2분 뒤 연결을 끊어 서버가 쉴 수 있게 한다.
 * 온라인 경기 중이거나 남이 있는 로비에 있으면 끊지 않는다. 돌아오면 바로 다시 잇는다.
 */
const IDLE_DISCONNECT_MS = 120_000;
let idleTimer = 0;
let idleDropped = false;
// 와이파이가 돌아오면 기다리지 않고 바로 잇는다
window.addEventListener('online', () => {
  if (netLost.lost) netClient.reconnect();
});
document.addEventListener('visibilitychange', () => {
  clearTimeout(idleTimer);
  if (document.hidden) {
    idleTimer = window.setTimeout(() => {
      if (net || gate || (netClient.account?.lobby.members.length ?? 0) > 1 || netClient.account?.lobby.queue) return;
      if (netClient.status === 'idle') return;
      idleDropped = true;
      netClient.disconnect();
    }, IDLE_DISCONNECT_MS);
  } else if (netLost.lost) {
    netClient.reconnect();
  } else if (idleDropped) {
    idleDropped = false;
    netClient.connect();
  }
});

menu.onLogout = () => {
  sound.click();
  if (!netClient.token) {
    openGate();
    return;
  }
  pendingLogout = true;
  openGate();
  // 이미 로그인된 채로 연결돼 있으면(v0.9.0부터 연결 유지) 바로 로그아웃한다
  if (netClient.loggedIn) {
    netClient.logout();
    pendingLogout = false;
  }
};

/** 랭크전 화면(§O O-14) */
function openRanked(): void {
  paused = true;
  menu.hide();
  onlineScreen.hide();
  rankedScreen.show();
  queueBar.render();
  netClient.connect();
}

/** 지금 보이는 온라인 화면에 한 줄 알림 */
function notice(text: string): void {
  if (rankedScreen.visible) rankedScreen.message(text);
  else onlineScreen.error(text);
}

function openOnline(): void {
  paused = true;
  menu.hide();
  onlineScreen.show();
  netClient.connect();
}

/** 자동 매칭으로 잡힌 경기인가(끝나면 랭크전 화면으로 돌아간다) */
let matched = false;

/** 온라인 요원 선택 창이 떠 있나(아직 경기 전) */
let selecting = false;

/** 서버가 요원 선택 창을 열었거나, 우리 팀 누가 골랐다 */
function selectOnline(info: AgentSelectInfo): void {
  const team = info.team.map((p): AgentTeammate => ({ name: p.name, me: p.id === info.you, bot: false, agent: p.agent, locked: p.locked }));
  if (selecting) {
    agentScreen.update(team, info.left);
    return;
  }
  selecting = true;
  matched = info.matched;
  paused = true;
  stopLoading();
  const mine = agentScreen.show({
    map: matchMapById(info.map).name,
    label: `${info.ranked ? '랭크전 · ' : ''}${info.mode === 'bomb' ? '폭파' : '팀 데스매치'} · ${info.size}대${info.size}`,
    team,
    left: info.left,
    onPick: (id) => netClient.pickAgent(id, false),
    onLock: (id) => netClient.pickAgent(id, true),
  });
  netClient.pickAgent(mine, false);
}

/** 고르는 중에 경기가 취소됐다: 오던 화면으로 */
function cancelSelect(message: string | null): void {
  selecting = false;
  netLost.end();
  agentScreen.hide();
  if (matched) openRanked();
  else openOnline();
  if (message) notice(message);
}

/** 서버가 경기를 시작했다 */
function startOnline(info: MatchStartInfo): void {
  selecting = false;
  agentScreen.hide();
  mode = info.mode;
  map = matchMapById(info.map);
  world = worldFromMap(map);
  view.setMap(map);
  worlds = matchWorlds(map);
  net = new NetMatch(map, worlds, info);
  st = net.st;
  const m = net.st;
  if (map.match) bombView.setBarriers(map.match.barriers[m.side]);
  effects.clearDecals();
  ultView.clear();
  botsView.clear();
  hud.closeWeaponPanel();
  mapOverlay.setMap(map);
  mapOverlay.close();
  spotter.reset();
  matchHud.setVisible(true);
  matchHud.setOnline(true, info.matched);
  matchHud.hideResult();
  gameChat.setEnabled(true, netClient.account?.nickname ?? '');
  queued = [];
  killStreak = 0;
  aceTracker.reset();
  killBanner.clear();
  resetView(true);
  menu.hide();
  onlineScreen.hide();
  rankedScreen.hide();
  queueBar.setQueue(null);
  matched = info.matched;
  matchHud.setRankChange(null);
  paused = false;
  faceServer = info.resume === true;
  netLost.setAway([]);
  const n = info.roster.length / 2;
  const ranked = info.ranked ? '랭크전 · ' : '';
  void prepareMatch(`${ranked}${m.mode === 'bomb' ? '폭파' : '팀 데스매치'} · ${n}대${n}`, loadingTeams(m, null, new Map(info.roster.map((x) => [x.name, x.rank]))), () => {
    if (info.resume) {
      matchHud.showBanner('재접속', '하던 경기로 돌아왔습니다', 'info', 2);
      return;
    }
    matchHud.showBanner(
      `${ranked}${m.mode === 'bomb' ? '라운드 1' : '팀 데스매치'}`,
      m.mode === 'bomb' ? sideHint(m) : `${n}대${n} · 먼저 ${TDM.killTarget}킬`,
      'info', 3,
    );
    sound.roundStart();
  });
}

/** 잠깐 끊겼다가 같은 화면에서 다시 이어졌다: 준비한 것은 그대로 두고 경기 상태만 서버 것으로 새로 만든다 */
function resumeOnline(info: MatchStartInfo): void {
  net = new NetMatch(map, worlds!, info);
  st = net.st;
  queued = [];
  ultView.clear();
  resetView(true);
  faceServer = true;
  matchHud.showBanner('재접속', '하던 경기로 돌아왔습니다', 'info', 2);
}

/** 내가 경기에서 나간다(탈주) */
function leaveOnline(): void {
  netClient.leaveMatch();
  endOnline(null);
}

/** 경기가 끝났거나 나왔다: 로비 화면으로 */
function endOnline(message: string | null): void {
  if (!net) return;
  stopLoading();
  net = null;
  netLost.end();
  netLost.setAway([]);
  paused = true;
  killStreak = 0;
  killBanner.clear();
  hud.closeWeaponPanel();
  matchHud.hideResult();
  gameChat.setEnabled(false);
  exitBtn.textContent = '나가기';
  if (matched) openRanked();
  else onlineScreen.show();
  if (message) notice(message);
}

/** 메뉴에 있는 동안 킬로그 총 사진을 쉬엄쉬엄 미리 찍는다(처음 킬이 난 순간에 찍으면 멈칫한다). 남은 것은 로딩 화면에서 */
function warmKillPhotos(): void {
  if (!warmKillPhoto()) return;
  setTimeout(() => {
    if (paused) warmKillPhotos();
  }, 150);
}

function openMenu(): void {
  stopLoading();
  paused = true;
  killStreak = 0;
  killBanner.clear();
  hud.closeWeaponPanel();
  matchHud.hideResult();
  view.setMap(TWINROOF_MAP);
  menu.show(chooseAgent);
  warmKillPhotos();
}

function sideHint(m: MatchState): string {
  return m.side === 'attack' ? '공격 — 폭탄을 지점에 설치하라' : '수비 — 지점을 지키고 폭탄을 해체하라';
}

function tick(dt: number): void {
  if (paused) return;
  const p = st.player;
  prev = { x: p.x, y: p.y + eyeHeight(p), z: p.z };
  prevDummies = st.dummies.map((d) => ({ x: d.x, z: d.z }));
  snapBots();
  // 끊긴 동안은 멈춰 있는다. 그동안 누른 버튼은 돌아올 때 resetView가 비운다
  if (netLost.lost) return;
  const mm = match();
  // 폭파 모드에서 죽은 뒤: 관전 문구를 누르면 다른 아군으로 바꾼다
  if (mm && mm.mode === 'bomb' && !p.alive && hud.takeSpectateTap()) spectateTarget(mm, true);
  if (mode === 'practice' && !p.alive) {
    deadFor += dt;
    if (deadFor >= PRACTICE.respawnDelay) {
      respawnPlayer(st, map);
      resetView(true);
    }
  }
  const alive = st.player.alive;
  const inp: PracticeInput = {
    moveX: alive ? controls.moveX : 0,
    moveY: alive ? controls.moveY : 0,
    yaw: controls.yaw,
    pitch: controls.pitch,
    jump: controls.takePressed('jump'),
    skill: controls.takePressed('skill'),
    recall: controls.takePressed('recall'),
    ult: controls.takePressed('ult'),
    crouch: controls.crouch,
    fire: controls.heldForTick('fire', 'fire2'),
    reload: controls.takePressed('reload'),
    switchWeapon: false,
    selectSlot: slotBar.takeSlot(st.loadout, controls.takePressed('knife')),
    scope: controls.takePressed('scope'),
    throwHeld: false,
    selectThrow: slotBar.takeThrow(),
  };
  const m = match();
  if (m && inp.ult) explainUlt(m);
  // 구매·되팔기·버리기·줍기(한 번짜리)
  const items = { ...NO_ITEM_INPUT, ...shop.take(), ...itemButtons.take() };
  let events: MatchEvent[];
  if (net) {
    events = net.tick({ ...inp, ...items, bombHeld: controls.isHeld('bomb') }, dt);
    netClient.sendInputs(net.takeOutbox(2));
    events.push(...net.takeEvents());
    net.interpolate(performance.now() / 1000);
  } else {
    events = m && worlds
      ? stepMatch(map, worlds, m, { ...inp, ...items, bombHeld: controls.isHeld('bomb') }, dt)
      : stepPractice(world, st, inp, dt);
  }
  for (const e of events) {
    if (e.type === 'step') continue; // 눈높이는 엔진(player.ts eyeStep)이 부드럽게 옮긴다
    if (e.type === 'roundStart' || e.type === 'respawn') resetView(false);
    // 순간이동: 옛 자리에서 미끄러져 오지 않게
    if (e.type === 'anchor' && e.act === 'teleport' && e.id === PLAYER_ID) {
      const p = st.player;
      prev = { x: p.x, y: p.y + eyeHeight(p), z: p.z };
    }
    // 결투장으로 가거나 돌아오면 보는 쪽도 바뀐다
    if (e.type === 'duel' && (e.a === PLAYER_ID || e.b === PLAYER_ID)) {
      if (e.act === 'start') {
        duelYaw = controls.yaw;
        controls.setView(e.a === PLAYER_ID ? 0 : Math.PI, 0);
      } else if (st.player.alive) controls.setView(duelYaw, 0);
      ultHud.play('rift');
    }
    if (e.type === 'botRespawn') {
      const b = m?.bots.find((x) => x.id === e.id);
      if (b) prevBots.set(b.id, { x: b.p.x, y: b.p.y, z: b.p.z });
    }
    queued.push(e);
  }
  // 표식·결투장으로 옮겨 갔으면 그 사이를 미끄러지지 않게
  if (Math.hypot(st.player.x - prev.x, st.player.z - prev.z) > 1.5) prev = { x: st.player.x, y: st.player.y + eyeHeight(st.player), z: st.player.z };
  // 봇 발소리(달릴 때, 위치 소리)
  if (m) {
    for (const b of m.bots) {
      const pb = prevBots.get(b.id);
      if (!b.p.alive || b.p.gait !== 'run' || !b.p.grounded || !pb) continue;
      const d = (botSteps.get(b.id) ?? 0) + Math.hypot(b.p.x - pb.x, b.p.z - pb.z);
      if (d > 2.1) {
        botSteps.set(b.id, 0);
        sound.footstep([b.p.x, b.p.y, b.p.z], 0.22);
      } else botSteps.set(b.id, d);
    }
  }
  // 발소리: 달릴 때만(F5, F1-3)
  if (st.player.alive && st.player.gait === 'run' && st.player.grounded) {
    footDist += Math.hypot(st.player.x - prev.x, st.player.z - prev.z);
    if (footDist > 2.1) {
      footDist = 0;
      sound.footstep(null, 0.1);
    }
  }
}

const tmpV = new THREE.Vector3();

/** 봇이 쏜 탄이 사람 몸에 맞았다: 맞은 자리에 피격 입자, 맞은 봇은 움찔(나는 카메라라 입자를 그리지 않는다) */
function bloodAt(m: MatchState, shooter: number, from: Vec3, at: Vec3, head: boolean): void {
  const dx = at[0] - from[0];
  const dz = at[2] - from[2];
  const len = Math.hypot(dx, dz) || 1;
  const cam = view.camera.position;
  if (Math.hypot(at[0] - cam.x, at[1] - cam.y, at[2] - cam.z) < 1.2) return;
  effects.addBlood(at, dx / len, dz / len, head);
  let best: number | null = null;
  let bestD = 1.2;
  for (const b of m.bots) {
    if (b.id === shooter) continue;
    const d = Math.hypot(b.p.x - at[0], b.p.z - at[2]);
    if (d < bestD) {
      bestD = d;
      best = b.id;
    }
  }
  if (best !== null) botsView.flinch(best, dx, dz);
}
const muzzle = new THREE.Vector3();

function hurt(damage: number): void {
  damageFlash = Math.max(damageFlash, damageFlashOpacity(damage));
  damageFresh = true;
}

function reasonText(reason: RoundReason, win: boolean): string {
  switch (reason) {
    case 'elimination':
      return win ? '적 전멸' : '전멸';
    case 'time':
      return '시간 종료';
    case 'bomb':
      return '폭탄 폭발';
    case 'defuse':
      return '폭탄 해체';
  }
}

function handle(e: MatchEvent): void {
  const m = match();
  switch (e.type) {
    case 'shot': {
      const skin = equippedSkinFor(equippedSkins, e.weapon);
      viewModel.fire();
      sound.shot(e.weapon, null, skin.soundPreset, e.pellets.length);
      sound.cycleAction(e.weapon, WEAPONS[e.weapon].mode);
      viewModel.muzzleWorld(view.camera, muzzle);
      e.pellets.forEach((pl, i) => {
        for (const h of pl.holes) effects.addImpact(h.point, h.normal);
        if (pl.normal) effects.addImpact(pl.end, pl.normal);
        if (e.weapon === 'blades') effects.addBlade(viewModel.muzzleWorld(view.camera, muzzle, i), pl.end);
        else if (e.tracer && i === 0) effects.addTracer(muzzle, pl.end, false, e.weapon === 'opus' ? 0xffd76a : skin.tracerColor);
      });
      break;
    }
    case 'dash':
      if (e.id === PLAYER_ID) {
        sound.cancelFoley();
        dashFx = DASH_FX.time;
      }
      sound.dash(e.id === PLAYER_ID ? null : e.pos);
      break;
    case 'anchor': {
      const mine = e.id === PLAYER_ID;
      const team = mine ? 'us' : (m?.bots.find((b) => b.id === e.id)?.team ?? 'them');
      sound.anchor(e.act, mine ? null : e.pos);
      if (e.act !== 'teleport') break;
      // 떠난 자리에서도 들리고 보인다
      if (!mine) sound.anchor(e.act, e.from);
      anchorsView.pulse(e.from, team);
      anchorsView.pulse(e.pos, team);
      if (mine) {
        sound.cancelFoley();
        dashFx = DASH_FX.time;
        warpFx.play();
      }
      break;
    }
    case 'trap': {
      const mine = e.id === PLAYER_ID;
      const ours = mine || m?.bots.find((b) => b.id === e.id)?.team === 'us';
      const me = e.victim === PLAYER_ID;
      // 우리 팀 트랩에 걸리거나 내 트랩이 부서지면 멀리서도 들린다
      sound.trap(e.act, me || (mine && e.act !== 'concuss') || (ours && e.act === 'catch') ? null : e.pos);
      if (me && e.act === 'concuss') sound.tinnitus(AGENTS.museong.trap!.concuss + 0.6);
      if (e.act === 'break' && e.by === PLAYER_ID) hud.hitMarker(false, false);
      break;
    }
    case 'shield': {
      const mine = e.id === PLAYER_ID;
      sound.shield(e.act, mine ? null : e.pos);
      if (e.act !== 'block') break;
      if (mine) shieldFx.block();
      else skillView.burst(e.pos, m?.bots.find((b) => b.id === e.id)?.team ?? 'them');
      break;
    }
    case 'ult': {
      const agent = m && fighters(m).find((f) => f.id === e.id)?.agent;
      const id = agent ? AGENTS[agent].ult?.id : undefined;
      const mine = e.id === PLAYER_ID;
      if (e.act !== 'equip') sound.ult(e.act === 'ready' ? 'aim' : e.act, mine ? null : e.pos);
      else if (id === 'blades' || id === 'opus' || id === 'rocket') sound.ult(id, mine ? null : e.pos);
      if (e.act === 'mark') {
        ultView.ignite(e.pos, mine ? 'us' : (m?.bots.find((b) => b.id === e.id)?.team ?? 'them'));
        if (mine) ultHud.play('ignite');
      }
      if (!mine) break;
      if (e.act === 'mark') ultHud.notice('15초 동안 죽어도 이 자리에서 되살아나', 2.5);
      else if (e.act === 'equip' && id === 'blades') ultHud.notice('톡 누르면 하나 · 꾹 누르면 남은 것 전부', 2.5);
      break;
    }
    case 'undying': {
      const f = m && fighters(m).find((x) => x.id === e.id);
      const mine = e.id === PLAYER_ID;
      // 킬이 아니라서 킬 배너·킬 소리·점수는 없고 킬로그에만 남는다
      if (e.entry) matchHud.kill(e.entry, 0);
      const yaw = f?.p.yaw ?? 0;
      ultView.dissolve(e.pos, yaw, f?.team ?? 'them');
      sound.ult('down', mine ? null : e.pos);
      sound.ult('back', mine ? null : e.mark);
      if (mine) ultHud.play('life');
      else ultView.assemble(e.mark, yaw, f?.team ?? 'them');
      break;
    }
    case 'duel': {
      const mine = e.a === PLAYER_ID || e.b === PLAYER_ID;
      const at = m?.duels.find((d) => d.a === e.a)?.posB;
      if (mine || at) sound.ult(e.act === 'start' ? 'duel' : 'return', mine ? null : at!);
      break;
    }
    case 'blast':
      effects.addPaintBlast(e.pos, e.normal);
      ultView.splat(worlds?.world ?? world, e.pos, e.normal);
      shakeFrom(e.pos, ULT.rocket.radius * 3);
      sound.explode(e.pos);
      sound.ult('splat', e.pos);
      break;
    case 'field':
      sound.ult('field', e.pos);
      break;
    case 'reveal':
      if (e.team === 'us') {
        botsView.reveal(e.spots);
        revealed = e.spots.map((s) => ({ id: s.id, x: s.pos[0], z: s.pos[2], seen: true }));
        revealLeft = ULT.scan.show;
      }
      sound.ult('reveal', null);
      break;
    case 'ignite':
      sound.ignite(e.pos);
      break;
    case 'anchorHit': {
      const mine = e.id === PLAYER_ID;
      const team = mine ? 'us' : (m?.bots.find((b) => b.id === e.id)?.team ?? 'them');
      // 내 앵커가 부서지면 멀리서도 알 수 있게
      sound.anchor(e.broken ? 'broken' : 'hit', e.broken && mine ? null : e.pos);
      if (e.broken) anchorsView.pulse(e.pos, team);
      if (e.by === PLAYER_ID) hud.hitMarker(false, false);
      break;
    }
    case 'swing':
      viewModel.melee();
      sound.swing();
      break;
    case 'hit': {
      const head = e.zone === 'head';
      hud.hitMarker(head, e.killed);
      if (e.killed) {
        killStreak += 1;
        myKills.add(e.targetId);
        const activeSkin = equippedSkinFor(equippedSkins, currentWeapon(st.loadout).id);
        // 5킬부터(오버킬 포함)는 킬마다 에이스 소리가 처음부터 다시 난다
        sound.hit(head, killStreak < ACE_KILLS, killStreak, activeSkin.killSound, e.source === 'knife');
        if (killStreak >= ACE_KILLS) sound.ace(activeSkin.killSound);
        killBanner.setSkin(e.source === 'opus' ? 'opus' : activeSkin.killBanner);
        killBanner.show(killStreak, head);
      } else {
        sound.hit(head, false, 1, 'default', e.source === 'knife');
      }
      if (m) botsView.flashHit(e.targetId);
      else dummiesView.flashHit(e.targetId);
      // 피격 입자·움찔(§H1-1): 내 눈에서 맞은 자리 쪽으로(무적이라 피해 0이면 피도 없다)
      if (e.source !== 'grenade' && e.source !== 'fire' && e.damage > 0) {
        const dx = e.point[0] - view.camera.position.x;
        const dz = e.point[2] - view.camera.position.z;
        const len = Math.hypot(dx, dz) || 1;
        effects.addBlood(e.point, dx / len, dz / len, head);
        if (m) botsView.flinch(e.targetId, dx, dz);
      }
      tmpV.set(e.point[0], e.point[1] + 0.25, e.point[2]).project(view.camera);
      if (tmpV.z < 1) {
        const [x, y] = Hud.toDesign(((tmpV.x + 1) / 2) * canvas.clientWidth, ((1 - tmpV.y) / 2) * canvas.clientHeight, fit);
        hud.damageNumber(x, y, e.damage, head);
      }
      break;
    }
    case 'empty':
      sound.empty();
      break;
    case 'shellIn':
      sound.foley('shell', e.weapon);
      break;
    case 'reloadStart':
      break;
    case 'reloadEnd': {
      // 탄창식은 동작에 맞춰 이미 났다(reloadCues). 한 발씩 넣는 총은 다 채웠을 때 펌프를 한 번 당긴다
      const w = currentWeapon(st.loadout);
      if (WEAPONS[e.weapon].reloadPerShell && w.id === e.weapon && (w.mag >= WEAPONS[e.weapon].magSize || w.reserve <= 0)) {
        sound.foley('boltBack', e.weapon, 0.08);
        sound.foley('boltForward', e.weapon, 0.24);
      }
      break;
    }
    case 'switch':
      sound.cancelFoley();
      sound.click();
      break;
    case 'throwSelect':
      sound.click();
      break;
    case 'scope':
      sound.click(2400, 0.15);
      break;
    case 'throw':
      sound.throwWhoosh();
      break;
    case 'bounce':
      sound.bounce(e.pos);
      break;
    case 'explode':
      effects.addExplosion(e.pos);
      shakeFrom(e.pos, GRENADE.radius * 2);
      sound.explode(e.pos);
      break;
    case 'smokeStart':
      sound.smoke(e.pos);
      break;
    case 'flash':
      effects.addFlashBurst(e.pos);
      if (e.duration > 0) {
        tmpV.set(e.pos[0], e.pos[1], e.pos[2]).applyMatrix4(view.camera.matrixWorldInverse);
        const behind = tmpV.z > -0.05;
        tmpV.applyMatrix4(view.camera.projectionMatrix);
        const o = flashOrigin(tmpV.x, tmpV.y, behind);
        hud.flashBurst(o.x, o.y);
      }
      sound.flashbang(e.pos);
      sound.ring(e.duration);
      break;
    case 'playerHurt':
      hurt(e.damage);
      if (e.from) {
        const a = Math.atan2(-(e.from[0] - view.camera.position.x), -(e.from[2] - view.camera.position.z));
        hud.damageFrom(a - controls.yaw);
        // a - yaw > 0이면 왼쪽에서 맞았다
        if (e.head) headHitSide = Math.sin(a - controls.yaw) > 0 ? -1 : 1;
      }
      if (e.head) headHitAge = 0;
      break;
    case 'botShot': {
      const isSpectated = spectatingAllyId !== null && e.id === spectatingAllyId;
      const enemy = m?.bots.find((b) => b.id === e.id)?.team === 'them';
      if (isSpectated) {
        viewModel.fire();
        sound.shot(e.weapon, null, 'default', e.pellets.length);
      } else {
        sound.shot(e.weapon, e.origin, 'default', e.pellets.length);
        effects.addMuzzleFlash(e.origin, enemy);
      }
      muzzle.set(e.origin[0], e.origin[1], e.origin[2]);
      e.pellets.forEach((pl, i) => {
        for (const h of pl.holes) effects.addImpact(h.point, h.normal);
        if (pl.normal) effects.addImpact(pl.end, pl.normal);
        if (e.weapon === 'blades') effects.addBlade(muzzle, pl.end);
        else if (e.tracer && i === 0) effects.addTracer(muzzle, pl.end, enemy);
        if (m) for (const f of pl.flesh ?? []) bloodAt(m, e.id, e.origin, f.point, f.zone === 'head');
      });
      break;
    }
    case 'land':
      if (e.damage > 0) hurt(e.damage);
      if (e.drop > 0.6) sound.land(e.drop);
      break;
    case 'death': {
      killStreak = 0;
      if (mode === 'bomb') controls.setView(controls.yaw, -0.55);
      break;
    }
    case 'kill': {
      botsView.die(e.victimId, e.entry.head);
      matchHud.refreshTable();
      const mine = myKills.delete(e.victimId);
      const aceRes = m ? aceTracker.record(e.entry, m.mode) : { streak: 0, isAce: false };
      matchHud.kill(e.entry, aceRes.streak);
      if (aceRes.isAce) {
        matchHud.showAce(e.entry.killer);
        // 내 에이스 소리는 명중(hit) 때 이미 났다
        if (!mine) sound.otherAce();
      }
      if (e.victimId === PLAYER_ID && e.entry.killerTeam !== null) {
        killStreak = 0;
      }
      break;
    }
    case 'roundStart':
      killStreak = 0;
      aceTracker.reset();
      killBanner.clear();
      if (!m) break;
      if (map.match) bombView.setBarriers(map.match.barriers[m.side]);
      effects.clearDecals();
  ultView.clear();
      sound.roundStart();
      matchHud.showBanner(
        e.round > BOMB_MODE.regulationRounds ? `연장 라운드 ${e.round}` : `라운드 ${e.round}`,
        e.round === BOMB_MODE.halfRounds + 1 ? `진영 교대 · ${sideHint(m)}` : sideHint(m),
        'info', 3,
      );
      break;
    case 'live':
      matchHud.showBanner('시작', '', 'info', 1.2);
      break;
    case 'roundEnd': {
      const win = e.winner === 'us';
      sound.roundEnd(win);
      matchHud.showBanner(win ? '라운드 승리' : '라운드 패배', reasonText(e.reason, win), win ? 'win' : 'lose', BOMB_MODE.endTime - 0.3);
      break;
    }
    case 'matchEnd': {
      if (!m) break;
      const unit = m.mode === 'tdm' ? '킬' : '라운드';
      const outcome: EndingOutcome = e.winner === 'draw' ? 'draw' : e.winner === 'us' ? 'win' : 'lose';
      const title = outcome === 'draw' ? '무승부' : outcome === 'win' ? '승리' : '패배';
      const sub = `${m.score.us} : ${m.score.them} ${unit}`;
      const list = Object.values(m.stats.byId);
      ending = {
        elapsed: 0,
        duration: ENDING_DURATION,
        title,
        sub,
        win: outcome === 'draw' ? null : outcome === 'win',
        stats: { list, myId: PLAYER_ID, mvp: mvpOf(list, e.winner) },
      };
      matchHud.showEnding(outcome, sub, finishEnding);
      sound.matchEnd(outcome);
      break;
    }
    case 'planted':
      sound.planted();
      matchHud.showBanner('폭탄 설치됨', `${e.site} 지점 · ${BOMB_MODE.bombTimer}초 뒤 폭발`, 'info', 2.5);
      break;
    case 'defused':
      sound.defused();
      break;
    case 'bombExplode':
      effects.addExplosion(e.pos, 3.5);
      shakeFrom(e.pos, 45);
      sound.explode(e.pos, true);
      break;
    case 'bombPickup':
    case 'pickup':
      if (e.id === PLAYER_ID) sound.click(1400, 0.3);
      break;
    case 'heal':
      if (e.id === PLAYER_ID) {
        sound.heal();
        healFx.play();
      }
      break;
    case 'buy':
    case 'sell':
    case 'weaponDrop':
      if (e.id === PLAYER_ID) sound.click(e.type === 'sell' ? 1100 : 1600, 0.25);
      break;
    default:
      break;
  }
}

function onResize(): void {
  // 창 크기가 아니라 실제 캔버스 크기를 쓴다: 둘이 다르면 HUD 조준선만 3D 화면 가운데에서 벗어난다(줌 조준점은 화면 가운데 고정이라 맞다)
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  view.resize(w, h);
  fit = applyDesignFit(hudRoot, w, h);
  applyDesignFit(settingsScreen.root, w, h);
  applyDesignFit(buttonEditor.root, w, h);
}
window.addEventListener('resize', onResize);
// 전체화면·내비게이션 바처럼 resize 알림이 늦거나 빠져도 캔버스가 바뀌면 바로 다시 맞춘다
new ResizeObserver(onResize).observe(canvas);
onResize();

const STEP = 1 / SIM.tickRate;
let acc = 0;
let last = performance.now();
let frames = 0;
let fpsWindowStart = last;
/** 메뉴→경기로 넘어온 첫 프레임에 셰이더를 미리 만든다(교전 시작 순간 멈춤 방지) */
let needWarm = true;

settings.subscribe((s) => {
  controls.sensX = s.sensX;
  controls.sensY = s.sensY;
  controls.applyLayout(s.buttons);
  const usePc = wantsPc(s.input);
  if (pc.active !== usePc) pc.setActive(usePc);
  pc.sens = s.mouseSens;
  gyro.setEnabled(s.gyro && !usePc);
  hud.setCrosshairStyle(s.crosshair);
  botsView.setEnemyOutline(s.enemyOutline);
  sound.setVolume(s.volume / 100);
  fpsLabel.classList.toggle('hidden', !s.showFps);
  applyGraphics();
});

function frame(now: number): void {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  if (net || netLost.lost) {
    // 멈칫한 프레임을 끊김으로 세지 않게 한 프레임은 0.1초까지만
    const act = netLost.update(netLost.lost ? elapsed : Math.min(0.1, elapsed));
    if (act === 'expired') {
      const text = '연결이 끊겨 경기에서 나갔습니다(탈주 처리)';
      if (selecting) cancelSelect(text);
      else endOnline(text);
    } else if (act === 'reconnect') {
      netLost.begin();
      netClient.reconnect();
    }
  }
  last = now;
  pc.update(!paused && !loading, settingsOpen || buttonEditor.isOpen || shop.open || hud.weaponPanelOpen || gameChat.isOpen || ending !== null || matchHud.resultOpen, net !== null);
  if (paused) {
    acc = 0;
    hudRoot.classList.add('hidden');
    effects.group.visible = false;
    dummiesView.group.visible = false;
    bombView.group.visible = false;
    botsView.group.visible = false;
    needWarm = true;
    autoQuality.pause();
    requestAnimationFrame(frame);
    return;
  }
  hudRoot.classList.remove('hidden');
  effects.group.visible = true;
  dummiesView.group.visible = true;
  bombView.group.visible = true;
  botsView.group.visible = true;
  // 자이로(F2-5): 쌓인 회전을 시점에 더한다(줌 중에는 줌 감도도)
  const gy = gyro.take();
  if (settings.value.gyro && !pc.active && !settingsOpen && !buttonEditor.isOpen) {
    const k = settings.value.gyroSens * controls.lookScale;
    controls.yaw += gy.yaw * k;
    controls.pitch = clampPitch(controls.pitch + gy.pitch * k);
  }
  // 자동 그래픽(F2-8): 끊기면 해상도를 조금씩 낮추고 여유가 생기면 되돌린다
  if (settings.value.graphics === 'auto' && !loading && autoQuality.frame(now)) applyGraphics();
  // 발로란트 스타일 경기 종료 슬로우 모션: 0.3초 동안 1.0 → 0.22로 감속, 2.6초 후 결과 화면으로 전환
  let slowScale = 1;
  let endingZoom = 0;
  if (ending) {
    ending.elapsed += elapsed;
    const ramp = Math.min(1, ending.elapsed / ENDING_RAMP);
    slowScale = 1 - ramp * (1 - ENDING_SLOW_SCALE);
    endingZoom = Math.min(1, ending.elapsed / 0.55) * 4.5;
    if (ending.elapsed >= ending.duration) {
      finishEnding();
      slowScale = 1;
      endingZoom = 0;
    }
  }
  const simElapsed = elapsed * slowScale;

  // 설정·버튼 편집 중: 연습·봇 경기는 멈춘다(온라인은 계속, 입력만 없음)
  const frozen = (settingsOpen || buttonEditor.isOpen || loading || pc.stopped) && !net;
  acc = frozen ? 0 : acc + simElapsed;
  let steps = 0;
  while (acc >= STEP && steps < 8) {
    tick(STEP);
    acc -= STEP;
    steps++;
  }
  if (steps === 8) acc = 0;
  const a = paused ? 1 : acc / STEP;
  const p = st.player;
  const l = st.loadout;
  const w = currentWeapon(l);
  const def = WEAPONS[w.id];
  const m = match();

  const kr = 1 - Math.exp(-simElapsed / RECOIL_FX.smoothTime);
  shownKickPitch += (w.kickPitch - shownKickPitch) * kr;
  shownKickYaw += (w.kickYaw - shownKickYaw) * kr;
  // 줌은 화면 가운데 원 안만 확대한다(바깥은 그대로). 감도는 배율만큼 낮춘다
  const zoom = p.alive ? scopeZoom(l) : null;
  // 소총: 과하지 않은 완만한 ADS 줌(~1.13배, 부드럽게 보간) + 총기 중앙 조준. 저격: 원형 스코프
  const fullZoom = zoom !== null && def.scopeStyle === 'full';
  const visualZoom = fullZoom ? 1 + (zoom - 1) * 0.52 : 1;
  const targetFov = (fullZoom ? (2 * Math.atan(Math.tan((VIEW.fovY * Math.PI) / 360) / visualZoom) * 180) / Math.PI : VIEW.fovY + (dashFx > 0 ? DASH_FX.fov : 0)) - endingZoom;
  dashFx = Math.max(0, dashFx - elapsed);
  shownFov += (targetFov - shownFov) * (1 - Math.exp(-elapsed / 0.08));
  const fov = shownFov;
  controls.lookScale = zoom ? settings.value.scopeSens / zoom : 1;
  // 에임 어시스트(F2-6): 조준선이 보이는 상대 몸 위면 드래그 감도를 낮춘다(화면 전용)
  controls.assist = 1;
  if (settings.value.aimAssist && !pc.active && m && worlds && p.alive) {
    // 연막 너머 적은 뺀다: 감도가 느려지는 것으로 위치가 드러나지 않게
    const eye: Vec3 = [p.x, p.y + eyeHeight(p), p.z];
    const foes = m.bots.filter((b) => b.team === 'them' && sameRealm(p, b.p) && !throughSmoke(st.smokes, eye, [b.p.x, b.p.y + 1.1, b.p.z])).map((b) => b.p);
    if (aimOnTarget(worldOf(worlds.world, p), p.x, p.y + eyeHeight(p), p.z, controls.yaw, controls.pitch, foes, AIM_ASSIST.inflate, AIM_ASSIST.maxRange)) controls.assist = AIM_ASSIST.slow;
  }
  // 봇 위치 보간
  const poses = new Map<number, BotPose>();
  if (m) {
    for (const b of m.bots) {
      let pb = prevBots.get(b.id) ?? b.p;
      if (Math.hypot(b.p.x - pb.x, b.p.y - pb.y, b.p.z - pb.z) > 2) pb = b.p; // 순간이동
      poses.set(b.id, {
        x: pb.x + (b.p.x - pb.x) * a, y: pb.y + (b.p.y - pb.y) * a, z: pb.z + (b.p.z - pb.z) * a,
        speed: Math.hypot(b.p.vx, b.p.vz),
      });
    }
  }
  // 폭파 모드에서 죽으면: 살아 있는 아군 봇 시점(교체 버튼으로 바꾼다). 아군이 없으면 죽은 자리 위에서 내려다본다(D2-14)
  const dead = mode === 'bomb' && !p.alive;
  deadShown = dead ? deadShown + simElapsed : 0;
  const ally = dead && m && deadShown > 1.5 ? spectateTarget(m) : null;
  spectatingAllyId = ally ? ally.id : null;
  // 처음 1.5초는 사망 연출(§H1-4), 그다음 아군 시점이나 위에서 내려다보기
  const spectating = dead && !ally && deadShown > 1.5;
  spectate = spectating ? Math.min(1, spectate + simElapsed / 0.6) : 0;
  const yaw = p.alive || spectating ? controls.yaw : p.yaw;
  const pitch = p.alive || spectating ? controls.pitch : p.pitch;
  const lift = spectate * spectate * (3 - 2 * spectate);
  const allyPose = ally ? poses.get(ally.id) : undefined;
  // 온라인: 서버가 내 위치를 고친 만큼을 화면에서 부드럽게 녹인다(v0.10.2)
  const corr = net ? net.correction(elapsed) : null;
  const cx = corr && p.alive ? corr.x : 0;
  const cy = corr && p.alive ? corr.y : 0;
  const cz = corr && p.alive ? corr.z : 0;
  const cam: CameraPose = ally && allyPose
    ? { x: allyPose.x, y: allyPose.y + eyeHeight(ally.p), z: allyPose.z, yaw: ally.p.yaw, pitch: ally.p.pitch }
    : {
      x: prev.x + (p.x - prev.x) * a + cx + Math.sin(yaw) * 2.5 * lift,
      y: prev.y + (p.y + eyeHeight(p) - prev.y) * a + cy + 4 * lift,
      z: prev.z + (p.z - prev.z) * a + cz + Math.cos(yaw) * 2.5 * lift,
      yaw: yaw + shownKickYaw,
      pitch: pitch + shownKickPitch,
    };
  // 사망 연출(§H1-4): 쓰러지듯 낮아지며 옆으로 기울고 화면이 검붉어진다. 관전으로 넘어가면 걷힌다
  deathCam = p.alive ? 0 : deathCam + simElapsed;
  const dc = Math.min(1, deathCam / 0.6);
  const tilt = ally ? 0 : dc * dc * (3 - 2 * dc) * (1 - lift);
  if (!ally && tilt > 0) {
    cam.y -= 1.0 * tilt;
    cam.roll = 0.42 * tilt;
  }
  const deathTint = ally || p.alive ? 0 : Math.min(1, dc * 1.5) * (1 - lift * 0.7);
  // 안 보일 때는 아예 숨겨 화면 전체 크기의 막을 합성하지 않는다
  deathFx.style.visibility = deathTint > 0 ? 'visible' : 'hidden';
  deathFx.style.opacity = deathTint.toFixed(3);
  if (shakeLeft > 0) {
    shakeLeft = Math.max(0, shakeLeft - simElapsed);
    const s = shakePower * (shakeLeft / SHAKE_TIME) ** 2;
    const t = now / 1000;
    cam.pitch += Math.sin(t * 83) * s;
    cam.yaw += Math.sin(t * 71 + 1) * s * 0.7;
    cam.roll = (cam.roll ?? 0) + Math.sin(t * 59 + 2) * s;
  }
  // 뚝배기를 맞으면 홱 젖혀진다(관전 중인 아군 화면은 그대로)
  if (!ally) {
    const kick = headHitKick(headHitAge, headHitSide);
    cam.pitch += kick.pitch;
    cam.roll = (cam.roll ?? 0) + kick.roll;
  }
  headHitAge += simElapsed;
  hud.setSpectate(ally ? `관전 중: ${ally.name} · ${isPc() ? '클릭하면' : '눌러서'} 다른 아군` : null);
  if (ally) deathLabel.classList.add('hidden');
  // 뇌진탕: 화면이 천천히 기울며 울렁거린다(조준점은 그대로)
  const dizzy = p.alive ? Math.min(1, p.concuss / 0.6) : 0;
  if (dizzy > 0) cam.roll = (cam.roll ?? 0) + Math.sin(now / 420) * 0.05 * dizzy;
  view.setPose(cam, fov + Math.sin(now / 310) * 2.2 * dizzy);
  sound.setListener(cam.x, cam.y, cam.z, cam.yaw);

  const events = queued;
  queued = [];
  for (const e of events) handle(e);

  dummiesView.update(st.dummies, st.dummies.map((d, i) => {
    const pd = prevDummies[i] ?? d;
    return { x: pd.x + (d.x - pd.x) * a, z: pd.z + (d.z - pd.z) * a };
  }), simElapsed);
  if (m) {
    const coverOf = (b: Bot): Cover => {
      const ps = poses.get(b.id) ?? b.p;
      return allyCover.get(b.id, now / 1000, world.boxes, st.smokes, [cam.x, cam.y, cam.z], ps.x, ps.y, ps.z);
    };
    // 다른 차원(결투장)에 있는 사람은 안 보인다
    const viewer = ally ? ally.p : p;
    botsView.update(net ? net.visibleBots() : m.bots, poses, simElapsed, coverOf, (b) => b.id === ally?.id || !sameRealm(viewer, b.p));
  } else {
    botsView.update([], poses, simElapsed, () => 'off', () => false);
  }
  updateSkillView(m, poses, simElapsed);
  updateUltView(m, poses, ally ? ally.p : p, ally ? ally.id : null, simElapsed);
  effects.sync(st.projectiles, st.smokes, simElapsed, view.camera);
  if (l.throwArmed && p.alive) {
    const start = launch(0, l.throwType, p.x, p.y + eyeHeight(p), p.z, controls.yaw, controls.pitch, p.vx, p.vz);
    effects.showTrajectory(previewPath(world.boxes, start, STEP));
  } else if (p.molotovHeld && p.alive) {
    effects.showTrajectory(previewPath(world.boxes, launchMolotov(0, p, controls.yaw, controls.pitch), STEP));
  } else {
    effects.showTrajectory(null);
  }
  if (bombView.update(m ? m.bomb : null, simElapsed) && m) sound.bombBeep(m.bomb.pos, m.bomb.timer < 10);
  // 설치·해체 소리: 누가 하든 그 자리에서 난다. 내가(또는 관전 중인 아군이) 하면 바로 앞에서
  const cue = bombCues.update(m ? m.bomb : null);
  if (cue && m) {
    const who = m.bots.find((b) => b.id === cue.by);
    const mine = cue.by === PLAYER_ID || cue.by === spectatingAllyId || !who;
    sound.bombWork(cue.kind, cue.start, cue.progress, mine ? null : [who.p.x, who.p.y + 0.5, who.p.z]);
  }
  bombView.showBarriers(m !== null && m.mode === 'bomb' && m.phase === 'buy');

  const scoped = l.scopeLevel > 0;
  const plantingNow = m !== null && p.alive && plantableSite(map, m) !== null && controls.isHeld('bomb');
  const allyPlanting = m !== null && ally !== null && m.bomb.status === 'carried' && m.bomb.carrier === ally.id && m.bomb.plantProgress > 0;
  const vmPose = resolveViewModelPose(
    { p, loadout: l, plantingProgress: plantingNow ? m.bomb.plantProgress / BOMB_MODE.plantTime : null },
    ally ? { p: ally.p, loadout: ally.loadout, plantingProgress: allyPlanting ? m.bomb.plantProgress / BOMB_MODE.plantTime : null } : null,
    equippedSkins,
  );
  // 장전 소리는 화면의 손동작 진행에 맞춘다(내가 죽어 관전 중이면 안 낸다)
  for (const cue of reloadCues.update({
    weapon: vmPose.weapon, reloading: p.alive && vmPose.reloading, progress: vmPose.reloadProgress ?? 0,
    empty: vmPose.reloadEmpty ?? false, perShell: vmPose.reloadPerShell ?? false, tap: vmPose.skin === 'prime',
  })) sound.foley(cue, vmPose.weapon, 0, vmPose.skin === 'prime' ? 'prime' : 'default');
  viewModel.update(vmPose, view.camera, view.camera.aspect, simElapsed);
  // 로딩 화면이 가리고 있으면 그리지 않는다(준비가 더 빨리 끝난다)
  if (needWarm && !loading) {
    viewModel.prepareAll(equippedSkins);
    warmScene();
  }
  if (!loading) view.render({ scene: viewModel.scene, camera: viewModel.camera }, zoom && !fullZoom ? { zoom, size: def.scopeSize } : null);

  // 관전 중이면 탄 수도 보고 있는 아군 총의 것(온라인은 남의 탄 수를 받지 않아 '-')
  const hw = ally ? currentWeapon(ally.loadout) : w;
  hud.setWeapon(hw.id, ally && net ? null : hw.mag, hw.reserve, hw.reloading);
  hud.setSpread(currentSpread(l, p), fov, p.alive && !scoped && def.cls !== 'knife');
  hud.setScope(zoom ? def.scopeStyle : null, def.scopeSize, equippedSkinFor(equippedSkins, w.id).adsReticle, w.id === 'opus' ? { rounds: w.mag, level: l.scopeLevel } : null);
  hud.setFlash(Math.min(1, st.flashLeft / 0.7));
  hud.update(elapsed);
  killBanner.update(elapsed);
  controls.setButtonVisible('scope', def.scopeZoom.length > 0 && !l.throwReady);
  updateSkillButtons(m, p);
  updateUltButton(m, p, elapsed);
  ultHud.scan(m?.scans.find((x) => x.team === 'us')?.t ?? null, m !== null && m.scans.some((x) => x.team === 'them'));
  // 투척물을 들면 발사 버튼이 그 투척물 그림으로 바뀐다(누르는 동안 조준, 떼면 던지기)
  const fireIcon = l.throwReady ? throwIcon(l.throwType) : p.riftHeld ? ultIcon('rift') : ICON.bullet;
  controls.setIcon('fire', fireIcon);
  controls.setIcon('fire2', fireIcon);
  controls.buttons.fire.classList.toggle('throw-mode', l.throwReady);
  controls.buttons.fire2.classList.toggle('throw-mode', l.throwReady);
  slotBar.setVisible(p.alive);
  // 데스매치는 투척물을 못 쓴다(v0.10.2)
  slotBar.setThrowsShown(mode !== 'tdm');
  slotBar.update(l);
  controls.buttons.scope.classList.toggle('on', scoped);
  controls.buttons.knife.classList.toggle('on', l.current === 'melee' && !l.throwReady);

  // 경기: 점수판, 설치·해체 버튼과 진행, 무기 선택 창
  if (m) {
    matchHud.setBannerSuppressed(settingsOpen || buttonEditor.isOpen || shop.open);
    matchHud.update(m, elapsed);
    gameChat.update(elapsed);
    const site = plantableSite(map, m);
    const defusable = canDefuse(m);
    controls.setButtonVisible('bomb', site !== null || defusable);
    controls.setLabel('bomb', defusable ? '해체' : '설치');
    const held = controls.isHeld('bomb');
    if (site && held) matchHud.setProgress(`${site.id} 지점에 설치 중`, m.bomb.plantProgress / BOMB_MODE.plantTime);
    else if (defusable && held) matchHud.setProgress('해체 중', m.bomb.defuseProgress / BOMB_MODE.defuseTime);
    else matchHud.setProgress(null, 0);
    hud.setWeaponMenu(canChooseWeapon(m), '무기 선택');
    // 구매 창(폭파 구매 단계), 돈, 버리기·폭탄 버리기·줍기 버튼(§E-2)
    const me = meFighter(m);
    shop.update(canShop(m) ? {
      allowed: true, money: m.wallet.money, timeLeft: m.phaseLeft,
      check: (item) => canBuy(me, item),
      sellable: net ? net.sellable : sellableItems(me),
      count: (item) => (isThrowable(item) ? l.throwables[item] : null),
    } : null, m.mode === 'bomb' ? m.wallet.money : null);
    const cand = swapCandidate(m, me);
    itemButtons.update(
      p.alive && m.mode === 'bomb' && !l.throwReady && (l.current === 'primary' || l.current === 'secondary'),
      p.alive && m.mode === 'bomb' && m.bomb.status === 'carried' && m.bomb.carrier === PLAYER_ID,
      cand ? cand.weapon.id : null,
    );
    dropsView.update(m.drops, elapsed);
    healsView.update(m.heals, elapsed);
    anchorsView.update(anchorsOf(m), elapsed);
    // 들고 있으면 놓일 자리를 미리 보여 준다(누르면 바로 여기)
    const anchorDef = AGENTS[meFighter(m).agent].anchor;
    anchorAim = anchorDef && worlds && p.alive && p.anchorHeld
      ? anchorSpot(m.phase === 'buy' ? worlds.buy[m.side] : worlds.world, { ...p, yaw: controls.yaw, pitch: clampPitch(controls.pitch) }, anchorDef.reach) : null;
    anchorsView.preview(anchorAim);
    trapsView.update(trapsOf(m, poses, cam), elapsed);
    const trapDef = AGENTS[meFighter(m).agent].trap;
    let wire: Wire | null = null;
    if (trapDef && worlds && p.alive && p.trapHeld) {
      wire = trapPlace(worlds.world, m.phase === 'buy' ? worlds.buy[m.side] : worlds.world, { ...p, yaw: controls.yaw, pitch: clampPitch(controls.pitch) }, trapDef);
    }
    trapsView.preview(wire);
    trapFx.hint(!trapDef || !p.alive || !p.trapHeld ? null
      : !wire ? `가까운 벽을 봐. 맞은편 벽이 ${trapDef.span}m 안에 있어야 해`
        : `줄 높이 ${(wire.a[1] - p.y).toFixed(1)}m (${dodgeOf(wire.a[1] - p.y)})`);
  } else {
    controls.setButtonVisible('bomb', false);
    hud.setWeaponMenu(true, '연습용 무기 선택');
    shop.update(null, null);
    itemButtons.update(false, false, null);
    dropsView.update([], elapsed);
    healsView.update([], elapsed);
    anchorsView.update([], elapsed);
    anchorsView.preview(null);
    trapsView.update([], elapsed);
    trapsView.preview(null);
    trapFx.hint(null);
  }

  const bombShown = m && (m.bomb.status === 'dropped' || m.bomb.status === 'planted') ? m.bomb.pos : null;
  const allies = m ? m.bots.filter((b) => b.team === 'us' && b.p.alive).map((b) => ({ x: (b.p.duel ?? b.p).x, z: (b.p.duel ?? b.p).z, name: b.name })) : [];
  // 우리 팀이 보는 적만 지도에 찍는다. 라운드가 바뀌면 기억을 지운다
  if (!m || m.round !== spotRound) {
    spotter.reset();
    spotRound = m ? m.round : -1;
  }
  const enemies = m ? spotter.update(now / 1000, world, st.smokes, [
    { p, yaw: controls.yaw, fovDeg: 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * view.camera.aspect) * (180 / Math.PI), blind: st.flashLeft > 0.7 },
    ...m.bots.filter((b) => b.team === 'us').map((b): Watcher => ({ p: b.p, yaw: b.p.yaw, fovDeg: BOT.fovDeg, blind: b.flashLeft > 0 })),
  ], m.bots.filter((b) => b.team === 'them' && !b.p.duel)) : [];
  revealLeft = Math.max(0, revealLeft - elapsed);
  const onMap = revealLeft > 0 ? [...enemies.filter((x) => !revealed.some((r) => r.id === x.id)), ...revealed] : enemies;
  // 지도는 초당 30번이면 충분하다(그릴 때마다 그림을 GPU로 다시 보낸다)
  mapWait -= elapsed;
  if (mapWait <= 0.004) {
    mapWait = Math.max(0, mapWait) + 1 / 30;
    mapOverlay.update({ player: { x: (p.duel ?? p).x, z: (p.duel ?? p).z, yaw: controls.yaw, alive: p.alive }, allies, enemies: onMap, bomb: bombShown, anchors: m ? anchorsOf(m).filter((x) => x.team === 'us').map((x) => x.pos) : [], range: m ? anchorRange(m, p) : null, wires: m ? fighters(m).flatMap((f) => (f.team === 'us' && f.p.alive ? f.p.traps : [])) : [] });
  }

  healFx.update(elapsed);
  warpFx.update(elapsed);
  trapFx.update(p.alive && p.snare ? p.snare.left / AGENTS.museong.trap!.hold : 0, p.alive ? p.concuss : 0);
  shieldFx.update(p.alive ? p.shieldLeft : 0, elapsed);
  if (damageFresh) damageFresh = false;
  else damageFlash = Math.max(0, damageFlash - (elapsed * DAMAGE_FX.maxOpacity) / DAMAGE_FX.fadeTime);
  // 안 보일 때는 아예 숨겨서 화면 전체 레이어를 합성하지 않는다
  damageVignette.style.visibility = damageFlash > 0 ? 'visible' : 'hidden';
  damageVignette.style.opacity = damageFlash.toFixed(3);
  setText(healthLabel, String(p.health));
  const own = match();
  const regen = own ? AGENTS[meFighter(own).agent].regen : null;
  healthLabel.parentElement?.classList.toggle('regen', !!regen && p.alive && p.health < PLAYER_STATS.maxHealth && p.unhurt >= regen.delay);
  setText(armorLabel, `방어 ${p.armor}`);
  armorLabel.classList.toggle('hidden', p.armor <= 0 || !p.alive);

  frames++;
  if (now - fpsWindowStart >= 500) {
    setText(fpsLabel, `${Math.round((frames * 1000) / (now - fpsWindowStart))} FPS`);
    frames = 0;
    fpsWindowStart = now;
  }
  const showPing = net !== null && settings.value.showFps;
  pingLabel.classList.toggle('hidden', !showPing);
  if (net && now >= pingNext) {
    pingNext = now + 1000;
    netClient.sendPing();
    const ms = netClient.ping;
    setText(pingLabel, ms === null ? '-- ms' : `${Math.round(ms)} ms`);
    pingLabel.classList.toggle('warn', ms !== null && ms >= 80 && ms < 150);
    pingLabel.classList.toggle('bad', ms !== null && ms >= 150);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (isPc()) boot.querySelector('.boot-hint')!.textContent = '클릭해서 시작';
void waitForFirstTouch(boot).then((r) => {
  if (r.audio) sound.attach(r.audio);
  openGate();
});

// E2E·디버그용
declare global {
  interface Window {
    __cs?: {
      state: () => PracticeState;
      match: () => MatchState | null;
      /** 지금 맵 id */
      mapId: () => string;
      player: () => PracticeState['player'];
      controls: TouchControls;
      start: (choice: MenuChoice, opts?: MenuOptions) => void;
      bots: () => Bot[];
      reset: () => void;
      showKill: (kills: number, head?: boolean) => void;
      /** 화면 카메라의 옆 기울기(사망 연출 확인용) */
      cameraRoll: () => number;
      /** 화면 카메라의 높이(총알이 나가는 눈높이와 같은지 확인용) */
      cameraY: () => number;
      /** 렌더러 통계(셰이더 수·그리기 호출) */
      gpu: () => { programs: number; geometries: number; textures: number; calls: number; triangles: number; names: string[] };
      /** 에이스 배너 및 킬로그 확인용 */
      showAce: (hero: string) => void;
      pushKillFeed: (entry: KillEntry, streak?: number) => void;
      /** 발로란트 스타일 경기 종료 엔딩 화면 확인용 */
      showEnding: (outcome: EndingOutcome, scoreText?: string) => void;
      /** 연결 끊김 확인용: 지금 연결을 버린다 */
      dropNet: () => void;
      /** 화면 효과 확인용: 이벤트를 다음 프레임에 처리한다(판정은 바뀌지 않는다) */
      emit: (e: MatchEvent) => void;
    };
  }
}
window.__cs = {
  state: () => st,
  match,
  mapId: () => map.id,
  player: () => st.player,
  controls,
  start: (choice, opts) => startSession(choice, opts),
  bots: () => match()?.bots ?? [],
  reset: () => startSession(lastChoice, lastOptions),
  showKill: (kills, head = false) => killBanner.show(kills, head),
  showAce: (hero) => matchHud.showAce(hero),
  dropNet: () => {
    netLost.begin();
    netClient.reconnect();
  },
  pushKillFeed: (entry, streak = 0) => matchHud.kill(entry, streak),
  showEnding: (outcome, scoreText = '13 : 9 라운드') => {
    const title = outcome === 'draw' ? '무승부' : outcome === 'win' ? '승리' : '패배';
    ending = { elapsed: 0, duration: ENDING_DURATION, title, sub: scoreText, win: outcome === 'draw' ? null : outcome === 'win' };
    matchHud.showEnding(outcome, scoreText, finishEnding);
    sound.matchEnd(outcome);
  },
  emit: (e) => void queued.push(e),
  cameraRoll: () => view.camera.rotation.z,
  cameraY: () => view.camera.position.y,
  gpu: () => {
    const i = view.renderer.info;
    // 월드 한 번 그리기의 그리기 호출·삼각형(1인칭 총·스코프는 따로 그려서 섞이지 않게 다시 센다)
    i.autoReset = false;
    i.reset();
    view.render();
    const calls = i.render.calls;
    const triangles = i.render.triangles;
    i.autoReset = true;
    return { programs: i.programs?.length ?? 0, geometries: i.memory.geometries, textures: i.memory.textures, calls, triangles, names: (i.programs ?? []).map((x) => `${x.name}:${x.cacheKey}`) };
  },
};
