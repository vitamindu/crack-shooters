/**
 * 화면 중앙 하단 킬 배너(발로란트 스타일, 스킨별 문양 교체 가능).
 * 처치 수(1~5+)에 따라 문양의 윙·스파이크·하단 핍이 단계적으로 진화한다.
 */

export type KillBannerSkinId = 'default' | 'neon_punk';

export interface KillBannerSkin {
  readonly id: KillBannerSkinId;
  readonly name: string;
  renderSvg(tier: number, head: boolean): string;
}

/** 1~5단계로 클램프 */
export function clampKillTier(kills: number): number {
  return Math.max(1, Math.min(5, Math.floor(kills)));
}

/** 킬 단계(1~5)에 따른 겉면 이펙트 개수(1킬 1개 → 5킬 5개) */
export function outerEffectCount(kills: number): number {
  return clampKillTier(kills);
}

/** 1~5개 상단 부채꼴 각도(0도 = 12시 방향, 좌우 대칭) */
const FX_ANGLES: Record<number, readonly number[]> = {
  1: [0],
  2: [-26, 26],
  3: [-42, 0, 42],
  4: [-54, -18, 18, 54],
  5: [-64, -32, 0, 32, 64],
};

/** 기본 스킨: 오리지널 전술 크로스헤어 메달 + 1~5개 겉면 이펙트 + 하단 핍 */
function renderDefaultBanner(tier: number, head: boolean): string {
  const t = clampKillTier(tier);
  const accent = head ? '#fbbf24' : '#ff4655';
  const accentSoft = head ? 'rgba(251, 191, 36, 0.35)' : 'rgba(255, 70, 85, 0.35)';
  const ringStroke = t >= 5 ? '#fbbf24' : accent;

  // 킬 수와 정확히 같은 개수(1~5개)의 겉면 이펙트를 상단 부채꼴로 대칭 배치
  const fxCount = outerEffectCount(t);
  const angles = FX_ANGLES[fxCount] ?? FX_ANGLES[5]!;
  const bursts: string[] = [];
  for (let i = 0; i < fxCount; i++) {
    const deg = angles[i]!;
    const center = deg === 0;
    const color = t >= 5 && center ? '#fbbf24' : accent;
    const tipY = center ? 10 : 14;
    // 12시 방향(y 위쪽) 기준 날카로운 스파이크 + 바깥 광선
    bursts.push(
      `<g class="kb-fx" transform="rotate(${deg} 80 68)">`
      + `<polygon points="80,${tipY} 75,30 85,30" fill="${color}" stroke="#ffffff" stroke-width="0.9"/>`
      + `<line x1="80" y1="${tipY - 5}" x2="80" y2="${tipY + 4}" stroke="#ffffff" stroke-width="1.6" opacity="0.85"/>`
      + `</g>`,
    );
  }

  // 5킬(ACE) 전용 외곽 점선 후광
  const halo5 = t >= 5
    ? `<circle cx="80" cy="68" r="39" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-dasharray="6 5" opacity="0.9"/>`
    : '';

  // 하단 1~5개 다이아몬드 핍
  const pips: string[] = [];
  const startX = 80 - ((5 - 1) * 14) / 2;
  for (let i = 0; i < 5; i++) {
    const px = startX + i * 14;
    const on = i < t;
    pips.push(
      `<rect x="${px - 3.5}" y="114" width="7" height="7" transform="rotate(45 ${px} 117.5)" `
      + `fill="${on ? accent : 'rgba(236,232,225,0.22)'}" stroke="${on ? '#ffffff' : 'none'}" stroke-width="0.9"/>`,
    );
  }

  return `<svg viewBox="0 0 160 130" fill="none" xmlns="http://www.w3.org/2000/svg" data-fx-count="${fxCount}" aria-hidden="true">
    <g class="kb-burst">${bursts.join('')}</g>
    ${halo5}
    <circle cx="80" cy="68" r="33" fill="rgba(12, 17, 26, 0.88)" stroke="${accentSoft}" stroke-width="5"/>
    <circle cx="80" cy="68" r="29" fill="none" stroke="${ringStroke}" stroke-width="2.2"/>
    <polygon points="80,44 104,68 80,92 56,68" fill="rgba(255,255,255,0.06)" stroke="rgba(236,232,225,0.5)" stroke-width="1.4"/>
    <line x1="80" y1="50" x2="80" y2="60" stroke="#ffffff" stroke-width="2.6"/>
    <line x1="80" y1="76" x2="80" y2="86" stroke="#ffffff" stroke-width="2.6"/>
    <line x1="62" y1="68" x2="72" y2="68" stroke="#ffffff" stroke-width="2.6"/>
    <line x1="88" y1="68" x2="98" y2="68" stroke="#ffffff" stroke-width="2.6"/>
    <rect x="75.5" y="63.5" width="9" height="9" transform="rotate(45 80 68)" fill="${accent}" stroke="#ffffff" stroke-width="1.4"/>
    ${pips.join('')}
  </svg>`;
}

/** 네온 펑크 스킨: 마젠타↔시안 네온 육각 배지 + 골드 기하학 프레임 + 번개 코어 + 1~5개 사이버 스파크 */
function renderNeonPunkBanner(tier: number, head: boolean): string {
  const t = clampKillTier(tier);
  const fxCount = outerEffectCount(t);
  const angles = FX_ANGLES[fxCount] ?? FX_ANGLES[5]!;
  const gold = '#f0c252';
  const cyan = '#2cf2ff';
  const magenta = '#f032d2';
  const boltFill = head ? gold : cyan;

  // 킬 수와 정확히 1:1 일치하는 겉면 네온 스파크(마젠타/시안 교차)
  const bursts: string[] = [];
  for (let i = 0; i < fxCount; i++) {
    const deg = angles[i]!;
    const center = deg === 0;
    const primary = t >= 5 && center ? gold : i % 2 === 0 ? magenta : cyan;
    const tipY = center ? 8 : 13;
    bursts.push(
      `<g class="kb-fx" transform="rotate(${deg} 80 68)">`
      + `<polygon points="80,${tipY} 73,28 80,24 87,28" fill="${primary}" stroke="#ffffff" stroke-width="0.9"/>`
      + `<line x1="80" y1="${tipY - 5}" x2="80" y2="${tipY + 7}" stroke="${cyan}" stroke-width="1.8"/>`
      + `</g>`,
    );
  }

  const halo5 = t >= 5
    ? `<polygon points="80,26 116,47 116,89 80,110 44,89 44,47" fill="none" stroke="${gold}" stroke-width="2" stroke-dasharray="8 4" opacity="0.95"/>`
    : '';

  // 하단 1~5개 네온 육각/다이아몬드 핍
  const pips: string[] = [];
  const startX = 80 - ((5 - 1) * 14) / 2;
  for (let i = 0; i < 5; i++) {
    const px = startX + i * 14;
    const on = i < t;
    const c = head ? gold : i % 2 === 0 ? magenta : cyan;
    pips.push(
      `<polygon points="${px},112 ${px + 4.5},117.5 ${px},123 ${px - 4.5},117.5" `
      + `fill="${on ? c : 'rgba(236,232,225,0.2)'}" stroke="${on ? '#ffffff' : 'none'}" stroke-width="0.9"/>`,
    );
  }

  return `<svg viewBox="0 0 160 130" fill="none" xmlns="http://www.w3.org/2000/svg" data-fx-count="${fxCount}" data-skin="neon_punk" aria-hidden="true">
    <defs>
      <linearGradient id="npGrad" x1="46" y1="36" x2="114" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${magenta}"/>
        <stop offset="52%" stop-color="#8b2cf5"/>
        <stop offset="100%" stop-color="${cyan}"/>
      </linearGradient>
    </defs>
    <g class="kb-burst">${bursts.join('')}</g>
    ${halo5}
    <polygon points="80,32 112,50 112,86 80,104 48,86 48,50" fill="rgba(14, 16, 26, 0.92)" stroke="url(#npGrad)" stroke-width="4.2"/>
    <polygon points="80,38 106,53 106,83 80,98 54,83 54,53" fill="url(#npGrad)" fill-opacity="0.26" stroke="${gold}" stroke-width="1.6"/>
    <path d="M56 54 L66 54 M94 54 L104 54 M56 82 L66 82 M94 82 L104 82" stroke="${cyan}" stroke-width="2" stroke-linecap="square"/>
    <polygon points="84,46 68,70 79,70 74,90 93,65 82,65" fill="${boltFill}" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/>
    ${pips.join('')}
  </svg>`;
}

export const KILL_BANNER_SKINS: Record<KillBannerSkinId, KillBannerSkin> = {
  default: {
    id: 'default',
    name: '기본',
    renderSvg: renderDefaultBanner,
  },
  neon_punk: {
    id: 'neon_punk',
    name: '네온 펑크',
    renderSvg: renderNeonPunkBanner,
  },
};

const DISPLAY_SEC = 2.1;

export class KillBanner {
  private readonly root: HTMLDivElement;
  private readonly ring: HTMLDivElement;
  private readonly icon: HTMLDivElement;
  private left = 0;
  private skinId: KillBannerSkinId = 'default';

  constructor(hud: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'kill-banner hidden';
    this.ring = document.createElement('div');
    this.ring.className = 'kb-ring';
    this.icon = document.createElement('div');
    this.icon.className = 'kb-icon';
    this.root.append(this.ring, this.icon);
    hud.appendChild(this.root);
  }

  setSkin(skin: KillBannerSkinId): void {
    this.skinId = skin;
  }

  show(kills: number, head: boolean): void {
    const tier = clampKillTier(kills);
    const skin = KILL_BANNER_SKINS[this.skinId];
    this.icon.innerHTML = skin.renderSvg(tier, head);
    this.root.dataset.tier = String(tier);
    this.root.dataset.skin = this.skinId;
    this.root.classList.toggle('head', head);
    this.root.classList.remove('hidden', 'pop');
    // 연속 킬 시 팝 애니메이션을 처음부터 다시 재생한다
    void this.root.offsetWidth;
    this.root.classList.add('pop');
    this.root.style.opacity = '1';
    this.left = DISPLAY_SEC;
  }

  clear(): void {
    this.left = 0;
    this.root.classList.add('hidden');
    this.root.classList.remove('pop');
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) {
      this.clear();
    } else if (this.left < 0.35) {
      this.root.style.opacity = (this.left / 0.35).toFixed(2);
    }
  }
}
