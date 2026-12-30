/**
 * 터치 조작(멀티터치): 왼쪽 아래 떠다니는 조이스틱, 오른쪽 절반 시점 드래그, 버튼들.
 * 모든 포인터를 한 곳에서 받아 설계 좌표(1280×800)로 바꿔 판정한다.
 * 발사 버튼을 누른 채 드래그하면 시점도 움직인다(E1-4).
 */
import { DESIGN_HEIGHT, DESIGN_WIDTH } from '../config';
import { BUTTONS, JOYSTICK, LOOK, type ButtonId } from '../data/controls';
import type { ButtonPlace } from '../data/settings';
import { clampPitch } from '../game/player';
import { ICON } from './icons';
import type { DesignFit } from './layout';

const DEG = Math.PI / 180;
/** 컴퓨터 화면에서만 보이는 키 이름(body.pc) */
const KEY_CAP: Partial<Record<ButtonId, string>> = { skill: '<i class="keycap">E</i>', ult: '<i class="keycap">X</i>' };
const BUTTON_IDS = Object.keys(BUTTONS) as ButtonId[];

export class TouchControls {
  yaw = 0;
  pitch = 0;
  moveX = 0;
  moveY = 0;
  crouch = false;
  /** 스코프 중 시점 감도 배율(시야각 비율 × 설정의 줌 감도) */
  lookScale = 1;
  /** 설정 감도(설계 1px당 도, §F-2 F2-4) */
  sensX: number = LOOK.sensitivityX;
  sensY: number = LOOK.sensitivityY;
  /** 에임 어시스트 감속(F2-6): 적 위면 1보다 작다 */
  assist = 1;

  /** 터치 입력을 받는가(컴퓨터 조작이면 끈다, §F-3) */
  touch = true;

  private pressedSinceTick = new Set<ButtonId>();
  private held = new Map<number, ButtonId>();
  /** 키보드·마우스로 누르고 있는 버튼 */
  private keys = new Set<ButtonId>();
  private hidden = new Set<ButtonId>();

  private joyId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };

  /** 지금 버튼 자리(설계 좌표 중심·반지름). 설정의 버튼 배치(F2-11)를 따른다 */
  private readonly place = {} as Record<ButtonId, { x: number; y: number; r: number }>;

  private readonly joyBase: HTMLDivElement;
  private readonly joyKnob: HTMLDivElement;
  readonly buttons: Record<ButtonId, HTMLDivElement>;

  constructor(target: HTMLElement, hud: HTMLElement, private readonly getFit: () => DesignFit) {
    this.joyBase = div(hud, 'joy-base');
    this.joyKnob = div(this.joyBase, 'joy-knob');
    this.joyBase.style.width = this.joyBase.style.height = `${JOYSTICK.radius * 2}px`;
    const buttons = {} as Record<ButtonId, HTMLDivElement>;
    for (const id of BUTTON_IDS) buttons[id] = this.makeButton(hud, id);
    this.buttons = buttons;
    this.applyLayout({});
    target.addEventListener('pointerdown', this.onDown);
    target.addEventListener('pointermove', this.onMove);
    target.addEventListener('pointerup', this.onUp);
    target.addEventListener('pointercancel', this.onUp);
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** 버튼이 지금 눌려 있는가 */
  isHeld(id: ButtonId): boolean {
    for (const b of this.held.values()) if (b === id) return true;
    return this.keys.has(id);
  }

  /** 키보드·마우스로 버튼을 누르고 뗀다. 화면에 없는(지금 못 쓰는) 버튼이면 false */
  key(id: ButtonId, down: boolean): boolean {
    if (!down) {
      if (this.keys.delete(id)) this.refreshButtons();
      return true;
    }
    if (this.hidden.has(id)) return false;
    this.keys.add(id);
    this.pressedSinceTick.add(id);
    this.refreshButtons();
    return true;
  }

  releaseKeys(): void {
    if (this.keys.size > 0) {
      this.keys.clear();
      this.refreshButtons();
    }
    this.moveX = 0;
    this.moveY = 0;
    this.crouch = false;
  }

  /** 시점을 오른쪽·아래로 이만큼(도) 돌린다. 줌 감도가 붙는다 */
  turn(right: number, down: number): void {
    const k = DEG * this.lookScale;
    this.yaw -= right * k;
    this.pitch = clampPitch(this.pitch - down * k);
  }

  /** 지난 틱 이후 눌린 적이 있는가(한 번 읽으면 지워진다) */
  takePressed(id: ButtonId): boolean {
    const had = this.pressedSinceTick.has(id);
    this.pressedSinceTick.delete(id);
    return had;
  }

  /** 누르고 있거나, 지난 틱 사이에 잠깐 눌렀다 뗀 경우도 한 틱은 누른 것으로 본다(짧은 탭을 놓치지 않게) */
  heldForTick(...ids: ButtonId[]): boolean {
    let any = false;
    for (const id of ids) if (this.takePressed(id) || this.isHeld(id)) any = true;
    return any;
  }

  setView(yaw: number, pitch: number): void {
    this.yaw = yaw;
    this.pitch = pitch;
  }

  setButtonVisible(id: ButtonId, visible: boolean): void {
    if (visible) this.hidden.delete(id);
    else this.hidden.add(id);
    this.buttons[id].classList.toggle('hidden', !visible);
  }

  setLabel(id: ButtonId, text: string): void {
    if (this.buttons[id].textContent !== text) this.buttons[id].textContent = text;
  }

  /** 버튼 그림 바꾸기(투척물을 들면 발사 버튼이 그 투척물 그림이 된다) */
  setIcon(id: ButtonId, html: string): void {
    const el = this.buttons[id];
    if (el.dataset.icon !== html) {
      el.dataset.icon = html;
      el.innerHTML = html + (KEY_CAP[id] ?? '');
    }
  }

  /** 죽거나 다시 시작할 때 입력을 비운다 */
  reset(): void {
    this.endJoystick();
    this.lookId = null;
    this.crouch = false;
    this.held.clear();
    this.keys.clear();
    this.pressedSinceTick.clear();
    this.refreshButtons();
  }

  private makeButton(hud: HTMLElement, id: ButtonId): HTMLDivElement {
    const b = BUTTONS[id];
    const el = div(hud, `touch-btn btn-${id}`);
    el.setAttribute('aria-label', b.label);
    if ('icon' in b) {
      el.classList.add('icon');
      el.dataset.icon = ICON[b.icon];
      el.innerHTML = ICON[b.icon] + (KEY_CAP[id] ?? '');
    } else el.textContent = b.label;
    el.style.width = el.style.height = `${b.r * 2}px`;
    return el;
  }

  /** 버튼 배치 적용(빠진 버튼은 기본 자리). 크기는 그림·글자까지 같이 키운다 */
  applyLayout(layout: Partial<Record<ButtonId, ButtonPlace>>): void {
    for (const id of BUTTON_IDS) {
      const b = BUTTONS[id];
      const p = layout[id];
      const x = p?.x ?? b.x;
      const y = p?.y ?? b.y;
      const scale = p?.scale ?? 1;
      this.place[id] = { x, y, r: b.r * scale };
      const el = this.buttons[id];
      el.style.left = `${x - b.r}px`;
      el.style.top = `${y - b.r}px`;
      el.style.transform = scale === 1 ? '' : `scale(${scale})`;
    }
  }

  /** 버튼 하나의 지금 자리(편집 화면용) */
  placeOf(id: ButtonId): { x: number; y: number; r: number } {
    return this.place[id];
  }

  private toDesign(e: PointerEvent): { x: number; y: number } {
    const fit = this.getFit();
    return { x: (e.clientX - fit.offsetX) / fit.scale, y: (e.clientY - fit.offsetY) / fit.scale };
  }

  private hitButton(p: { x: number; y: number }): ButtonId | null {
    for (const id of BUTTON_IDS) {
      if (this.hidden.has(id)) continue;
      const b = this.place[id];
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r) return id;
    }
    return null;
  }

  private onDown = (e: PointerEvent): void => {
    if (!this.touch) return;
    e.preventDefault();
    const p = this.toDesign(e);
    const btn = this.hitButton(p);
    if (btn) {
      this.held.set(e.pointerId, btn);
      this.pressedSinceTick.add(btn);
      if (btn === 'crouch') this.crouch = !this.crouch;
      // 발사 버튼은 누른 채 끌면 시점도 움직인다
      if ((btn === 'fire' || btn === 'fire2') && this.lookId === null) {
        this.lookId = e.pointerId;
        this.lookLast = p;
      }
      this.refreshButtons();
      return;
    }
    if (this.joyId === null && p.x < DESIGN_WIDTH * JOYSTICK.zoneMaxX && p.y > DESIGN_HEIGHT * JOYSTICK.zoneMinY) {
      this.joyId = e.pointerId;
      this.joyOrigin = p;
      this.joyBase.style.left = `${p.x - JOYSTICK.radius}px`;
      this.joyBase.style.top = `${p.y - JOYSTICK.radius}px`;
      this.joyBase.classList.add('active');
      this.setKnob(0, 0);
      return;
    }
    if (this.lookId === null && p.x >= DESIGN_WIDTH * LOOK.zoneMinX) {
      this.lookId = e.pointerId;
      this.lookLast = p;
    }
  };

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId === this.joyId) {
      const p = this.toDesign(e);
      let dx = p.x - this.joyOrigin.x;
      let dy = p.y - this.joyOrigin.y;
      const d = Math.hypot(dx, dy);
      if (d > JOYSTICK.radius) {
        dx = (dx / d) * JOYSTICK.radius;
        dy = (dy / d) * JOYSTICK.radius;
      }
      this.moveX = dx / JOYSTICK.radius;
      this.moveY = -dy / JOYSTICK.radius;
      this.setKnob(dx, dy);
    }
    if (e.pointerId === this.lookId) {
      const p = this.toDesign(e);
      const k = DEG * this.lookScale * this.assist;
      this.yaw -= (p.x - this.lookLast.x) * this.sensX * k;
      this.pitch = clampPitch(this.pitch - (p.y - this.lookLast.y) * this.sensY * k);
      this.lookLast = p;
    }
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId === this.joyId) this.endJoystick();
    if (e.pointerId === this.lookId) this.lookId = null;
    if (this.held.delete(e.pointerId)) this.refreshButtons();
  };

  private endJoystick(): void {
    this.joyId = null;
    this.moveX = 0;
    this.moveY = 0;
    this.joyBase.classList.remove('active');
  }

  private setKnob(dx: number, dy: number): void {
    this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  private refreshButtons(): void {
    for (const id of BUTTON_IDS) this.buttons[id].classList.toggle('pressed', this.isHeld(id));
    this.buttons.crouch.classList.toggle('on', this.crouch);
  }
}

function div(parent: HTMLElement, className: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  parent.appendChild(el);
  return el;
}
