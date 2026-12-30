/**
 * 컴퓨터 조작(§F-3): 키보드 + 마우스. 터치 버튼과 같은 길(TouchControls의 가상 버튼)로 넣어서 엔진·서버는 그대로다.
 * 경기 중에는 마우스를 화면에 가두고(pointer lock), 창을 열면 풀어 준다. Esc로 풀리면 멈춤 창을 띄운다.
 */
import { PC_KEYS, PC_KEY_HELP, PC_MOVE } from '../data/controls';
import type { WeaponSlot } from '../data/weapons';
import type { InputMode } from '../data/settings';
import type { TouchControls } from './touch';

/** 컴퓨터 조작을 쓸 기기인가. auto면 주로 쓰는 포인터가 마우스인지 본다(태블릿은 터치로 나온다) */
export function wantsPc(mode: InputMode): boolean {
  if (mode !== 'auto') return mode === 'pc';
  return typeof matchMedia === 'function' && matchMedia('(pointer: fine) and (hover: hover)').matches;
}

/** 지금 컴퓨터 조작 화면인가(안내 문구용) */
export function isPc(): boolean {
  return typeof document !== 'undefined' && document.body.classList.contains('pc');
}

/** 누른 방향키 → 조이스틱 값. 대각선도 길이 1, 걷기 키를 누르면 걷기 세기 */
export function moveFrom(down: ReadonlySet<string>): { x: number; y: number } {
  const on = (k: string): number => (down.has(k) ? 1 : 0);
  const x = on(PC_KEYS.right) - on(PC_KEYS.left);
  const y = on(PC_KEYS.forward) - on(PC_KEYS.back);
  const d = Math.hypot(x, y);
  if (d === 0) return { x: 0, y: 0 };
  const k = (down.has(PC_KEYS.walk) ? PC_MOVE.walk : 1) / d;
  return { x: x * k, y: y * k };
}

export interface PcHooks {
  slot(slot: WeaponSlot): void;
  drop(): void;
  dropBomb(): void;
  /** 줍기. 주울 것이 없으면 false */
  pickup(): boolean;
  /** 내가 폭탄을 가지고 있나 */
  carrying(): boolean;
  canDefuse(): boolean;
  /** 앵커·화염병·트랩을 손에 들고 있나 */
  holding(): boolean;
  /** 구매 창 / 무기 선택 창 여닫기 */
  shop(): void;
  map(): void;
  scores(open: boolean): void;
  /** 커서가 필요한 창이 떠 있을 때 Esc */
  closePanel(): void;
  /** 왼쪽 클릭(관전 중이면 다음 아군) */
  click(): void;
  settings(): void;
  fullscreen(): void;
  exit(button: HTMLElement): void;
}

const typing = (e: Event): boolean => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
};

type LockTarget = HTMLElement & { requestPointerLock(o?: { unadjustedMovement?: boolean }): Promise<void> | undefined };
type KeyboardLock = { lock?: (keys: string[]) => Promise<void>; unlock?: () => void };
const keyboardLock = (): KeyboardLock | undefined => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

export class PcControls {
  active = false;
  /** 폭탄을 손에 들고 있다(화면과 입력만: 엔진은 설치 입력만 안다) */
  bombOut = false;
  /** 폭탄을 든 뒤 왼쪽 버튼을 누르고 있다 */
  private plantClick = false;
  /** 전체화면으로 하던 중이었다: Esc로 풀렸다면 계속하기 때 다시 켠다 */
  private wasFull = false;
  /** 마우스 1칸당 도 */
  sens = 0.07;
  private readonly down = new Set<string>();
  private playing = false;
  private cursor = true;
  private asked = false;
  /** 이때까지는 가두는 중으로 본다(멈춤 창이 깜빡이지 않게) */
  private pendingUntil = 0;
  private retry = 0;
  private readonly panel: HTMLDivElement;
  private readonly note: HTMLDivElement;
  private readonly exitBtn: HTMLDivElement;

  constructor(private readonly target: HTMLElement, hud: HTMLElement, private readonly controls: TouchControls, private readonly hooks: PcHooks) {
    const div = (parent: HTMLElement, cls: string, text = ''): HTMLDivElement => {
      const d = document.createElement('div');
      d.className = cls;
      d.textContent = text;
      parent.appendChild(d);
      return d;
    };
    this.panel = div(hud, 'pc-pause hidden');
    const box = div(this.panel, 'pc-box');
    div(box, 'pc-title', '일시 정지');
    this.note = div(box, 'pc-note');
    const row = div(box, 'pc-btns');
    const btn = (cls: string, text: string, f: (el: HTMLElement) => void): HTMLDivElement => {
      const b = div(row, `pc-btn ${cls}`, text);
      b.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        f(b);
      });
      return b;
    };
    btn('pc-resume', '계속하기', () => this.resume());
    btn('pc-settings', '설정', () => hooks.settings());
    btn('pc-full', '전체화면', () => {
      this.wasFull = false;
      hooks.fullscreen();
    });
    this.exitBtn = btn('pc-exit', '나가기', (el) => hooks.exit(el));
    const keys = div(box, 'pc-keys');
    for (const [key, what] of PC_KEY_HELP) {
      const k = div(keys, 'pc-key');
      div(k, 'pc-cap', key);
      div(k, 'pc-what', what);
    }

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', () => this.release());
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('mousedown', this.onMouseDown);
    document.addEventListener('mouseup', this.onMouseUp);
    // 앉은 채(Ctrl) 휠을 굴려도 화면이 확대되지 않게
    window.addEventListener('wheel', (e) => {
      if (this.active && this.locked && e.ctrlKey) e.preventDefault();
    }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      this.pendingUntil = 0;
      if (this.locked) {
        this.holdKeys();
      } else {
        keyboardLock()?.unlock?.();
        this.release();
      }
    });
    document.addEventListener('fullscreenchange', () => {
      if (this.locked) this.holdKeys();
    });
    // 경기 중에 실수로 탭을 닫지 않게 한 번 묻는다(전체화면이 아니면 앉아서 앞으로 가는 Ctrl+W가 탭 닫기다)
    window.addEventListener('beforeunload', (e) => {
      if (this.active && this.playing) e.preventDefault();
    });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.target;
  }

  /** 멈춤 창이 떠 있는가 */
  get stopped(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  setActive(on: boolean): void {
    this.active = on;
    document.body.classList.toggle('pc', on);
    this.controls.touch = !on;
    if (!on) {
      this.panel.classList.add('hidden');
      this.bombOut = false;
      this.release();
      if (this.locked) document.exitPointerLock();
    }
  }

  /** 프레임마다. playing: 경기 화면이 떠 있다, cursor: 커서가 필요한 창이 떠 있다 */
  update(playing: boolean, cursor: boolean, online: boolean): void {
    this.playing = playing;
    this.cursor = cursor;
    if (!this.active) return;
    const want = playing && !cursor;
    if (!want) {
      this.asked = false;
      this.pendingUntil = 0;
      clearTimeout(this.retry);
      if (this.locked) document.exitPointerLock();
      this.release();
    } else if (!this.asked) {
      this.asked = true;
      if (!this.locked) void this.lock();
    }
    const stop = want && !this.locked && performance.now() > this.pendingUntil;
    if (stop && !this.stopped) this.exitBtn.textContent = '나가기';
    this.panel.classList.toggle('hidden', !stop);
    if (this.bombOut && !this.hooks.carrying()) this.stow();
    if (stop) this.note.textContent = online ? '온라인 경기는 멈추지 않는다. 계속하기를 누르면 돌아간다' : '계속하기를 누르면 경기로 돌아간다';
    if (!this.locked) return;
    const m = moveFrom(this.down);
    if (this.bombOut) {
      // 지점에 들어서기 전부터 누르고 있어도 되게 매번 본다(지점 밖이면 버튼이 없어 안 눌린다)
      const plant = this.plantClick || this.down.has(PC_KEYS.bomb);
      if (plant !== this.controls.isHeld('bomb')) this.controls.key('bomb', plant);
    }
    this.controls.moveX = m.x;
    this.controls.moveY = m.y;
    this.controls.crouch = this.down.has(PC_KEYS.crouch);
  }

  /** 전체화면이면 Ctrl+W 같은 브라우저 단축키에 창이 닫히지 않게 키를 받아 온다 */
  private holdKeys(): void {
    if (!document.fullscreenElement) return;
    this.wasFull = true;
    void keyboardLock()?.lock?.(Object.values(PC_KEYS)).catch(() => undefined);
  }

  /** 폭탄을 도로 넣고 총을 든다 */
  private stow(): void {
    this.bombOut = false;
    this.plantClick = false;
    this.controls.key('bomb', false);
  }

  private resume(): void {
    void this.lock().then((ok) => {
      // Esc로 푼 직후에는 브라우저가 잠깐 거절한다. 한 번만 다시 해 본다
      if (ok) return;
      clearTimeout(this.retry);
      this.retry = window.setTimeout(() => {
        if (this.active && this.playing && !this.cursor && !this.locked) void this.lock();
      }, 1300);
    });
    if (this.wasFull && !document.fullscreenElement) this.hooks.fullscreen();
  }

  private async lock(): Promise<boolean> {
    this.pendingUntil = performance.now() + 400;
    const el = this.target as LockTarget;
    try {
      // 운영체제의 마우스 가속을 끈다(C8). 못 하는 곳은 그냥 가둔다
      await el.requestPointerLock({ unadjustedMovement: true });
      return true;
    } catch (err) {
      if ((err as DOMException | null)?.name === 'NotSupportedError') {
        try {
          await el.requestPointerLock();
          return true;
        } catch {
          // 아래에서 처리
        }
      }
      this.pendingUntil = 0;
      return false;
    }
  }

  private release(): void {
    if (this.down.size > 0) this.hooks.scores(false);
    this.down.clear();
    this.plantClick = false;
    if (!this.active) return;
    this.controls.releaseKeys();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.active || !this.playing || typing(e)) return;
    if (!this.locked) {
      if (this.cursor && !e.repeat && (e.code === 'Escape' || e.code === PC_KEYS.shop)) {
        e.preventDefault();
        this.hooks.closePanel();
      }
      return;
    }
    const code = e.code;
    if (!(Object.values(PC_KEYS) as string[]).includes(code)) {
      // 앉은 채(Ctrl) 다른 키를 눌러 인쇄·저장 창이 뜨지 않게
      if (e.ctrlKey) e.preventDefault();
      return;
    }
    e.preventDefault();
    if (e.repeat) return;
    this.down.add(code);
    const c = this.controls;
    const h = this.hooks;
    switch (code) {
      case PC_KEYS.jump: c.key('jump', true); break;
      case PC_KEYS.reload: if (!this.bombOut) c.key('reload', true); break;
      case PC_KEYS.skill:
        this.stow();
        // 이미 들고 있으면 도로 넣는다(설치·던지기는 왼쪽 클릭)
        c.key(h.holding() ? 'recall' : 'skill', true);
        break;
      case PC_KEYS.ult:
        this.stow();
        c.key('ult', true);
        break;
      case PC_KEYS.use:
        if (h.canDefuse()) c.key('bomb', true);
        else if (h.holding() || !h.pickup()) c.key('recall', true);
        break;
      case PC_KEYS.primary: this.stow(); h.slot('primary'); break;
      case PC_KEYS.secondary: this.stow(); h.slot('secondary'); break;
      case PC_KEYS.knife: this.stow(); h.slot('melee'); break;
      case PC_KEYS.bomb:
        if (!h.carrying()) break;
        if (h.holding()) c.key('recall', true);
        c.key('fire', false);
        this.bombOut = true;
        break;
      case PC_KEYS.drop:
        if (this.bombOut) {
          h.dropBomb();
          this.stow();
        } else h.drop();
        break;
      case PC_KEYS.shop: h.shop(); break;
      case PC_KEYS.map: h.map(); break;
      case PC_KEYS.scores: h.scores(true); break;
      default: break;
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (!this.down.delete(e.code)) return;
    const c = this.controls;
    switch (e.code) {
      case PC_KEYS.jump: c.key('jump', false); break;
      case PC_KEYS.reload: c.key('reload', false); break;
      case PC_KEYS.skill:
        c.key('skill', false);
        c.key('recall', false);
        break;
      case PC_KEYS.ult: c.key('ult', false); break;
      case PC_KEYS.use:
        c.key('bomb', false);
        c.key('recall', false);
        break;
      case PC_KEYS.bomb: c.key('recall', false); break;
      case PC_KEYS.scores: this.hooks.scores(false); break;
      default: break;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.active && this.locked) this.controls.turn(e.movementX * this.sens, e.movementY * this.sens);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.active || !this.locked) return;
    e.preventDefault();
    if (e.button === 0) {
      if (this.bombOut) this.plantClick = true;
      // 앵커·화염병·트랩을 들고 있으면 왼쪽 클릭이 설치·던지기
      else this.controls.key(this.hooks.holding() ? 'skill' : 'fire', true);
      this.hooks.click();
    } else if (e.button === 2 && !this.bombOut) this.controls.key('scope', true);
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (!this.active) return;
    if (e.button === 0) {
      this.plantClick = false;
      this.controls.key('fire', false);
      this.controls.key('skill', false);
    }
    else if (e.button === 2) this.controls.key('scope', false);
  };
}

