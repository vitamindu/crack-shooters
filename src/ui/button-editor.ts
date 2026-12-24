/**
 * 버튼 배치 편집(§F-2 F2-11): 원형 버튼들을 끌어 옮기고, 고른 버튼 크기를 60~160%로.
 * "저장"하기 전까지는 연습본(draft)만 바꾼다. 화면 밖으로는 못 나간다.
 */
import { BUTTONS, type ButtonId } from '../data/controls';
import { RANGE, type ButtonPlace } from '../data/settings';
import { ICON } from './icons';
import type { DesignFit } from './layout';
import { clampPlace, type SettingsStore } from './settings-store';
import type { TouchControls } from './touch';

const IDS = Object.keys(BUTTONS) as ButtonId[];
const NAME: Record<ButtonId, string> = {
  fire: '발사', fire2: '보조 발사', jump: '점프', crouch: '앉기', reload: '장전', scope: '조준', ult: '궁극기', knife: '칼', skill: '능력', recall: '앵커 회수', bomb: '설치·해체',
};

function div(parent: HTMLElement, cls: string, text?: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text !== undefined) d.textContent = text;
  parent.appendChild(d);
  return d;
}

export class ButtonEditor {
  readonly root: HTMLDivElement;
  private ghosts = {} as Record<ButtonId, HTMLDivElement>;
  private draft = {} as Record<ButtonId, ButtonPlace>;
  private selected: ButtonId = 'fire';
  private drag: { id: ButtonId; pointer: number; dx: number; dy: number } | null = null;
  private nameEl: HTMLDivElement;
  private slider: HTMLInputElement;
  private valueEl: HTMLDivElement;

  constructor(
    private readonly store: SettingsStore,
    private readonly controls: TouchControls,
    private readonly getFit: () => DesignFit,
    private readonly click: () => void,
  ) {
    this.root = document.createElement('div');
    this.root.id = 'button-editor';
    this.root.className = 'hidden';
    document.body.appendChild(this.root);
    div(this.root, 'be-hint', '버튼을 끌어 옮기세요. 고른 버튼의 크기는 위 막대로 바꿉니다.');
    for (const id of IDS) {
      const b = BUTTONS[id];
      const g = div(this.root, `be-ghost be-${id}`);
      g.dataset.id = id;
      g.style.width = g.style.height = `${b.r * 2}px`;
      if ('icon' in b) g.innerHTML = ICON[b.icon];
      else g.textContent = b.label;
      this.ghosts[id] = g;
    }
    const bar = div(this.root, 'be-bar');
    this.nameEl = div(bar, 'be-name');
    this.slider = document.createElement('input');
    this.slider.type = 'range';
    this.slider.className = 'be-slider';
    this.slider.min = String(RANGE.buttonScale.min);
    this.slider.max = String(RANGE.buttonScale.max);
    this.slider.step = String(RANGE.buttonScale.step);
    bar.appendChild(this.slider);
    this.valueEl = div(bar, 'be-value');
    this.slider.addEventListener('input', () => {
      const id = this.selected;
      this.draft[id] = clampPlace(id, { ...this.draft[id], scale: Number(this.slider.value) });
      this.render();
    });
    const actions = div(bar, 'be-actions');
    const reset = div(actions, 'be-btn be-reset', '기본값으로');
    const cancel = div(actions, 'be-btn be-cancel', '취소');
    const save = div(actions, 'be-btn be-save', '저장');
    const tap = (el: HTMLElement, f: () => void) => el.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.click();
      f();
    });
    tap(reset, () => {
      for (const id of IDS) this.draft[id] = { x: BUTTONS[id].x, y: BUTTONS[id].y, scale: 1 };
      this.render();
    });
    tap(cancel, () => this.close());
    tap(save, () => {
      const out: Partial<Record<ButtonId, ButtonPlace>> = {};
      for (const id of IDS) {
        const d = this.draft[id];
        // 기본과 같으면 저장하지 않는다(나중에 기본 배치가 바뀌어도 따라가게)
        if (d.x !== BUTTONS[id].x || d.y !== BUTTONS[id].y || d.scale !== 1) out[id] = d;
      }
      this.store.set({ buttons: out });
      this.close();
    });
    this.root.addEventListener('pointerdown', this.onDown);
    this.root.addEventListener('pointermove', this.onMove);
    this.root.addEventListener('pointerup', this.onUp);
    this.root.addEventListener('pointercancel', this.onUp);
  }

  get isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  open(): void {
    const saved = this.store.value.buttons;
    for (const id of IDS) {
      const s = saved[id];
      this.draft[id] = s ? { ...s } : { x: BUTTONS[id].x, y: BUTTONS[id].y, scale: 1 };
    }
    this.controls.reset();
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.drag = null;
    this.root.classList.add('hidden');
  }

  private render(): void {
    for (const id of IDS) {
      const b = BUTTONS[id];
      const d = this.draft[id];
      const g = this.ghosts[id];
      g.style.left = `${d.x - b.r}px`;
      g.style.top = `${d.y - b.r}px`;
      g.style.transform = `scale(${d.scale})`;
      g.classList.toggle('selected', id === this.selected);
    }
    const sel = this.draft[this.selected];
    this.nameEl.textContent = `고른 버튼: ${NAME[this.selected]}`;
    this.slider.value = String(sel.scale);
    this.valueEl.textContent = `${Math.round(sel.scale * 100)}%`;
  }

  private toDesign(e: PointerEvent): { x: number; y: number } {
    const fit = this.getFit();
    return { x: (e.clientX - fit.offsetX) / fit.scale, y: (e.clientY - fit.offsetY) / fit.scale };
  }

  private onDown = (e: PointerEvent): void => {
    const target = (e.target as HTMLElement).closest('.be-ghost') as HTMLElement | null;
    if (!target) return;
    e.preventDefault();
    const id = target.dataset.id as ButtonId;
    const p = this.toDesign(e);
    this.selected = id;
    this.drag = { id, pointer: e.pointerId, dx: this.draft[id].x - p.x, dy: this.draft[id].y - p.y };
    this.root.setPointerCapture?.(e.pointerId);
    this.render();
  };

  private onMove = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || d.pointer !== e.pointerId) return;
    const p = this.toDesign(e);
    this.draft[d.id] = clampPlace(d.id, { ...this.draft[d.id], x: Math.round(p.x + d.dx), y: Math.round(p.y + d.dy) });
    this.render();
  };

  private onUp = (e: PointerEvent): void => {
    if (this.drag && this.drag.pointer === e.pointerId) this.drag = null;
  };
}
