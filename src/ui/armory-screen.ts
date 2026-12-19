/**
 * 로비 무기고(스킨) 화면: 무기별 장착 스킨을 고르고 킬 배너 문양·총성을 미리 확인한다.
 */
import {
  equippedSkinFor,
  skinsForWeapon,
  type EquippedSkins,
  type SkinId,
  type WeaponSkinDef,
} from '../data/skins';
import { WEAPONS, type WeaponId } from '../data/weapons';
import { KILL_BANNER_SKINS } from './kill-banner';

const ARMORY_WEAPONS: readonly WeaponId[] = ['viper', 'lancer', 'buzz', 'longshot', 'breacher', 'hammer', 'spark'];

export interface ArmoryCallbacks {
  getEquipped: () => EquippedSkins;
  onEquip: (weapon: WeaponId, skin: SkinId) => void;
  onPreviewSound: (weapon: WeaponId, skin: WeaponSkinDef) => void;
}

export class ArmoryScreen {
  private readonly root: HTMLDivElement;
  private readonly weaponList: HTMLDivElement;
  private readonly skinList: HTMLDivElement;
  private readonly headerSub: HTMLDivElement;
  private selected: WeaponId = 'viper';
  private readonly cb: ArmoryCallbacks;

  constructor(cb: ArmoryCallbacks) {
    this.cb = cb;
    this.root = document.createElement('div');
    this.root.className = 'armory-overlay hidden';

    const panel = document.createElement('div');
    panel.className = 'armory-panel';

    const head = document.createElement('div');
    head.className = 'armory-head';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'armory-title-wrap';
    const title = document.createElement('div');
    title.className = 'armory-title';
    title.textContent = '무기고 · 스킨';
    this.headerSub = document.createElement('div');
    this.headerSub.className = 'armory-sub';
    titleWrap.append(title, this.headerSub);

    const close = document.createElement('div');
    close.className = 'armory-close';
    close.textContent = '닫기';
    close.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.hide();
    });
    head.append(titleWrap, close);

    const body = document.createElement('div');
    body.className = 'armory-body';
    this.weaponList = document.createElement('div');
    this.weaponList.className = 'armory-weapons';
    this.skinList = document.createElement('div');
    this.skinList.className = 'armory-skins';
    body.append(this.weaponList, this.skinList);

    panel.append(head, body);
    this.root.appendChild(panel);
    this.root.addEventListener('pointerup', (e) => {
      if (e.target === this.root) this.hide();
    });
    document.body.appendChild(this.root);
  }

  open(weapon: WeaponId = 'viper'): void {
    this.selected = weapon;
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
    const equipped = this.cb.getEquipped();
    this.weaponList.innerHTML = '';
    for (const id of ARMORY_WEAPONS) {
      const def = WEAPONS[id];
      const skins = skinsForWeapon(id);
      const active = equippedSkinFor(equipped, id);
      const item = document.createElement('div');
      item.className = 'armory-weapon-item';
      item.dataset.weapon = id;
      item.classList.toggle('selected', id === this.selected);

      const top = document.createElement('div');
      top.className = 'aw-top';
      const name = document.createElement('span');
      name.className = 'aw-name';
      name.textContent = def.name;
      top.appendChild(name);
      if (skins.length > 1) {
        const badge = document.createElement('span');
        badge.className = 'aw-badge';
        badge.textContent = `${skins.length}`;
        top.appendChild(badge);
      }

      const sub = document.createElement('div');
      sub.className = 'aw-skin';
      sub.textContent = active.name;
      item.append(top, sub);

      item.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.selected = id;
        this.render();
      });
      this.weaponList.appendChild(item);
    }

    const wDef = WEAPONS[this.selected];
    const currentSkin = equippedSkinFor(equipped, this.selected);
    this.headerSub.textContent = `${wDef.name} · 현재 장착: ${currentSkin.name}`;

    this.skinList.innerHTML = '';
    for (const skin of skinsForWeapon(this.selected)) {
      const isEquipped = currentSkin.id === skin.id;
      const card = document.createElement('div');
      card.className = 'armory-skin-card';
      card.dataset.skin = skin.id;
      card.classList.toggle('equipped', isEquipped);

      const bar = document.createElement('div');
      bar.className = 'as-swatch';
      bar.style.background = `linear-gradient(110deg, ${skin.swatch[0]}, ${skin.swatch[1]} 68%, ${skin.swatch[2]})`;

      const content = document.createElement('div');
      content.className = 'as-content';

      const info = document.createElement('div');
      info.className = 'as-info';
      const headRow = document.createElement('div');
      headRow.className = 'as-head-row';
      const name = document.createElement('div');
      name.className = 'as-name';
      name.textContent = skin.name;
      const state = document.createElement('div');
      state.className = isEquipped ? 'as-state on' : 'as-state';
      state.textContent = isEquipped ? '장착 중' : '장착하기';
      headRow.append(name, state);

      const tag = document.createElement('div');
      tag.className = 'as-tagline';
      tag.textContent = skin.tagline;

      const feats = document.createElement('div');
      feats.className = 'as-features';
      for (const f of skin.features) {
        const chip = document.createElement('span');
        chip.className = 'as-chip';
        chip.textContent = f;
        feats.appendChild(chip);
      }

      const actions = document.createElement('div');
      actions.className = 'as-actions';
      const preview = document.createElement('div');
      preview.className = 'as-preview-btn';
      preview.textContent = '총성 미리듣기';
      preview.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.cb.onPreviewSound(this.selected, skin);
      });
      actions.appendChild(preview);

      info.append(headRow, tag, feats, actions);

      const emblem = document.createElement('div');
      emblem.className = 'as-emblem';
      emblem.innerHTML = KILL_BANNER_SKINS[skin.killBanner].renderSvg(3, false);

      content.append(info, emblem);
      card.append(bar, content);

      card.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        if (!isEquipped) {
          this.cb.onEquip(this.selected, skin.id);
          this.render();
        }
      });
      this.skinList.appendChild(card);
    }
  }
}
