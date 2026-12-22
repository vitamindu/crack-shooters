/**
 * 조준선(§F-2 F2-7): 선 4개 + 가운데 점. 설정(색·길이·두께·간격·점·테두리·불투명도·벌어짐)을 그대로 그린다.
 * HUD와 설정 화면 미리보기가 같이 쓴다. 부모 안에서 (0,0)이 조준선 가운데.
 */
import { CROSSHAIR_COLORS, type CrosshairSettings } from '../data/settings';

export class Crosshair {
  readonly el: HTMLDivElement;
  private lines: HTMLDivElement[];
  private dot: HTMLDivElement;
  private cfg: CrosshairSettings | null = null;
  private lastGap = -1;

  constructor(parent: HTMLElement, className: string) {
    this.el = document.createElement('div');
    this.el.className = className;
    parent.appendChild(this.el);
    this.lines = ['l', 'r', 't', 'b'].map((k) => {
      const d = document.createElement('div');
      d.className = `cl cl-${k}`;
      this.el.appendChild(d);
      return d;
    });
    this.dot = document.createElement('div');
    this.dot.className = 'cl cl-dot';
    this.el.appendChild(this.dot);
  }

  apply(c: CrosshairSettings): void {
    this.cfg = c;
    const color = CROSSHAIR_COLORS.find((x) => x.id === c.color)?.hex ?? '#fff';
    const L = c.length;
    const T = c.thickness;
    const shadow = c.outline ? '0 0 0 1px rgb(0 0 0 / 85%)' : 'none';
    const place = (el: HTMLDivElement, left: number, top: number, w: number, h: number) => {
      Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px`, background: color, boxShadow: shadow });
    };
    const [l, r, t, b] = this.lines as [HTMLDivElement, HTMLDivElement, HTMLDivElement, HTMLDivElement];
    place(l, -L, -T / 2, L, T);
    place(r, 0, -T / 2, L, T);
    place(t, -T / 2, -L, T, L);
    place(b, -T / 2, 0, T, L);
    for (const el of this.lines) el.style.display = L > 0 ? '' : 'none';
    place(this.dot, -T / 2, -T / 2, T, T);
    this.dot.style.display = c.dot ? '' : 'none';
    this.el.style.opacity = String(c.opacity);
    this.lastGap = -1;
  }

  /** spreadPx: 퍼짐을 화면 px로 바꾼 값(벌어짐을 끄면 무시) */
  setSpread(spreadPx: number): void {
    const c = this.cfg;
    if (!c) return;
    const gap = Math.round((c.gap + (c.dynamic ? spreadPx : 0)) * 2) / 2;
    if (gap === this.lastGap) return;
    this.lastGap = gap;
    const [l, r, t, b] = this.lines as [HTMLDivElement, HTMLDivElement, HTMLDivElement, HTMLDivElement];
    l.style.transform = `translateX(${-gap}px)`;
    r.style.transform = `translateX(${gap}px)`;
    t.style.transform = `translateY(${-gap}px)`;
    b.style.transform = `translateY(${gap}px)`;
  }
}
