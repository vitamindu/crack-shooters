/** 시작 메뉴 / 로비(D2-4, K-1): 인원·난이도를 고르고 연습장 / 폭파(공격·수비) / 팀 데스매치를 누른다 */
import { GAME_VERSION } from '../config';
import { BOT_SKILL, DIFFICULTY_ORDER, type BotDifficulty } from '../data/bots';
import { TWINROOF_MAP } from '../data/maps/twinroof';
import { BOMB_MODE, TEAM_SIZES, TDM } from '../data/match';
import type { MapData } from '../game/map';
import { EMBLEM_SVG } from './boot-screen';

export type MenuChoice = 'practice' | 'bomb-attack' | 'bomb-defend' | 'tdm' | 'online';

export interface MenuOptions {
  teamSize: number;
  difficulty: BotDifficulty;
}

interface ModeCard {
  id: MenuChoice;
  title: string;
  sub: string;
  tag: string;
  meta: string;
  accent: 'online' | 'attack' | 'defend' | 'tdm' | 'practice';
  icon: string;
}

const MODE_ICON = {
  online: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="14" cy="14" r="10"/>
    <ellipse cx="14" cy="14" rx="4.5" ry="10"/>
    <line x1="4" y1="14" x2="24" y2="14"/>
  </svg>`,
  attack: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="5" y="9" width="18" height="14" rx="2"/>
    <path d="M10 9V6h8v3"/>
    <circle cx="14" cy="16" r="2.5" fill="currentColor" stroke="none"/>
    <path d="M14 4V2"/>
  </svg>`,
  defend: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M14 3L23 7v6c0 5.5-3.8 9.8-9 12-5.2-2.2-9-6.5-9-12V7l9-4z"/>
    <path d="M10.5 14.5l2.5 2.5 4.8-5.2"/>
  </svg>`,
  tdm: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="14" cy="14" r="8"/>
    <line x1="14" y1="2" x2="14" y2="8"/>
    <line x1="14" y1="20" x2="14" y2="26"/>
    <line x1="2" y1="14" x2="8" y2="14"/>
    <line x1="20" y1="14" x2="26" y2="14"/>
  </svg>`,
  practice: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="14" cy="14" r="10"/>
    <circle cx="14" cy="14" r="5.5"/>
    <circle cx="14" cy="14" r="1.8" fill="currentColor" stroke="none"/>
  </svg>`,
};

const ITEMS: ModeCard[] = [
  {
    id: 'online',
    title: '온라인',
    sub: '친구와 로비 · 사람끼리 1대1~5대5',
    tag: 'MULTIPLAYER',
    meta: '친구 초대 · 서버 권위',
    accent: 'online',
    icon: MODE_ICON.online,
  },
  {
    id: 'bomb-attack',
    title: '폭파 — 공격',
    sub: 'TWINROOF · 폭탄을 설치하라',
    tag: 'ATTACK',
    meta: `${BOMB_MODE.winRounds}선승 · 설치 ${BOMB_MODE.plantTime}초`,
    accent: 'attack',
    icon: MODE_ICON.attack,
  },
  {
    id: 'bomb-defend',
    title: '폭파 — 수비',
    sub: 'TWINROOF · 지점을 지키고 해체하라',
    tag: 'DEFEND',
    meta: `${BOMB_MODE.winRounds}선승 · 해체 ${BOMB_MODE.defuseTime}초`,
    accent: 'defend',
    icon: MODE_ICON.defend,
  },
  {
    id: 'tdm',
    title: '팀 데스매치',
    sub: `TWINROOF · 먼저 ${TDM.killTarget}킬`,
    tag: 'DEATHMATCH',
    meta: `${Math.round(TDM.timeLimit / 60)}분 · 즉시 부활`,
    accent: 'tdm',
    icon: MODE_ICON.tdm,
  },
  {
    id: 'practice',
    title: '연습장',
    sub: '사격장 · 무기 시험',
    tag: 'TRAINING',
    meta: '자유 사격 · 모든 무기',
    accent: 'practice',
    icon: MODE_ICON.practice,
  },
];

const STORE_KEY = 'cs.menu';

function load(): MenuOptions {
  const fallback: MenuOptions = { teamSize: 5, difficulty: 'normal' };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return fallback;
    const v = JSON.parse(raw) as Partial<MenuOptions>;
    return {
      teamSize: TEAM_SIZES.includes(v.teamSize ?? 0) ? v.teamSize! : fallback.teamSize,
      difficulty: DIFFICULTY_ORDER.includes(v.difficulty as BotDifficulty) ? (v.difficulty as BotDifficulty) : fallback.difficulty,
    };
  } catch {
    return fallback;
  }
}

/** 맵 데이터에서 로비 브리핑용 미니 탑뷰를 그린다(렌더는 데이터를 읽는다) */
function drawMapBrief(canvas: HTMLCanvasElement, map: MapData): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const walls = map.boxes.filter((b) => b.max[1] > 0);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const b of walls) {
    minX = Math.min(minX, b.min[0]);
    maxX = Math.max(maxX, b.max[0]);
    minZ = Math.min(minZ, b.min[2]);
    maxZ = Math.max(maxZ, b.max[2]);
  }
  const pad = 14;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
  const offX = (w - spanX * scale) / 2;
  const offZ = (h - spanZ * scale) / 2;
  const px = (x: number): number => (x - minX) * scale + offX;
  const pz = (z: number): number => (z - minZ) * scale + offZ;

  // 바닥 영역
  ctx.fillStyle = 'rgba(20, 29, 44, 0.85)';
  ctx.fillRect(px(minX), pz(minZ), spanX * scale, spanZ * scale);

  // 미세 전술 그리드
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
  ctx.lineWidth = 1;
  for (let gx = Math.ceil(minX / 8) * 8; gx <= maxX; gx += 8) {
    ctx.beginPath();
    ctx.moveTo(px(gx), pz(minZ));
    ctx.lineTo(px(gx), pz(maxZ));
    ctx.stroke();
  }
  for (let gz = Math.ceil(minZ / 8) * 8; gz <= maxZ; gz += 8) {
    ctx.beginPath();
    ctx.moveTo(px(minX), pz(gz));
    ctx.lineTo(px(maxX), pz(gz));
    ctx.stroke();
  }

  // 구조물 박스
  for (const b of walls) {
    const height = b.max[1] - b.min[1];
    ctx.fillStyle = height <= 1.5
      ? 'rgba(148, 163, 184, 0.58)'
      : height <= 4.5
        ? 'rgba(78, 122, 158, 0.78)'
        : 'rgba(38, 52, 74, 0.94)';
    const bx = px(b.min[0]);
    const bz = pz(b.min[2]);
    const bw = Math.max(1.5, (b.max[0] - b.min[0]) * scale);
    const bh = Math.max(1.5, (b.max[2] - b.min[2]) * scale);
    ctx.fillRect(bx, bz, bw, bh);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(bx, bz, bw, bh);
  }

  // 폭파 지점 A / B 및 스폰 구역 표시
  if (map.match) {
    for (const site of map.match.sites) {
      const sx = px(site.zone.min[0]);
      const sz = pz(site.zone.min[2]);
      const sw = (site.zone.max[0] - site.zone.min[0]) * scale;
      const sh = (site.zone.max[2] - site.zone.min[2]) * scale;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
      ctx.fillRect(sx, sz, sw, sh);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx, sz, sw, sh);
      ctx.fillStyle = '#fecaca';
      ctx.font = '700 13px Rajdhani, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(site.id, sx + sw / 2, sz + sh / 2);
    }
    const drawSpawnTag = (spawns: readonly { pos: readonly [number, number, number] }[], label: string, color: string): void => {
      if (spawns.length === 0) return;
      const cx = spawns.reduce((s, p) => s + p.pos[0], 0) / spawns.length;
      const cz = spawns.reduce((s, p) => s + p.pos[2], 0) / spawns.length;
      ctx.fillStyle = color;
      ctx.font = '700 11px Rajdhani, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px(cx), pz(cz));
    };
    drawSpawnTag(map.match.spawns.attack, 'ATK', '#fca5a5');
    drawSpawnTag(map.match.spawns.defend, 'DEF', '#93c5fd');
  }
}

export class Menu {
  private root: HTMLDivElement;
  private skillBrief: HTMLDivElement;
  /** 5단계 온라인 연동(계정·친구·로비 버튼)을 붙일 수 있는 상단 우측 슬롯 */
  readonly headerRightSlot: HTMLDivElement;
  private onPick: (c: MenuChoice, o: MenuOptions) => void = () => undefined;
  readonly options: MenuOptions = load();

  constructor(title: string) {
    this.root = document.createElement('div');
    this.root.id = 'menu';
    this.root.className = 'hidden';

    const shell = document.createElement('div');
    shell.className = 'lobby-shell';

    // 상단 헤더
    const header = document.createElement('header');
    header.className = 'lobby-header';

    const brand = document.createElement('div');
    brand.className = 'lobby-brand';
    const logo = document.createElement('div');
    logo.className = 'lobby-emblem';
    logo.innerHTML = EMBLEM_SVG;
    const titleWrap = document.createElement('div');
    titleWrap.className = 'lobby-title-wrap';
    const t = document.createElement('div');
    t.className = 'menu-title';
    t.textContent = title;
    const badge = document.createElement('span');
    badge.className = 'lobby-badge';
    badge.textContent = 'TACTICAL LOBBY';
    titleWrap.append(t, badge);
    brand.append(logo, titleWrap);

    this.headerRightSlot = document.createElement('div');
    this.headerRightSlot.className = 'lobby-header-right';
    this.headerRightSlot.innerHTML = `
      <span class="lobby-status-chip"><span class="lobby-status-dot"></span>온라인 · 봇 대전</span>
      <span class="lobby-ver-chip">v${GAME_VERSION}</span>
    `;
    header.append(brand, this.headerRightSlot);

    // 중앙 2단 본문
    const body = document.createElement('div');
    body.className = 'lobby-body';

    // 좌측: 작전(모드) 선택
    const mainCol = document.createElement('section');
    mainCol.className = 'lobby-main';
    const mainHead = document.createElement('div');
    mainHead.className = 'lobby-sec-head';
    mainHead.innerHTML = `<span class="lsh-ko">작전 선택</span><span class="lsh-en">DEPLOY MODE</span>`;
    mainCol.appendChild(mainHead);

    const list = document.createElement('div');
    list.className = 'menu-list';
    for (const it of ITEMS) {
      const b = document.createElement('div');
      b.className = 'menu-item';
      b.dataset.choice = it.id;
      b.dataset.accent = it.accent;

      const top = document.createElement('div');
      top.className = 'mi-top';
      const icon = document.createElement('span');
      icon.className = 'mi-icon';
      icon.innerHTML = it.icon;
      const tag = document.createElement('span');
      tag.className = 'mi-tag';
      tag.textContent = it.tag;
      top.append(icon, tag);

      const a = document.createElement('div');
      a.className = 'mi-title';
      a.textContent = it.title;
      const s = document.createElement('div');
      s.className = 'mi-sub';
      s.textContent = it.sub;

      const foot = document.createElement('div');
      foot.className = 'mi-foot';
      const meta = document.createElement('span');
      meta.className = 'mi-meta';
      meta.textContent = it.meta;
      const go = document.createElement('span');
      go.className = 'mi-go';
      go.textContent = '출격 →';
      foot.append(meta, go);

      b.append(top, a, s, foot);
      b.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.hide();
        this.onPick(it.id, { ...this.options });
      });
      list.appendChild(b);
    }
    mainCol.appendChild(list);

    // 우측: 전투 설정 + 전장 브리핑
    const sideCol = document.createElement('aside');
    sideCol.className = 'lobby-side';

    const optsCard = document.createElement('div');
    optsCard.className = 'lobby-card lobby-opts-card';
    const optsHead = document.createElement('div');
    optsHead.className = 'lobby-sec-head';
    optsHead.innerHTML = `<span class="lsh-ko">전투 설정</span><span class="lsh-en">MATCH CONFIG</span>`;
    optsCard.appendChild(optsHead);

    const opts = document.createElement('div');
    opts.className = 'menu-opts';
    this.row(opts, '인원', 'size', TEAM_SIZES.map((n) => ({ value: String(n), label: `${n}대${n}` })), String(this.options.teamSize), (v) => {
      this.options.teamSize = Number(v);
      this.refreshBrief();
    });
    this.row(opts, '난이도', 'difficulty', DIFFICULTY_ORDER.map((d) => ({ value: d, label: BOT_SKILL[d].name })), this.options.difficulty, (v) => {
      this.options.difficulty = v as BotDifficulty;
      this.refreshBrief();
    });
    optsCard.appendChild(opts);

    this.skillBrief = document.createElement('div');
    this.skillBrief.className = 'lobby-skill-brief';
    this.refreshBrief();
    optsCard.appendChild(this.skillBrief);

    const mapCard = document.createElement('div');
    mapCard.className = 'lobby-card lobby-map-card';
    const mapHead = document.createElement('div');
    mapHead.className = 'lobby-sec-head';
    mapHead.innerHTML = `<span class="lsh-ko">전장 브리핑</span><span class="lsh-en">${TWINROOF_MAP.name}</span>`;
    const miniWrap = document.createElement('div');
    miniWrap.className = 'lobby-minimap-wrap';
    const mini = document.createElement('canvas');
    mini.className = 'lobby-minimap';
    mini.width = 320;
    mini.height = 190;
    drawMapBrief(mini, TWINROOF_MAP);
    miniWrap.appendChild(mini);
    const mapMeta = document.createElement('div');
    mapMeta.className = 'lobby-map-meta';
    mapMeta.innerHTML = `<span>A · B 2지점</span><span>수직 옥상 3경로</span><span>68×52m</span>`;
    mapCard.append(mapHead, miniWrap, mapMeta);

    sideCol.append(optsCard, mapCard);
    body.append(mainCol, sideCol);

    // 하단 푸터
    const footer = document.createElement('footer');
    footer.className = 'lobby-footer';
    footer.innerHTML = `
      <span>왼쪽 조이스틱 이동 · 오른쪽 드래그 시점 · 하단 칸 무기 교체</span>
      <span class="lobby-foot-tag">GALAXY TAB 16:10</span>
    `;

    shell.append(header, body, footer);
    this.root.appendChild(shell);
    document.body.appendChild(this.root);
  }

  private refreshBrief(): void {
    const sk = BOT_SKILL[this.options.difficulty];
    const headPct = Math.round(sk.headChance * 100);
    this.skillBrief.textContent = `${this.options.teamSize}대${this.options.teamSize} · ${sk.name} 봇 (반응 ${sk.reaction.toFixed(2)}초 · 머리 노림 ${headPct}%)`;
  }

  private row(parent: HTMLElement, label: string, key: string, items: { value: string; label: string }[], current: string, set: (v: string) => void): void {
    const row = document.createElement('div');
    row.className = 'menu-opt-row';
    const l = document.createElement('div');
    l.className = 'menu-opt-label';
    l.textContent = label;
    row.appendChild(l);
    const group = document.createElement('div');
    group.className = 'menu-chip-group';
    const chips: HTMLDivElement[] = [];
    for (const it of items) {
      const c = document.createElement('div');
      c.className = 'menu-chip';
      c.dataset[key] = it.value;
      c.textContent = it.label;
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

  show(onPick: (c: MenuChoice, o: MenuOptions) => void): void {
    this.onPick = onPick;
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden');
  }
}
