/**
 * 화면 중앙 하단 킬 배너(발로란트 스타일, 스킨별 문양 교체 가능).
 * 처치 수(1~5+)에 따라 문양의 윙·스파이크·하단 핍이 단계적으로 진화한다.
 */

export type KillBannerSkinId = 'default' | 'neon_punk' | 'milicon' | 'prime';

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

/** 밀리콘 스킨: 3안 NVG 전술 헬멧 + 크림슨 이마 마름모 + 시안 홀로 아크 + 원형 레이더 링 + 1~5킬 락온 이펙트 */
function renderMiliconBanner(tier: number, head: boolean): string {
  const t = clampKillTier(tier);
  const fxCount = outerEffectCount(t);
  const angles = FX_ANGLES[fxCount] ?? FX_ANGLES[5]!;
  const cyan = '#26f2ff';
  const crimson = '#d92638';
  const gold = '#fbbf24';
  const lensCore = head ? gold : cyan;

  // 킬 수와 1:1 일치하는 겉면 전술 락온 스파이크(시안/크림슨)
  const bursts: string[] = [];
  for (let i = 0; i < fxCount; i++) {
    const deg = angles[i]!;
    const center = deg === 0;
    const primary = t >= 5 && center ? gold : center ? crimson : cyan;
    const tipY = center ? 8 : 13;
    bursts.push(
      `<g class="kb-fx" transform="rotate(${deg} 80 68)">`
      + `<polygon points="80,${tipY} 76,27 80,24 84,27" fill="${primary}" stroke="#e2e8f0" stroke-width="0.85"/>`
      + `<line x1="80" y1="${tipY - 5}" x2="80" y2="${tipY + 4}" stroke="#ffffff" stroke-width="1.5" opacity="0.9"/>`
      + `</g>`,
    );
  }

  const halo5 = t >= 5
    ? `<circle cx="80" cy="68" r="42" fill="none" stroke="${gold}" stroke-width="1.6" stroke-dasharray="7 5" opacity="0.92"/>`
    : '';

  // 하단 1~5개 전술 시안·크림슨 핍
  const pips: string[] = [];
  const startX = 80 - ((5 - 1) * 14) / 2;
  for (let i = 0; i < 5; i++) {
    const px = startX + i * 14;
    const on = i < t;
    const c = head ? gold : i === 2 ? crimson : cyan;
    pips.push(
      `<circle cx="${px}" cy="117" r="3.6" fill="${on ? c : 'rgba(226,232,240,0.22)'}" `
      + `stroke="${on ? '#ffffff' : 'none'}" stroke-width="0.9"/>`,
    );
  }

  return `<svg viewBox="0 0 160 130" fill="none" xmlns="http://www.w3.org/2000/svg" data-fx-count="${fxCount}" data-skin="milicon" aria-hidden="true">
    <g class="kb-burst">${bursts.join('')}</g>
    ${halo5}
    <!-- 외곽 레이더 원형 링 & 상단 십자 조준 표식 -->
    <circle cx="80" cy="68" r="36" fill="rgba(12, 16, 22, 0.86)" stroke="rgba(226, 232, 240, 0.45)" stroke-width="1.4"/>
    <circle cx="80" cy="68" r="29" fill="none" stroke="rgba(226, 232, 240, 0.65)" stroke-width="1.6"/>
    <path d="M54 36 A 39 39 0 0 1 106 36" stroke="#e2e8f0" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M56 102 A 39 39 0 0 0 104 102" stroke="#e2e8f0" stroke-width="1.6" stroke-linecap="round"/>
    <line x1="72" y1="22" x2="88" y2="22" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="80" y1="16" x2="80" y2="27" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
    <!-- 좌우 발광 시안 홀로 아크 -->
    <path d="M46 53 A 37 37 0 0 0 46 83" stroke="${cyan}" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M114 53 A 37 37 0 0 1 114 83" stroke="${cyan}" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M40 68 L48 68 M112 68 L120 68" stroke="${cyan}" stroke-width="2" stroke-linecap="round"/>
    <!-- 전술 헬멧 실루엣 -->
    <path d="M62 72 L62 60 C62 49 70 43 80 43 C90 43 98 49 98 60 L98 72 L95 76 L94 67 L66 67 L65 76 Z" fill="#8b929c" stroke="#1e242c" stroke-width="1.3"/>
    <!-- 이마 크림슨 마름모 표식 -->
    <polygon points="80,46 86,52 80,58 74,52" fill="${crimson}" stroke="#ff9aa2" stroke-width="0.9"/>
    <polygon points="80,49.2 82.8,52 80,54.8 77.2,52" fill="#ffffff" opacity="0.85"/>
    <!-- 하단 얼굴·마스크 턱선 -->
    <path d="M67 73 L69 83 L80 91 L91 83 L93 73 Z" fill="#6b727d" stroke="#1e242c" stroke-width="1.2"/>
    <path d="M76 83 L80 86 L84 83" stroke="#1e242c" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- 3안 NVG 고글 프레임 + 중앙 시안 렌즈 + 좌우 다크 렌즈 -->
    <rect x="65" y="64" width="30" height="10" rx="5" fill="#e5e9ef" stroke="#1e242c" stroke-width="1.2"/>
    <circle cx="72" cy="73" r="5" fill="#1d2229" stroke="#d1d5db" stroke-width="1.4"/>
    <circle cx="88" cy="73" r="5" fill="#1d2229" stroke="#d1d5db" stroke-width="1.4"/>
    <circle cx="80" cy="67.5" r="4.2" fill="${lensCore}" stroke="#1d2229" stroke-width="1.3"/>
    <circle cx="80" cy="67.5" r="1.6" fill="#ffffff"/>
    ${pips.join('')}
  </svg>`;
}

/** 프라임 상단 아크 막대 각도(1~5킬 1:1 누적) */
const PRIME_BAR_ANGLES: Record<number, readonly number[]> = {
  1: [0],
  2: [-24, 24],
  3: [-40, 0, 40],
  4: [-51, -17, 17, 51],
  5: [-60, -30, 0, 30, 60],
};

/** 프라임 스킨: 원형 실버 링 + 기하학 로우폴리 울프 엠블럼(바이올렛 발광 눈) + 상단 1~5 발광 아크 막대 */
function renderPrimeBanner(tier: number, head: boolean): string {
  const t = clampKillTier(tier);
  const fxCount = outerEffectCount(t);
  const angles = PRIME_BAR_ANGLES[fxCount] ?? PRIME_BAR_ANGLES[5]!;
  const violet = '#7b68ff';
  const violetGlow = 'rgba(123, 104, 255, 0.72)';
  const gold = '#f0c252';
  const eyeColor = head ? gold : violet;

  // 킬 수와 1:1 일치하는 상단 외곽 발광 아크 막대(1킬=1개 → 5킬=5개)
  const bars: string[] = [];
  for (let i = 0; i < fxCount; i++) {
    const deg = angles[i]!;
    const isAceCenter = t >= 5 && deg === 0;
    const glow = isAceCenter || head ? 'rgba(240, 194, 82, 0.82)' : violetGlow;
    const core = isAceCenter ? '#fff4cc' : '#ffffff';
    bars.push(
      `<g class="kb-fx" transform="rotate(${deg} 80 70)">`
      + `<path d="M68 25 Q80 21.5 92 25 L89.5 31.5 Q80 28.8 70.5 31.5 Z" fill="${glow}" stroke="${glow}" stroke-width="4.5" stroke-linejoin="round" opacity="0.55"/>`
      + `<path d="M69 25.6 Q80 22.4 91 25.6 L89 31 Q80 28.6 71 31 Z" fill="${core}" stroke="${isAceCenter ? gold : '#d8d4ff'}" stroke-width="0.9" stroke-linejoin="round"/>`
      + `</g>`,
    );
  }

  const halo5 = t >= 5
    ? `<circle cx="80" cy="70" r="39" fill="none" stroke="${gold}" stroke-width="1.5" stroke-dasharray="6 5" opacity="0.9"/>`
    : '';

  // 하단 1~5개 모던 바 핍
  const pips: string[] = [];
  const startX = 80 - ((5 - 1) * 14) / 2;
  for (let i = 0; i < 5; i++) {
    const px = startX + i * 14;
    const on = i < t;
    const fill = head ? gold : i === 4 ? gold : violet;
    pips.push(
      `<rect x="${px - 4.5}" y="114.5" width="9" height="4.5" rx="1.2" `
      + `fill="${on ? fill : 'rgba(226,232,240,0.22)'}" stroke="${on ? '#ffffff' : 'none'}" stroke-width="0.8"/>`,
    );
  }

  return `<svg viewBox="0 0 160 130" fill="none" xmlns="http://www.w3.org/2000/svg" data-fx-count="${fxCount}" data-skin="prime" aria-hidden="true">
    <g class="kb-burst">${bars.join('')}</g>
    ${halo5}
    <!-- 외곽 실버 링 -->
    <circle cx="80" cy="70" r="33" fill="rgba(16, 19, 27, 0.9)" stroke="rgba(226, 232, 240, 0.32)" stroke-width="4.5"/>
    <circle cx="80" cy="70" r="31.5" fill="none" stroke="${t >= 5 ? gold : '#d8dee8'}" stroke-width="2.2"/>
    <!-- 기하학 로우폴리 울프(늑대) 엠블럼: 외곽 실루엣 -->
    <polygon points="80,52 67,43 60,57 54,68 62,77 67,85 80,95 93,85 98,77 106,68 100,57 93,43" fill="#68707c"/>
    <!-- 좌/우 2톤 얼굴 면 분할 -->
    <polygon points="80,54 68,47 64,60 58,69 68,75 80,92" fill="#c7ced8"/>
    <polygon points="80,54 92,47 96,60 102,69 92,75 80,92" fill="#9ea6b3"/>
    <!-- 이마 중앙 하이라이트 & 콧등 -->
    <polygon points="80,53 72,62 80,74 88,62" fill="#dce2ea"/>
    <polygon points="80,53 88,62 80,74" fill="#b7c0cc"/>
    <!-- 뾰족한 양 귀 내부 -->
    <polygon points="69,50 65,59 73,57" fill="#525a66"/>
    <polygon points="91,50 95,59 87,57" fill="#464d58"/>
    <!-- 양 볼 하단 음영 -->
    <polygon points="56,69 68,74 66,82" fill="#5c6470"/>
    <polygon points="104,69 92,74 94,82" fill="#4f5662"/>
    <!-- 날카로운 바이올렛 발광 눈 -->
    <polygon points="67,65 76,68 74,73 66,70" fill="${eyeColor}"/>
    <polygon points="93,65 84,68 86,73 94,70" fill="${eyeColor}"/>
    <polygon points="69,67 74,69 73,71.2 68.5,69.5" fill="#ffffff"/>
    <polygon points="91,67 86,69 87,71.2 91.5,69.5" fill="#ffffff"/>
    <!-- 코 & 송곳니 턱선 -->
    <polygon points="75.5,76 84.5,76 82.5,80.5 77.5,80.5" fill="#4b525e"/>
    <polygon points="73,82 87,82 84,89 80,91.5 76,89" fill="#eef2f8"/>
    <polygon points="76,83 84,83 82.5,87.5 77.5,87.5" fill="#a8b0bd"/>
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
  milicon: {
    id: 'milicon',
    name: '밀리콘',
    renderSvg: renderMiliconBanner,
  },
  prime: {
    id: 'prime',
    name: '프라임',
    renderSvg: renderPrimeBanner,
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
