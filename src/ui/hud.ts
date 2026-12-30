/** HUD: 탄약, 명중 표시, 피해 숫자, 조준점 퍼짐, 스코프, 섬광, 연습용 무기 선택 창 */
import { FlashFx } from './screen-fx';
import { DESIGN_HEIGHT } from '../config';
import { DUMMY } from '../data/practice';
import type { SkinAdsReticle } from '../data/skins';
import { opusScopeSvg } from './opus-scope';
import { WEAPONS, WEAPON_GROUPS, type WeaponId } from '../data/weapons';
import type { DesignFit } from './layout';
import { Crosshair } from './crosshair';
import type { CrosshairSettings } from '../data/settings';
import { setText } from './dom';
import { weaponIcon } from './icons';

/** 스킨별 소총 ADS 홀로그래픽 레티클 SVG */
export const ADS_RETICLE_SVG: Record<SkinAdsReticle, string> = {
  default: `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" data-reticle="default" aria-hidden="true">
    <path d="M36 22 A 46 46 0 0 0 36 98" stroke="#111111" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M84 22 A 46 46 0 0 1 84 98" stroke="#111111" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M31 32 A 39 39 0 0 0 31 88" stroke="rgba(17,17,17,0.55)" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M89 32 A 39 39 0 0 1 89 88" stroke="rgba(17,17,17,0.55)" stroke-width="1.3" stroke-linecap="round"/>
    <line x1="12" y1="60" x2="22" y2="60" stroke="#111111" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="98" y1="60" x2="108" y2="60" stroke="#111111" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,
  neon_punk: `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" data-reticle="neon_punk" aria-hidden="true">
    <path d="M38 20 L20 38 L20 82 L38 100" stroke="#f032d2" stroke-width="2.8" stroke-linecap="square" stroke-linejoin="miter"/>
    <path d="M82 20 L100 38 L100 82 L82 100" stroke="#2cf2ff" stroke-width="2.8" stroke-linecap="square" stroke-linejoin="miter"/>
    <path d="M41 31 L29 43 L29 77 L41 89" stroke="#2cf2ff" stroke-width="1.4" opacity="0.85"/>
    <path d="M79 31 L91 43 L91 77 L79 89" stroke="#f032d2" stroke-width="1.4" opacity="0.85"/>
    <line x1="10" y1="60" x2="20" y2="60" stroke="#f0c252" stroke-width="2.4"/>
    <line x1="100" y1="60" x2="110" y2="60" stroke="#f0c252" stroke-width="2.4"/>
    <line x1="60" y1="14" x2="60" y2="23" stroke="#f0c252" stroke-width="2.0"/>
    <line x1="60" y1="97" x2="60" y2="106" stroke="#f0c252" stroke-width="2.0"/>
  </svg>`,
  milicon: `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" data-reticle="milicon" aria-hidden="true">
    <path d="M35 24 A 44 44 0 0 0 35 96" stroke="#26f2ff" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M85 24 A 44 44 0 0 1 85 96" stroke="#26f2ff" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M40 34 A 34 34 0 0 0 40 86" stroke="#d92638" stroke-width="1.4" stroke-dasharray="6 4"/>
    <path d="M80 34 A 34 34 0 0 1 80 86" stroke="#d92638" stroke-width="1.4" stroke-dasharray="6 4"/>
    <line x1="12" y1="60" x2="26" y2="60" stroke="#26f2ff" stroke-width="2.2"/>
    <line x1="94" y1="60" x2="108" y2="60" stroke="#26f2ff" stroke-width="2.2"/>
    <line x1="60" y1="14" x2="60" y2="24" stroke="#d92638" stroke-width="2.2"/>
    <line x1="60" y1="96" x2="60" y2="106" stroke="#d92638" stroke-width="2.2"/>
  </svg>`,
  prime: `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" data-reticle="prime" aria-hidden="true">
    <path d="M36 22 L22 36 L22 84 L36 98" stroke="#e6b84c" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter"/>
    <path d="M84 22 L98 36 L98 84 L84 98" stroke="#e6b84c" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter"/>
    <path d="M39 33 A 34 34 0 0 0 39 87" stroke="#9b82ff" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M81 33 A 34 34 0 0 1 81 87" stroke="#9b82ff" stroke-width="1.5" stroke-linecap="round"/>
    <line x1="11" y1="60" x2="22" y2="60" stroke="#e6b84c" stroke-width="2.2"/>
    <line x1="98" y1="60" x2="109" y2="60" stroke="#e6b84c" stroke-width="2.2"/>
    <line x1="60" y1="14" x2="60" y2="24" stroke="#9b82ff" stroke-width="2.0"/>
    <line x1="60" y1="96" x2="60" y2="106" stroke="#9b82ff" stroke-width="2.0"/>
  </svg>`,
};

/** 화면 효과 시간(화면 전용) */
const HITMARK_TIME = 0.18;
/** 처치하면 빨간 X를 더 크게, 더 오래(§H1-3) */
const KILLMARK_TIME = 0.4;
/** 피격 방향 표시 시간(초) */
const DAMAGE_DIR_TIME = 1.1;

function div(parent: HTMLElement, className: string, text = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  if (text) el.textContent = text;
  parent.appendChild(el);
  return el;
}

interface FloatNum {
  el: HTMLDivElement;
  x: number;
  y: number;
  left: number;
}

export class Hud {
  private ammoMain: HTMLDivElement;
  private ammoReserve: HTMLDivElement;
  private weaponName: HTMLDivElement;
  private reloadLabel: HTMLDivElement;
  private crosshair: Crosshair;
  private hitmark: HTMLDivElement;
  private hitLeft = 0;
  private scope: HTMLDivElement;
  private scopeHolo: HTMLDivElement;
  private scopeReticle = 'default';
  private flash: HTMLDivElement;
  private flashFx: FlashFx;
  private nums: FloatNum[] = [];
  private numLayer: HTMLDivElement;
  private panel: HTMLDivElement;
  private panelTitle: HTMLDivElement;
  private menuBtn: HTMLDivElement;
  private dirs: { el: HTMLDivElement; left: number }[] = [];
  private dirLayer: HTMLDivElement;
  private spectateLabel: HTMLDivElement;
  private spectateTapped = false;

  constructor(private readonly root: HTMLElement, onSelectWeapon: (id: WeaponId) => void) {
    this.scope = div(document.body, 'scope-overlay hidden');
    div(this.scope, 'scope-line scope-h');
    div(this.scope, 'scope-line scope-v');
    this.scopeHolo = div(this.scope, 'scope-holo');
    this.scopeHolo.innerHTML = ADS_RETICLE_SVG.default;
    div(this.scope, 'scope-dot');
    this.flash = div(document.body, 'flash-overlay');
    this.flashFx = new FlashFx(this.flash);
    // 스코프·섬광은 HUD보다 아래, 입력층보다 위에 둔다
    const input = document.getElementById('input');
    if (input) {
      document.body.insertBefore(this.scope, input);
      document.body.insertBefore(this.flash, input);
    }

    const ammo = div(root, 'hud-ammo');
    this.ammoMain = div(ammo, 'ammo-main', '0');
    this.ammoReserve = div(ammo, 'ammo-reserve', '/ 0');
    this.weaponName = div(root, 'hud-weapon');
    this.reloadLabel = div(root, 'hud-reload hidden', '재장전');

    const old = root.querySelector('.crosshair');
    old?.remove();
    this.crosshair = new Crosshair(root, 'crosshair2');
    this.hitmark = div(root, 'hitmark hidden');
    div(this.hitmark, 'hm hm-a');
    div(this.hitmark, 'hm hm-b');
    this.numLayer = div(root, 'num-layer');
    this.dirLayer = div(root, 'dmg-dir-layer');
    this.spectateLabel = div(root, 'spectate-label hidden');
    this.spectateLabel.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.spectateTapped = true;
    });

    const btn = div(root, 'weapon-menu-btn', '무기 선택');
    this.menuBtn = btn;
    this.panel = div(root, 'weapon-panel hidden');
    this.panelTitle = div(this.panel, 'weapon-panel-title', '연습용 무기 선택');
    // 한 화면에 종류별 세로 줄(사이에 선), 줄 안에서는 값싼 것부터(구매 창과 같은 순서)
    const grid = div(this.panel, 'weapon-grid');
    for (const group of WEAPON_GROUPS) {
      const col = div(grid, 'weapon-col');
      col.dataset.group = group.id;
      div(col, 'weapon-col-head', group.name);
      for (const id of group.items) {
        const b = div(col, 'weapon-choice');
        b.dataset.weapon = id;
        div(b, 'wc-icon').innerHTML = weaponIcon(id);
        div(b, 'wc-name', WEAPONS[id].name);
        b.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          onSelectWeapon(id);
          this.panel.classList.add('hidden');
        });
      }
    }
    const close = div(this.panel, 'weapon-close', '닫기');
    close.addEventListener('pointerup', () => this.panel.classList.add('hidden'));
    btn.addEventListener('pointerup', () => this.panel.classList.toggle('hidden'));
  }

  /** 무기 선택 창을 쓸 수 있는가(경기에서는 구매 단계만) */
  setWeaponMenu(enabled: boolean, title: string): void {
    this.menuBtn.classList.toggle('hidden', !enabled);
    if (!enabled) this.panel.classList.add('hidden');
    this.panelTitle.textContent = title;
  }

  get weaponPanelOpen(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  /** 키보드로 여닫기(고를 수 있을 때만) */
  toggleWeaponPanel(): void {
    this.panel.classList.toggle('hidden', this.weaponPanelOpen || this.menuBtn.classList.contains('hidden'));
  }

  /** 관전 문구를 누른 것과 같다 */
  tapSpectate(): void {
    if (!this.spectateLabel.classList.contains('hidden')) this.spectateTapped = true;
  }

  closeWeaponPanel(): void {
    this.panel.classList.add('hidden');
  }

  /** mag가 null이면 남은 탄을 모르는 총(온라인 관전) */
  setWeapon(id: WeaponId, mag: number | null, reserve: number, reloading: boolean): void {
    const def = WEAPONS[id];
    const none = def.cls === 'knife' || mag === null;
    setText(this.ammoMain, none ? '-' : String(mag));
    setText(this.ammoReserve, none || def.slot === 'ult' ? '' : `/ ${reserve}`);
    this.ammoMain.classList.toggle('low', !none && mag <= Math.ceil(def.magSize * 0.25));
    setText(this.weaponName, def.name);
    this.reloadLabel.classList.toggle('hidden', !reloading);
  }

  /** 퍼짐(도)과 시야각으로 조준점 간격을 맞춘다(기본 간격은 설정, §F-2 F2-7) */
  setSpread(spreadDeg: number, fovY: number, visible: boolean): void {
    const px = (Math.tan((spreadDeg * Math.PI) / 180) / Math.tan((fovY * Math.PI) / 360)) * (DESIGN_HEIGHT / 2);
    this.crosshair.setSpread(px);
    this.crosshair.el.classList.toggle('hidden', !visible);
  }

  setCrosshairStyle(c: CrosshairSettings): void {
    this.crosshair.apply(c);
  }

  hitMarker(head: boolean, killed: boolean): void {
    // 처치 표시가 떠 있는 동안에는 일반 명중으로 덮지 않는다
    if (!killed && this.hitmark.classList.contains('kill') && this.hitLeft > 0) return;
    this.hitLeft = killed ? KILLMARK_TIME : HITMARK_TIME;
    this.hitmark.classList.remove('hidden');
    this.hitmark.classList.toggle('head', head);
    this.hitmark.classList.toggle('kill', killed);
  }

  /** 설계 좌표에 피해 숫자 */
  damageNumber(x: number, y: number, damage: number, head: boolean): void {
    // 피해 0 = 무적인 적을 맞힘(v0.10.7): 숫자 대신 하늘색 '무효!'
    const el = damage <= 0 ? div(this.numLayer, 'dmg-num immune', '무효!') : div(this.numLayer, head ? 'dmg-num head' : 'dmg-num', String(damage));
    this.nums.push({ el, x, y, left: DUMMY.damageNumberTime });
  }

  /** 스코프 원 위의 조준선(원 크기는 화면 높이 비율). null이면 숨긴다 */
  setScope(style: 'sniper' | 'full' | null, size: number, reticle: SkinAdsReticle = 'default', opus: { rounds: number; level: number } | null = null): void {
    this.scope.classList.toggle('hidden', style === null);
    if (!style) return;
    this.scope.dataset.style = style;
    this.scope.dataset.reticle = opus ? 'opus' : reticle;
    this.scope.dataset.level = String(opus?.level ?? 0);
    const want = opus ? `opus${opus.rounds}` : reticle;
    if (want !== this.scopeReticle) {
      this.scopeReticle = want;
      this.scopeHolo.innerHTML = opus ? opusScopeSvg(opus.rounds) : ADS_RETICLE_SVG[reticle];
    }
    this.scope.style.width = this.scope.style.height = `${(size * 100).toFixed(2)}vh`;
  }

  /**
   * 피격 방향: angle은 내가 보는 방향 기준 공격한 쪽(라디안, 왼쪽이 +). 화면 가운데 둘레에 빨간 호를 띄운다
   */
  damageFrom(angle: number): void {
    let d = this.dirs.find((x) => x.left <= 0);
    if (!d) {
      if (this.dirs.length >= 4) d = this.dirs[0]!;
      else {
        const el = div(this.dirLayer, 'dmg-dir');
        div(el, 'dmg-arc');
        d = { el, left: 0 };
        this.dirs.push(d);
      }
    }
    d.left = DAMAGE_DIR_TIME;
    d.el.style.transform = `rotate(${(-angle * 180) / Math.PI}deg)`;
    d.el.style.opacity = '1';
  }

  /** 관전 중 표시(null이면 숨김) */
  /** 관전 문구를 눌렀는가(한 번 읽으면 지워진다) */
  takeSpectateTap(): boolean {
    const t = this.spectateTapped;
    this.spectateTapped = false;
    return t;
  }

  setSpectate(text: string | null): void {
    this.spectateLabel.classList.toggle('hidden', text === null);
    if (text !== null && this.spectateLabel.textContent !== text) this.spectateLabel.textContent = text;
  }

  /** 섬광을 맞았다: 광원 자리(화면 0~1)에서 햇살을 뻗는다 */
  flashBurst(x: number, y: number): void {
    this.flashFx.burst(x, y);
  }

  setFlash(opacity: number): void {
    this.flash.style.opacity = opacity.toFixed(3);
  }

  update(dt: number): void {
    for (const d of this.dirs) {
      if (d.left <= 0) continue;
      d.left -= dt;
      d.el.style.opacity = String(Math.max(0, Math.min(1, d.left / 0.4)));
    }
    if (this.hitLeft > 0) {
      this.hitLeft -= dt;
      if (this.hitLeft <= 0) this.hitmark.classList.add('hidden');
    }
    for (const n of [...this.nums]) {
      n.left -= dt;
      const k = n.left / DUMMY.damageNumberTime;
      n.el.style.transform = `translate(${n.x}px, ${n.y - (1 - k) * 40}px)`;
      n.el.style.opacity = String(Math.min(1, k * 2));
      if (n.left <= 0) {
        n.el.remove();
        this.nums.splice(this.nums.indexOf(n), 1);
      }
    }
  }

  /** 화면 픽셀 → 설계 좌표 */
  static toDesign(px: number, py: number, fit: DesignFit): [number, number] {
    return [(px - fit.offsetX) / fit.scale, (py - fit.offsetY) / fit.scale];
  }

  get element(): HTMLElement {
    return this.root;
  }
}
