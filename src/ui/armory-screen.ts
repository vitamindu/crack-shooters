/**
 * 컬렉션(총기 저장 창고):
 * 1) 총기 저장 창고 뷰 — 8종 무기의 실제 3D 총기 사진과 장착 스킨을 한눈에 보고 선택한다.
 * 2) 무기 스킨 뷰 — 선택한 무기의 대형 총기 사진 쇼케이스와 하단 스킨 총기 사진 카드로 스킨을 선택·장착한다.
 */
import {
  equippedSkinFor,
  skinsForWeapon,
  type EquippedSkins,
  type SkinId,
  type WeaponSkinDef,
} from '../data/skins';
import { WEAPONS, type WeaponClass, type WeaponId } from '../data/weapons';
import { renderWeaponPhoto } from '../render/weapon-thumbnail';
import { KILL_BANNER_SKINS } from './kill-banner';

const COLLECTION_WEAPONS: readonly WeaponId[] = [
  'viper', 'lancer', 'blitz', 'buzz',
  'longshot', 'falcon', 'breacher', 'hornet',
  'scatter', 'hammer', 'spark', 'knife',
];

const CLASS_LABEL: Record<WeaponClass, string> = {
  rifle: '소총',
  smg: '기관단총',
  sniper: '저격총',
  shotgun: '산탄총',
  pistol: '권총',
  knife: '근접',
};

export interface ArmoryCallbacks {
  getEquipped: () => EquippedSkins;
  onEquip: (weapon: WeaponId, skin: SkinId) => void;
  onPreviewSound: (weapon: WeaponId, skin: WeaponSkinDef) => void;
}

export class ArmoryScreen {
  private readonly root: HTMLDivElement;
  private readonly backBtn: HTMLDivElement;
  private readonly titleEl: HTMLDivElement;
  private readonly headerSub: HTMLDivElement;
  private readonly body: HTMLDivElement;
  private view: 'vault' | 'detail' = 'vault';
  private selectedWeapon: WeaponId = 'viper';
  private previewSkinId: SkinId = 'default';
  private readonly cb: ArmoryCallbacks;

  constructor(cb: ArmoryCallbacks) {
    this.cb = cb;
    this.root = document.createElement('div');
    this.root.className = 'col-overlay hidden';

    const panel = document.createElement('div');
    panel.className = 'col-panel';

    const head = document.createElement('div');
    head.className = 'col-head';

    const leftHead = document.createElement('div');
    leftHead.className = 'col-head-left';

    this.backBtn = document.createElement('div');
    this.backBtn.className = 'col-btn col-back hidden';
    this.backBtn.textContent = '← 총기 저장 창고';
    this.backBtn.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.view = 'vault';
      this.render();
    });

    const titleWrap = document.createElement('div');
    titleWrap.className = 'col-title-wrap';
    const titleRow = document.createElement('div');
    titleRow.className = 'col-title-row';
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'col-title';
    this.titleEl.textContent = '컬렉션 · 총기 저장 창고';
    const kicker = document.createElement('span');
    kicker.className = 'col-kicker';
    kicker.textContent = 'COLLECTION';
    titleRow.append(this.titleEl, kicker);

    this.headerSub = document.createElement('div');
    this.headerSub.className = 'col-sub';
    titleWrap.append(titleRow, this.headerSub);
    leftHead.append(this.backBtn, titleWrap);

    const close = document.createElement('div');
    close.className = 'col-btn col-close';
    close.textContent = '닫기';
    close.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.hide();
    });

    head.append(leftHead, close);

    this.body = document.createElement('div');
    this.body.className = 'col-body';

    panel.append(head, this.body);
    this.root.appendChild(panel);
    this.root.addEventListener('pointerup', (e) => {
      if (e.target === this.root) this.hide();
    });
    document.body.appendChild(this.root);
  }

  /** weapon을 넘기면 해당 무기 상세로, 생략하면 총기 저장 창고 그리드로 연다 */
  open(weapon?: WeaponId): void {
    if (weapon) {
      this.selectedWeapon = weapon;
      this.previewSkinId = equippedSkinFor(this.cb.getEquipped(), weapon).id;
      this.view = 'detail';
    } else {
      this.view = 'vault';
    }
    this.render();
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  get openNow(): boolean {
    return !this.root.classList.contains('hidden');
  }

  private render(): void {
    this.body.replaceChildren();
    if (this.view === 'vault') this.renderVault();
    else this.renderDetail();
  }

  /** 1) 총기 저장 창고 4×2 그리드 뷰 */
  private renderVault(): void {
    const equipped = this.cb.getEquipped();
    this.backBtn.classList.add('hidden');
    this.titleEl.textContent = '컬렉션 · 총기 저장 창고';
    this.headerSub.textContent = '무기를 선택해 보유 스킨을 확인하고 장착하세요';

    const grid = document.createElement('div');
    grid.className = 'col-vault-grid';

    for (const id of COLLECTION_WEAPONS) {
      const def = WEAPONS[id];
      const skins = skinsForWeapon(id);
      const active = equippedSkinFor(equipped, id);
      const photoUrl = renderWeaponPhoto(id, active.id, 420, 180);

      const card = document.createElement('div');
      card.className = 'col-weapon-card armory-weapon-item';
      card.dataset.weapon = id;
      if (active.id !== 'default') card.classList.add('has-custom');

      const top = document.createElement('div');
      top.className = 'cw-top';
      const clsTag = document.createElement('span');
      clsTag.className = 'cw-class';
      clsTag.textContent = CLASS_LABEL[def.cls];
      top.appendChild(clsTag);

      if (skins.length > 1) {
        const badge = document.createElement('span');
        badge.className = 'cw-badge';
        badge.textContent = `스킨 ${skins.length}`;
        top.appendChild(badge);
      }

      const photoBox = document.createElement('div');
      photoBox.className = 'cw-photo-box';
      if (active.id !== 'default') {
        photoBox.style.background = `radial-gradient(ellipse at center, ${active.swatch[0]}33 0%, ${active.swatch[1]}18 52%, transparent 80%)`;
      }
      if (photoUrl) {
        const img = document.createElement('img');
        img.className = 'cw-photo';
        img.src = photoUrl;
        img.alt = `${def.name} ${active.name}`;
        img.draggable = false;
        photoBox.appendChild(img);
      }

      const foot = document.createElement('div');
      foot.className = 'cw-foot';
      const name = document.createElement('div');
      name.className = 'cw-name';
      name.textContent = def.name;
      const skinLabel = document.createElement('div');
      skinLabel.className = 'cw-skin';
      skinLabel.textContent = active.name;
      foot.append(name, skinLabel);

      card.append(top, photoBox, foot);
      card.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.selectedWeapon = id;
        this.previewSkinId = active.id;
        this.view = 'detail';
        this.render();
      });
      grid.appendChild(card);
    }

    this.body.appendChild(grid);
  }

  /** 2) 무기 상세 쇼케이스 + 총기 사진으로 스킨 선택 */
  private renderDetail(): void {
    const equipped = this.cb.getEquipped();
    const wDef = WEAPONS[this.selectedWeapon];
    const skins = skinsForWeapon(this.selectedWeapon);
    const equippedSkin = equippedSkinFor(equipped, this.selectedWeapon);
    const previewSkin = skins.find((s) => s.id === this.previewSkinId) ?? equippedSkin;
    const isEquipped = equippedSkin.id === previewSkin.id;

    this.backBtn.classList.remove('hidden');
    this.titleEl.textContent = `${wDef.name} · ${CLASS_LABEL[wDef.cls]}`;
    this.headerSub.textContent = `현재 장착: ${equippedSkin.name} · 아래 총기 사진을 눌러 스킨을 선택하세요`;

    const wrap = document.createElement('div');
    wrap.className = 'col-detail';

    // 상단: 대형 총기 사진 쇼케이스 + 스킨 정보/장착/미리듣기
    const stage = document.createElement('div');
    stage.className = 'col-stage';

    const hero = document.createElement('div');
    hero.className = 'col-hero';
    hero.style.background = `radial-gradient(ellipse at 50% 52%, ${previewSkin.swatch[0]}36 0%, ${previewSkin.swatch[1]}18 46%, rgb(9 14 23 / 88%) 82%)`;

    const heroUrl = renderWeaponPhoto(this.selectedWeapon, previewSkin.id, 720, 300);
    if (heroUrl) {
      const img = document.createElement('img');
      img.className = 'col-hero-img';
      img.src = heroUrl;
      img.alt = `${wDef.name} ${previewSkin.name}`;
      img.draggable = false;
      hero.appendChild(img);
    }

    // 쇼케이스 우측 하단 킬 배너 문양 미리보기
    const emblem = document.createElement('div');
    emblem.className = 'col-hero-emblem';
    emblem.innerHTML = KILL_BANNER_SKINS[previewSkin.killBanner].renderSvg(3, false);
    hero.appendChild(emblem);

    // 우측 스킨 상세·스펙·액션
    const info = document.createElement('div');
    info.className = 'col-info';

    const swatchBar = document.createElement('div');
    swatchBar.className = 'col-info-bar';
    swatchBar.style.background = `linear-gradient(90deg, ${previewSkin.swatch[0]}, ${previewSkin.swatch[1]} 65%, ${previewSkin.swatch[2]})`;

    const sName = document.createElement('div');
    sName.className = 'col-skin-name';
    sName.textContent = previewSkin.name;

    const sTag = document.createElement('div');
    sTag.className = 'col-skin-tag';
    sTag.textContent = previewSkin.tagline;

    const feats = document.createElement('div');
    feats.className = 'col-feats';
    for (const f of previewSkin.features) {
      const chip = document.createElement('span');
      chip.className = 'col-feat-chip';
      chip.textContent = f;
      feats.appendChild(chip);
    }

    // 무기 기본 스펙
    const stats = document.createElement('div');
    stats.className = 'col-stats';
    const addStat = (label: string, val: string): void => {
      const s = document.createElement('div');
      s.className = 'col-stat';
      s.innerHTML = `<span class="cs-lab">${label}</span><span class="cs-val">${val}</span>`;
      stats.appendChild(s);
    };
    addStat('피해량', wDef.pellets > 1 ? `${wDef.damage}×${wDef.pellets}` : String(wDef.damage));
    addStat('연사', `${wDef.rpm} RPM`);
    addStat('탄창', wDef.magSize > 0 ? `${wDef.magSize}/${wDef.reserve}` : '근접');

    const actions = document.createElement('div');
    actions.className = 'col-actions';

    if (wDef.cls !== 'knife') {
      const previewBtn = document.createElement('div');
      previewBtn.className = 'col-btn col-sound-btn';
      previewBtn.textContent = '총성 미리듣기';
      previewBtn.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.cb.onPreviewSound(this.selectedWeapon, previewSkin);
      });
      actions.appendChild(previewBtn);
    }

    const equipBtn = document.createElement('div');
    equipBtn.className = isEquipped ? 'col-btn col-equip-btn equipped' : 'col-btn col-equip-btn';
    equipBtn.textContent = isEquipped ? '장착 중' : '스킨 장착';
    equipBtn.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      if (!isEquipped) {
        this.cb.onEquip(this.selectedWeapon, previewSkin.id);
        this.render();
      }
    });
    actions.appendChild(equipBtn);

    info.append(swatchBar, sName, sTag, feats, stats, actions);
    stage.append(hero, info);

    // 하단: 총기 사진으로 스킨 선택 스트립
    const stripSec = document.createElement('div');
    stripSec.className = 'col-strip-sec';
    const stripHead = document.createElement('div');
    stripHead.className = 'col-strip-head';
    stripHead.textContent = `보유 스킨 (${skins.length}) — 총기 사진을 눌러 선택`;

    const strip = document.createElement('div');
    strip.className = 'col-skin-strip';

    for (const skin of skins) {
      const active = skin.id === equippedSkin.id;
      const selected = skin.id === previewSkin.id;
      const thumbUrl = renderWeaponPhoto(this.selectedWeapon, skin.id, 360, 148);

      const card = document.createElement('div');
      card.className = 'col-skin-photo-card armory-skin-card';
      card.dataset.skin = skin.id;
      card.classList.toggle('selected', selected);
      card.classList.toggle('equipped', active);

      const bar = document.createElement('div');
      bar.className = 'csp-bar';
      bar.style.background = `linear-gradient(90deg, ${skin.swatch[0]}, ${skin.swatch[1]} 65%, ${skin.swatch[2]})`;

      const thumbBox = document.createElement('div');
      thumbBox.className = 'csp-photo-box';
      if (thumbUrl) {
        const img = document.createElement('img');
        img.className = 'csp-photo';
        img.src = thumbUrl;
        img.alt = `${wDef.name} ${skin.name}`;
        img.draggable = false;
        thumbBox.appendChild(img);
      }

      const meta = document.createElement('div');
      meta.className = 'csp-meta';
      const label = document.createElement('span');
      label.className = 'csp-name';
      label.textContent = skin.name;
      const badge = document.createElement('span');
      badge.className = active ? 'csp-badge on' : 'csp-badge';
      badge.textContent = active ? '장착 중' : '선택';
      meta.append(label, badge);

      card.append(bar, thumbBox, meta);
      card.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.previewSkinId = skin.id;
        // 스킨 총기 사진을 누르면 즉시 선택 및 장착
        if (equippedSkin.id !== skin.id) {
          this.cb.onEquip(this.selectedWeapon, skin.id);
        }
        this.render();
      });
      strip.appendChild(card);
    }

    stripSec.append(stripHead, strip);
    wrap.append(stage, stripSec);
    this.body.appendChild(wrap);
  }
}
