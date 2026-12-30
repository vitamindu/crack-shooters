/**
 * 설정 화면(§F-2): 조작 · 조준선 · 그래픽 · 소리 · 버튼 배치 탭. 바꾸면 바로 저장·적용된다.
 * 메뉴와 경기 중(톱니 버튼) 모두에서 연다. 설계 좌표 1280×800 루트 위에 그린다.
 */
import { CROSSHAIR_COLORS, DEFAULT_CROSSHAIR, ENEMY_OUTLINE_COLORS, DEFAULT_SETTINGS, RANGE, type GraphicsQuality, type InputMode, type Settings } from '../data/settings';
import { PC_KEY_HELP } from '../data/controls';
import { Crosshair } from './crosshair';
import { canFullscreen, isFullscreen, onFullscreenChange, toggleFullscreen } from './fullscreen';
import { wantsPc } from './pc-controls';
import type { SettingsStore } from './settings-store';

type Tab = 'control' | 'crosshair' | 'graphics' | 'sound' | 'buttons';
const TABS: { id: Tab; name: string }[] = [
  { id: 'control', name: '조작' },
  { id: 'crosshair', name: '조준선' },
  { id: 'graphics', name: '그래픽' },
  { id: 'sound', name: '소리' },
  { id: 'buttons', name: '버튼 배치' },
];

function div(parent: HTMLElement, cls: string, text?: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text !== undefined) d.textContent = text;
  parent.appendChild(d);
  return d;
}

/** 누르면 바로 반응(터치에서 click 지연·드래그 오인 없이) */
function onTap(el: HTMLElement, f: () => void): void {
  el.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    f();
  });
}

interface Hooks {
  /** 열림·닫힘(경기 멈춤 등) */
  onOpenChange: (open: boolean) => void;
  /** "버튼 배치 편집" */
  onEditButtons: () => void;
  /** 버튼 소리 */
  onClick: () => void;
}

export class SettingsScreen {
  readonly root: HTMLDivElement;
  private body: HTMLDivElement;
  private tab: Tab = 'control';
  private tabEls = new Map<Tab, HTMLDivElement>();
  /** 지금 탭의 화면을 값에 맞추는 함수들(다른 곳에서 바뀌어도 맞춘다) */
  private refreshers: ((s: Settings) => void)[] = [];
  private preview: Crosshair | null = null;

  constructor(private readonly store: SettingsStore, private readonly hooks: Hooks) {
    this.root = document.createElement('div');
    this.root.id = 'settings';
    this.root.className = 'hidden';
    document.body.appendChild(this.root);
    // 뒤쪽 화면으로 터치가 새지 않게
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    const panel = div(this.root, 'set-panel');
    const head = div(panel, 'set-head');
    div(head, 'set-title', '설정');
    const close = div(head, 'set-close', '닫기');
    onTap(close, () => this.close());
    const tabs = div(panel, 'set-tabs');
    for (const t of TABS) {
      const el = div(tabs, 'set-tab', t.name);
      el.dataset.tab = t.id;
      onTap(el, () => {
        this.hooks.onClick();
        this.show(t.id);
      });
      this.tabEls.set(t.id, el);
    }
    this.body = div(panel, 'set-body');
    store.subscribe((s) => {
      for (const f of this.refreshers) f(s);
    });
  }

  get isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  open(tab: Tab = this.tab): void {
    this.root.classList.remove('hidden');
    this.show(tab);
    this.hooks.onOpenChange(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.root.classList.add('hidden');
    this.preview = null;
    this.hooks.onOpenChange(false);
  }

  private show(tab: Tab): void {
    this.tab = tab;
    for (const [id, el] of this.tabEls) el.classList.toggle('on', id === tab);
    this.body.textContent = '';
    this.refreshers = [];
    this.preview = null;
    if (tab === 'control') this.buildControl();
    else if (tab === 'crosshair') this.buildCrosshair();
    else if (tab === 'graphics') this.buildGraphics();
    else if (tab === 'sound') this.buildSound();
    else this.buildButtons();
    for (const f of this.refreshers) f(this.store.value);
  }

  // ── 줄 만들기 ───────────────────────────────────────
  private slider(
    parent: HTMLElement, key: string, label: string, r: { min: number; max: number; step: number },
    get: (s: Settings) => number, set: (v: number) => void, fmt: (v: number) => string,
  ): void {
    const row = div(parent, 'set-row');
    row.dataset.key = key;
    div(row, 'set-label', label);
    const input = document.createElement('input');
    input.type = 'range';
    input.className = 'set-slider';
    input.min = String(r.min);
    input.max = String(r.max);
    input.step = String(r.step);
    row.appendChild(input);
    const val = div(row, 'set-value');
    input.addEventListener('input', () => set(Number(input.value)));
    this.refreshers.push((s) => {
      const v = get(s);
      if (Number(input.value) !== v) input.value = String(v);
      val.textContent = fmt(v);
    });
  }

  private toggle(parent: HTMLElement, key: string, label: string, get: (s: Settings) => boolean, set: (v: boolean) => void): void {
    const row = div(parent, 'set-row');
    row.dataset.key = key;
    div(row, 'set-label', label);
    const sw = div(row, 'set-switch');
    div(sw, 'set-knob');
    onTap(sw, () => {
      this.hooks.onClick();
      set(!get(this.store.value));
    });
    this.refreshers.push((s) => sw.classList.toggle('on', get(s)));
  }

  private choices<T extends string>(
    parent: HTMLElement, key: string, label: string, items: readonly { id: T; name: string; color?: string }[],
    get: (s: Settings) => T, set: (v: T) => void,
  ): void {
    const row = div(parent, 'set-row');
    row.dataset.key = key;
    div(row, 'set-label', label);
    const box = div(row, 'set-choices');
    const els = items.map((it) => {
      const c = div(box, it.color ? 'set-chip color' : 'set-chip', it.color ? '' : it.name);
      c.dataset.value = it.id;
      if (it.color) {
        c.style.background = it.color;
        c.setAttribute('aria-label', it.name);
      }
      onTap(c, () => {
        this.hooks.onClick();
        set(it.id);
      });
      return c;
    });
    this.refreshers.push((s) => els.forEach((c, i) => c.classList.toggle('on', items[i]!.id === get(s))));
  }

  private resetButton(parent: HTMLElement, label: string, f: () => void): void {
    const b = div(parent, 'set-btn set-reset', label);
    onTap(b, () => {
      this.hooks.onClick();
      f();
    });
  }

  // ── 탭 ──────────────────────────────────────────────
  private buildControl(): void {
    const st = this.store;
    const col = div(this.body, 'set-col');
    const modes: { id: InputMode; name: string }[] = [{ id: 'auto', name: '자동' }, { id: 'touch', name: '터치' }, { id: 'pc', name: '컴퓨터' }];
    this.choices(col, 'input', '조작 방식', modes, (s) => s.input, (v) => {
      st.set({ input: v });
      this.show('control');
    });
    if (wantsPc(st.value.input)) {
      this.buildPcControl(col);
      return;
    }
    this.slider(col, 'sensX', '가로 감도', RANGE.sens, (s) => s.sensX, (v) => st.set({ sensX: v }), (v) => v.toFixed(2));
    this.slider(col, 'sensY', '세로 감도', RANGE.sens, (s) => s.sensY, (v) => st.set({ sensY: v }), (v) => v.toFixed(2));
    this.slider(col, 'scopeSens', '조준(줌) 중 감도', RANGE.scopeSens, (s) => s.scopeSens, (v) => st.set({ scopeSens: v }), (v) => `×${v.toFixed(2)}`);
    this.toggle(col, 'aimAssist', '에임 어시스트(적 위에서 시점 감속)', (s) => s.aimAssist, (v) => st.set({ aimAssist: v }));
    this.toggle(col, 'gyro', '자이로(기기를 돌려 조준)', (s) => s.gyro, (v) => st.set({ gyro: v }));
    this.slider(col, 'gyroSens', '자이로 감도', RANGE.gyroSens, (s) => s.gyroSens, (v) => st.set({ gyroSens: v }), (v) => `×${v.toFixed(1)}`);
    const d = DEFAULT_SETTINGS;
    this.resetButton(col, '이 탭 기본값으로', () => st.set({ sensX: d.sensX, sensY: d.sensY, scopeSens: d.scopeSens, aimAssist: d.aimAssist, gyro: d.gyro, gyroSens: d.gyroSens }));
  }

  private buildPcControl(col: HTMLElement): void {
    const st = this.store;
    const d = DEFAULT_SETTINGS;
    this.slider(col, 'mouseSens', '마우스 감도', RANGE.mouseSens, (s) => s.mouseSens, (v) => st.set({ mouseSens: v }), (v) => v.toFixed(3));
    this.slider(col, 'scopeSens', '조준(줌) 중 감도', RANGE.scopeSens, (s) => s.scopeSens, (v) => st.set({ scopeSens: v }), (v) => `×${v.toFixed(2)}`);
    const keys = div(col, 'pc-keys');
    for (const [key, what] of PC_KEY_HELP) {
      const k = div(keys, 'pc-key');
      div(k, 'pc-cap', key);
      div(k, 'pc-what', what);
    }
    this.resetButton(col, '이 탭 기본값으로', () => st.set({ mouseSens: d.mouseSens, scopeSens: d.scopeSens }));
  }

  private buildCrosshair(): void {
    const st = this.store;
    const wrap = div(this.body, 'set-split');
    const left = div(wrap, 'set-preview');
    const anchor = div(left, 'set-preview-anchor');
    this.preview = new Crosshair(anchor, 'crosshair-preview');
    let spreadT = 0;
    // 미리보기: 벌어짐을 켜면 천천히 벌어졌다 오므라든다
    const tick = () => {
      if (!this.preview) return;
      spreadT += 0.05;
      this.preview.setSpread((Math.sin(spreadT) + 1) * 6);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    this.refreshers.push((s) => this.preview?.apply(s.crosshair));
    const col = div(wrap, 'set-col');
    const colors = CROSSHAIR_COLORS.map((c) => ({ id: c.id, name: c.name, color: c.hex }));
    this.choices(col, 'color', '색', colors, (s) => s.crosshair.color, (v) => st.set({ crosshair: { color: v } }));
    this.slider(col, 'length', '선 길이', RANGE.length, (s) => s.crosshair.length, (v) => st.set({ crosshair: { length: v } }), (v) => `${v}`);
    this.slider(col, 'thickness', '두께', RANGE.thickness, (s) => s.crosshair.thickness, (v) => st.set({ crosshair: { thickness: v } }), (v) => `${v}`);
    this.slider(col, 'gap', '가운데 간격', RANGE.gap, (s) => s.crosshair.gap, (v) => st.set({ crosshair: { gap: v } }), (v) => `${v}`);
    this.slider(col, 'opacity', '불투명도', RANGE.opacity, (s) => s.crosshair.opacity, (v) => st.set({ crosshair: { opacity: v } }), (v) => `${Math.round(v * 100)}%`);
    this.toggle(col, 'dot', '가운데 점', (s) => s.crosshair.dot, (v) => st.set({ crosshair: { dot: v } }));
    this.toggle(col, 'outline', '검은 테두리', (s) => s.crosshair.outline, (v) => st.set({ crosshair: { outline: v } }));
    this.toggle(col, 'dynamic', '움직이고 쏠 때 벌어짐', (s) => s.crosshair.dynamic, (v) => st.set({ crosshair: { dynamic: v } }));
    this.resetButton(col, '이 탭 기본값으로', () => st.set({ crosshair: { ...DEFAULT_CROSSHAIR } }));
  }

  private buildGraphics(): void {
    const st = this.store;
    const col = div(this.body, 'set-col');
    const q: { id: GraphicsQuality; name: string }[] = [
      { id: 'auto', name: '자동' },
      { id: 'high', name: '높음' },
      { id: 'low', name: '낮음' },
    ];
    this.choices(col, 'graphics', '그래픽 품질', q, (s) => s.graphics, (v) => st.set({ graphics: v }));
    div(col, 'set-note', '자동: 높음으로 시작해 끊기면 해상도를 낮춥니다. 낮음: 해상도·그림자를 줄여 더 부드럽게. 계단 현상 보정은 게임을 다시 켜야 바뀝니다.');
    const outline = ENEMY_OUTLINE_COLORS.map((c) => ({ id: c.id, name: c.name, color: c.hex }));
    this.choices(col, 'enemyOutline', '적 테두리 색', outline, (s) => s.enemyOutline, (v) => st.set({ enemyOutline: v }));
    this.toggle(col, 'showFps', 'FPS 표시', (s) => s.showFps, (v) => st.set({ showFps: v }));
    if (canFullscreen()) {
      const row = div(col, 'set-row');
      div(row, 'set-label', '전체화면');
      const btn = div(row, 'set-toggle');
      btn.dataset.key = 'fullscreen';
      const syncFs = (full: boolean): void => {
        btn.classList.toggle('on', full);
        btn.textContent = full ? '켜짐' : '꺼짐';
      };
      syncFs(isFullscreen());
      onTap(btn, () => {
        this.hooks.onClick();
        toggleFullscreen();
      });
      const unsub = onFullscreenChange(syncFs);
      // 탭이 바뀌면 body가 비워지므로, 요소가 분리되면 리스너 해제
      const origCleanup = (): void => {
        if (!btn.isConnected) unsub();
      };
      this.refreshers.push(origCleanup);
    }
    this.resetButton(col, '이 탭 기본값으로', () => st.set({ graphics: DEFAULT_SETTINGS.graphics, enemyOutline: DEFAULT_SETTINGS.enemyOutline, showFps: DEFAULT_SETTINGS.showFps }));
  }

  private buildSound(): void {
    const st = this.store;
    const col = div(this.body, 'set-col');
    this.slider(col, 'volume', '전체 소리 크기', RANGE.volume, (s) => s.volume, (v) => st.set({ volume: v }), (v) => `${v}`);
    this.resetButton(col, '이 탭 기본값으로', () => st.set({ volume: DEFAULT_SETTINGS.volume }));
  }

  private buildButtons(): void {
    const col = div(this.body, 'set-col');
    div(col, 'set-note', '편집 화면에서 버튼을 끌어 옮기고, 버튼을 고른 뒤 아래 막대로 크기를 바꿉니다(60~160%).');
    const edit = div(col, 'set-btn set-edit', '버튼 배치 편집');
    onTap(edit, () => {
      this.hooks.onClick();
      this.close();
      this.hooks.onEditButtons();
    });
    this.resetButton(col, '기본 배치로', () => this.store.set({ buttons: {} }));
  }
}
