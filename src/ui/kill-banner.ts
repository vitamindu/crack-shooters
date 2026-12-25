/**
 * 화면 중앙 하단 킬 배너(발로란트 스타일, 스킨별 문양 교체 가능).
 * 킬 수만큼 파츠가 문양 둘레에 고르게 놓이고(1 위, 2 위아래, 3 삼각형, 4 동서남북, 5 오각형, 6킬부터 육각형),
 * 2킬부터는 파츠만 한 바퀴 돈다.
 */

export type KillBannerSkinId = 'default' | 'neon_punk' | 'milicon' | 'prime' | 'opus';

export interface KillBannerSkin {
  readonly id: KillBannerSkinId;
  readonly name: string;
  renderSvg(tier: number, head: boolean): string;
}

/** 6킬부터는 오버킬: 파츠 6개로 고정 */
export const OVERKILL_TIER = 6;

/** 1~6단계로 클램프 */
export function clampKillTier(kills: number): number {
  return Math.max(1, Math.min(OVERKILL_TIER, Math.floor(kills)));
}

/** 둘레 파츠의 각도(0도 = 12시, 시계 방향). 킬 수만큼 고르게 나눈다 */
export function partAngles(kills: number): number[] {
  const n = clampKillTier(kills);
  return Array.from({ length: n }, (_, i) => (360 / n) * i);
}

/** 파츠 색: 빛(glow)·속(core)·테두리(edge) */
type PartColor = readonly [glow: string, core: string, edge: string];

/**
 * 둘레 파츠 묶음: 모든 스킨이 같은 발광 아크 막대를 쓰고 색만 다르다.
 * 평소에는 속이 희고, 오버킬(over)에는 속까지 스킨 고유 색으로 달아오른다.
 * 도는 것은 이 묶음뿐이고 가운데 문양은 그대로다. out = 문양이 큰 스킨에서 바깥으로 밀어낼 거리
 */
function ringParts(t: number, cy: number, color: (i: number) => PartColor, over: (i: number) => PartColor, out = 0): string {
  const parts = partAngles(t).map((deg, i) => {
    const [glow, core, edge] = (t >= OVERKILL_TIER ? over : color)(i);
    return `<g class="kb-fx" transform="rotate(${deg} 80 ${cy}) translate(0 ${cy - 70 - out})"><g class="kb-part">`
      + `<path d="M68 25 Q80 21.5 92 25 L89.5 31.5 Q80 28.8 70.5 31.5 Z" fill="${glow}" stroke="${glow}" stroke-width="4.5" stroke-linejoin="round" opacity="0.6"/>`
      + `<path d="M69 25.6 Q80 22.4 91 25.6 L89 31 Q80 28.6 71 31 Z" fill="${core}" stroke="${edge}" stroke-width="0.9" stroke-linejoin="round"/>`
      + `</g></g>`;
  });
  return `<g class="kb-burst" style="transform-origin:80px ${cy}px">${parts.join('')}</g>`;
}

/** 헤드샷 처치: 문양 한가운데 겹치는 빨간 X. 막대 네 개가 네 귀퉁이에서 날아와 꽂힌다 */
function headCross(cy: number): string {
  const bar = 'M77 5L80 0L83 5L82.2 19.5L80 22.5L77.8 19.5Z';
  return [45, 135, 225, 315].map((deg) => `<g transform="rotate(${deg} 80 ${cy}) translate(80 ${cy}) scale(0.68) translate(-80 -27)">`
    + `<path class="kb-head-x" d="${bar}" fill="#ff2b3c" stroke="rgba(20, 4, 8, 0.9)" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke"/></g>`).join('');
}

/** 기본 스킨: 오리지널 전술 크로스헤어 메달 + 둘레 파츠 */
function renderDefaultBanner(tier: number, head: boolean): string {
  const t = clampKillTier(tier);
  const accent = head ? '#fbbf24' : '#ff4655';
  const accentSoft = head ? 'rgba(251, 191, 36, 0.35)' : 'rgba(255, 70, 85, 0.35)';
  const ringStroke = t >= OVERKILL_TIER ? '#ff7a28' : t >= 5 ? '#fbbf24' : accent;

  const parts = ringParts(t, 68, () => ['rgba(255, 70, 85, 0.8)', '#ffffff', '#ffc2c8'], () => ['rgba(255, 120, 40, 0.95)', '#ff3b30', '#ffd9a0']);

  // 5킬(ACE) 전용 외곽 점선 후광
  const halo5 = t >= 5
    ? `<circle cx="80" cy="68" r="39" fill="none" stroke="${t >= OVERKILL_TIER ? '#ff7a28' : '#fbbf24'}" stroke-width="1.6" stroke-dasharray="6 5" opacity="0.9"/>`
    : '';

  return `<svg viewBox="0 0 160 136" fill="none" xmlns="http://www.w3.org/2000/svg" data-fx-count="${t}" aria-hidden="true">
    ${parts}
    ${halo5}
    <circle cx="80" cy="68" r="33" fill="rgba(12, 17, 26, 0.88)" stroke="${accentSoft}" stroke-width="5"/>
    <circle cx="80" cy="68" r="29" fill="none" stroke="${ringStroke}" stroke-width="2.2"/>
    <polygon points="80,44 104,68 80,92 56,68" fill="rgba(255,255,255,0.06)" stroke="rgba(236,232,225,0.5)" stroke-width="1.4"/>
    <line x1="80" y1="50" x2="80" y2="60" stroke="#ffffff" stroke-width="2.6"/>
    <line x1="80" y1="76" x2="80" y2="86" stroke="#ffffff" stroke-width="2.6"/>
    <line x1="62" y1="68" x2="72" y2="68" stroke="#ffffff" stroke-width="2.6"/>
    <line x1="88" y1="68" x2="98" y2="68" stroke="#ffffff" stroke-width="2.6"/>
    <rect x="75.5" y="63.5" width="9" height="9" transform="rotate(45 80 68)" fill="${accent}" stroke="#ffffff" stroke-width="1.4"/>
    ${head ? headCross(68) : ''}
  </svg>`;
}

/** 네온 펑크 스킨: 마젠타↔시안 네온 육각 배지 + 골드 기하학 프레임 + 번개 코어 + 둘레 파츠 */
function renderNeonPunkBanner(tier: number, head: boolean): string {
  const t = clampKillTier(tier);
  const gold = '#f0c252';
  const cyan = '#2cf2ff';
  const magenta = '#f032d2';
  const boltFill = head ? gold : cyan;

  // 마젠타·시안 교차
  const parts = ringParts(t, 68, (i) => (i % 2 === 0 ? ['rgba(240, 50, 210, 0.85)', '#ffffff', '#ffc4f5'] : ['rgba(44, 242, 255, 0.8)', '#ffffff', '#c4fbff']),
    (i) => (i % 2 === 0 ? ['rgba(255, 60, 220, 0.95)', '#f032d2', '#c4fbff'] : ['rgba(44, 242, 255, 0.95)', '#1fd8f0', '#ffc4f5']), 3);

  const halo5 = t >= 5
    ? `<polygon points="80,26 116,47 116,89 80,110 44,89 44,47" fill="none" stroke="${t >= OVERKILL_TIER ? '#2cf2ff' : gold}" stroke-width="2" stroke-dasharray="8 4" opacity="0.95"/>`
    : '';

  return `<svg viewBox="0 0 160 136" fill="none" xmlns="http://www.w3.org/2000/svg" data-fx-count="${t}" data-skin="neon_punk" aria-hidden="true">
    <defs>
      <linearGradient id="npGrad" x1="46" y1="36" x2="114" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${magenta}"/>
        <stop offset="52%" stop-color="#8b2cf5"/>
        <stop offset="100%" stop-color="${cyan}"/>
      </linearGradient>
    </defs>
    ${parts}
    ${halo5}
    <polygon points="80,32 112,50 112,86 80,104 48,86 48,50" fill="rgba(14, 16, 26, 0.92)" stroke="url(#npGrad)" stroke-width="4.2"/>
    <polygon points="80,38 106,53 106,83 80,98 54,83 54,53" fill="url(#npGrad)" fill-opacity="0.26" stroke="${gold}" stroke-width="1.6"/>
    <path d="M56 54 L66 54 M94 54 L104 54 M56 82 L66 82 M94 82 L104 82" stroke="${cyan}" stroke-width="2" stroke-linecap="square"/>
    <polygon points="84,46 68,70 79,70 74,90 93,65 82,65" fill="${boltFill}" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/>
    ${head ? headCross(68) : ''}
  </svg>`;
}

/** 밀리콘 스킨: 3안 NVG 전술 헬멧 + 크림슨 이마 마름모 + 시안 홀로 아크 + 원형 레이더 링 + 둘레 파츠 */
function renderMiliconBanner(tier: number, head: boolean): string {
  const t = clampKillTier(tier);
  const cyan = '#26f2ff';
  const crimson = '#d92638';
  const gold = '#fbbf24';
  const lensCore = head ? gold : cyan;

  // 첫 파츠만 크림슨, 나머지 시안
  const parts = ringParts(t, 68, (i) => (i === 0 ? ['rgba(217, 38, 56, 0.9)', '#ffffff', '#ffb3ba'] : ['rgba(38, 242, 255, 0.8)', '#ffffff', '#c4fbff']),
    (i) => (i % 3 === 0 ? ['rgba(255, 60, 80, 0.95)', '#d92638', '#ffffff'] : ['rgba(170, 245, 255, 0.9)', '#dfe7ee', '#26f2ff']), 4);

  const halo5 = t >= 5
    ? `<circle cx="80" cy="68" r="42" fill="none" stroke="${t >= OVERKILL_TIER ? '#ff4a5c' : gold}" stroke-width="1.6" stroke-dasharray="7 5" opacity="0.92"/>`
    : '';

  return `<svg viewBox="0 0 160 136" fill="none" xmlns="http://www.w3.org/2000/svg" data-fx-count="${t}" data-skin="milicon" aria-hidden="true">
    ${parts}
    ${halo5}
    <!-- 외곽 레이더 원형 링 -->
    <circle cx="80" cy="68" r="36" fill="rgba(12, 16, 22, 0.86)" stroke="rgba(226, 232, 240, 0.45)" stroke-width="1.4"/>
    <circle cx="80" cy="68" r="29" fill="none" stroke="rgba(226, 232, 240, 0.65)" stroke-width="1.6"/>
    <path d="M54 36 A 39 39 0 0 1 106 36" stroke="#e2e8f0" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M56 102 A 39 39 0 0 0 104 102" stroke="#e2e8f0" stroke-width="1.6" stroke-linecap="round"/>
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
    ${head ? headCross(68) : ''}
  </svg>`;
}

/** 프라임 스킨: 원형 실버 링 + 기하학 로우폴리 울프 엠블럼(바이올렛 발광 눈) + 둘레 파츠 */
function renderPrimeBanner(tier: number, head: boolean): string {
  const t = clampKillTier(tier);
  const violet = '#7b68ff';
  const violetGlow = 'rgba(123, 104, 255, 0.72)';
  const gold = '#f0c252';
  const eyeColor = head ? gold : violet;

  const parts = ringParts(t, 70, () => [violetGlow, '#ffffff', '#d8d4ff'], () => ['rgba(140, 110, 255, 0.95)', '#6a4dff', '#f0c252']);

  const halo5 = t >= 5
    ? `<circle cx="80" cy="70" r="39" fill="none" stroke="${t >= OVERKILL_TIER ? '#9b82ff' : gold}" stroke-width="1.5" stroke-dasharray="6 5" opacity="0.9"/>`
    : '';

  return `<svg viewBox="0 0 160 136" fill="none" xmlns="http://www.w3.org/2000/svg" data-fx-count="${t}" data-skin="prime" aria-hidden="true">
    ${parts}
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
    ${head ? headCross(70) : ''}
  </svg>`;
}

/** 명품(LEE 궁극기, 사용자: 클래식하게): 금테 두른 검은 팔각 훈장. 뒤로 월계수, 안에 부채꼴 햇살과 깎은 보석 */
function renderOpusBanner(tier: number, head: boolean): string {
  const t = clampKillTier(tier);
  const cy = 68;
  const oct = (r: number): string => Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    return `${(80 + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
  const parts = ringParts(t, cy, () => ['rgba(232, 176, 60, 0.85)', '#fff6dc', '#b27c1e'], () => ['rgba(255, 190, 60, 0.95)', '#f0b43a', '#fff6dc'], 7);
  // 월계수: 아래 가운데에서 양쪽으로 올라간다
  const leaf = 'M0 0C3.4 -2.6 4 -7.6 0 -12C-4 -7.6 -3.4 -2.6 0 0Z';
  const laurel = [1, -1].map((s) => `<g transform="translate(80 ${cy}) scale(${s} 1)">`
    + '<path d="M3 38.500A38.500 38.500 0 0 0 37 -9" stroke="#a8741c" stroke-width="1.4"/>'
    + Array.from({ length: 7 }, (_, i) => {
      const a = (80 - i * 15) * (Math.PI / 180);
      const [x, y] = [Math.cos(a) * 38.5, Math.sin(a) * 38.5];
      const deg = 90 - (80 - i * 15) + 90;
      return [-34, 30].map((d, k) => `<path d="${leaf}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${-(deg + d) + 180}) scale(${(0.86 - i * 0.03).toFixed(2)})" fill="${k ? '#e6b04a' : '#c48a2a'}" stroke="#2a1c06" stroke-width="0.6"/>`).join('');
    }).join('') + '</g>').join('');
  // 부채꼴 햇살
  const rays = Array.from({ length: 11 }, (_, i) => {
    const [a, b] = [i, i + 0.5].map((k) => Math.PI + ((k + 0.25) / 11) * Math.PI) as [number, number];
    const at = (x: number): string => `${(80 + Math.cos(x) * 40).toFixed(1)},${(80 + Math.sin(x) * 40).toFixed(1)}`;
    return `<polygon points="80,80 ${at(a)} ${at(b)}" fill="#e6b04a" opacity="${i % 2 ? 0.42 : 0.75}"/>`;
  }).join('');
  return `<svg viewBox="0 0 160 136" fill="none" xmlns="http://www.w3.org/2000/svg" data-fx-count="${t}" data-skin="opus" aria-hidden="true">
    <defs>
      <linearGradient id="opGold" x1="56" y1="36" x2="104" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fff0c0"/><stop offset="38%" stop-color="#e2a93c"/><stop offset="62%" stop-color="#9a6716"/><stop offset="100%" stop-color="#f6d27a"/>
      </linearGradient>
      <clipPath id="opClip"><polygon points="${oct(25.5)}"/></clipPath>
    </defs>
    ${parts}
    ${laurel}
    <polygon points="${oct(33)}" fill="#0d0b08" stroke="url(#opGold)" stroke-width="${t >= 5 ? 4.2 : 3.2}"/>
    <g clip-path="url(#opClip)">${rays}<rect x="50" y="80" width="60" height="20" fill="#0d0b08"/>
      <path d="M52 83H108M58 87.500H102M64 92H96" stroke="#e6b04a" stroke-width="1.6"/></g>
    <polygon points="${oct(27)}" stroke="#e6b04a" stroke-width="1"/>
    <polygon points="80,48 97,68 80,88 63,68" fill="#0d0b08" stroke="url(#opGold)" stroke-width="2"/>
    <polygon points="80,53 80,68 67.500,68" fill="#fff3cf"/><polygon points="80,53 92.500,68 80,68" fill="#f0bd48"/>
    <polygon points="67.500,68 80,68 80,83" fill="#d9982c"/><polygon points="92.500,68 80,83 80,68" fill="#94620f"/>
    ${head ? headCross(cy) : ''}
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
  opus: {
    id: 'opus',
    name: '명품',
    renderSvg: renderOpusBanner,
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
