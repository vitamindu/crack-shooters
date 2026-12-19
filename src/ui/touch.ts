/**
 * 터치 조작(멀티터치): 왼쪽 아래 떠다니는 조이스틱, 오른쪽 절반 시점 드래그, 점프·앉기 버튼.
 * 모든 포인터를 한 곳에서 받아 설계 좌표(1280×800)로 바꿔 판정한다.
 */
import { DESIGN_HEIGHT, DESIGN_WIDTH } from '../config';
import { BUTTONS, JOYSTICK, LOOK } from '../data/controls';
import { clampPitch } from '../game/player';
import type { DesignFit } from './layout';

const DEG = Math.PI / 180;
type ButtonId = keyof typeof BUTTONS;

export class TouchControls {
  yaw = 0;
  pitch = 0;
  moveX = 0;
  moveY = 0;
  crouch = false;
  private jumpQueued = false;

  private joyId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private buttonPointers = new Map<number, ButtonId>();

  private readonly joyBase: HTMLDivElement;
  private readonly joyKnob: HTMLDivElement;
  private readonly buttons: Record<ButtonId, HTMLDivElement>;

  constructor(
    target: HTMLElement,
    hud: HTMLElement,
    private readonly getFit: () => DesignFit,
  ) {
    this.joyBase = div(hud, 'joy-base');
    this.joyKnob = div(this.joyBase, 'joy-knob');
    this.joyBase.style.width = this.joyBase.style.height = `${JOYSTICK.radius * 2}px`;
    this.buttons = {
      jump: this.makeButton(hud, 'jump', '점프'),
      crouch: this.makeButton(hud, 'crouch', '앉기'),
    };
    target.addEventListener('pointerdown', this.onDown);
    target.addEventListener('pointermove', this.onMove);
    target.addEventListener('pointerup', this.onUp);
    target.addEventListener('pointercancel', this.onUp);
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** 점프는 누른 순간 한 번만 전달한다 */
  takeJump(): boolean {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }

  setView(yaw: number, pitch: number): void {
    this.yaw = yaw;
    this.pitch = pitch;
  }

  /** 죽거나 다시 시작할 때 입력을 비운다 */
  reset(): void {
    this.endJoystick();
    this.lookId = null;
    this.crouch = false;
    this.jumpQueued = false;
    this.refreshButtons();
  }

  private makeButton(hud: HTMLElement, id: ButtonId, label: string): HTMLDivElement {
    const b = BUTTONS[id];
    const el = div(hud, `touch-btn btn-${id}`);
    el.textContent = label;
    el.style.left = `${b.x - b.r}px`;
    el.style.top = `${b.y - b.r}px`;
    el.style.width = el.style.height = `${b.r * 2}px`;
    return el;
  }

  private toDesign(e: PointerEvent): { x: number; y: number } {
    const fit = this.getFit();
    return { x: (e.clientX - fit.offsetX) / fit.scale, y: (e.clientY - fit.offsetY) / fit.scale };
  }

  private hitButton(p: { x: number; y: number }): ButtonId | null {
    for (const id of Object.keys(BUTTONS) as ButtonId[]) {
      const b = BUTTONS[id];
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r) return id;
    }
    return null;
  }

  private onDown = (e: PointerEvent): void => {
    e.preventDefault();
    const p = this.toDesign(e);
    const btn = this.hitButton(p);
    if (btn) {
      this.buttonPointers.set(e.pointerId, btn);
      if (btn === 'jump') this.jumpQueued = true;
      if (btn === 'crouch') this.crouch = !this.crouch;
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
    } else if (e.pointerId === this.lookId) {
      const p = this.toDesign(e);
      this.yaw -= (p.x - this.lookLast.x) * LOOK.sensitivityX * DEG;
      this.pitch = clampPitch(this.pitch - (p.y - this.lookLast.y) * LOOK.sensitivityY * DEG);
      this.lookLast = p;
    }
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId === this.joyId) this.endJoystick();
    if (e.pointerId === this.lookId) this.lookId = null;
    if (this.buttonPointers.delete(e.pointerId)) this.refreshButtons();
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
    const held = new Set(this.buttonPointers.values());
    this.buttons.jump.classList.toggle('pressed', held.has('jump'));
    this.buttons.crouch.classList.toggle('pressed', held.has('crouch'));
    this.buttons.crouch.classList.toggle('on', this.crouch);
  }
}

function div(parent: HTMLElement, className: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  parent.appendChild(el);
  return el;
}
