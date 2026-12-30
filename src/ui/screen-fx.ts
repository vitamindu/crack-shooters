/** 화면을 덮는 효과(1.0.0): 힐팩 회복(연두색), 앵커 순간이동(하늘색 빛줄기), 보호막(가장자리 하늘색 벌집빛). 판정과 무관 */

const HEAL_TIME = 0.9;

function div(parent: HTMLElement, cls: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  parent.appendChild(d);
  return d;
}

/** 회복: 가장자리에서 연두색 빛이 차오르고 십자가 떠오른다 */
export class HealFx {
  private readonly root: HTMLDivElement;
  private left = 0;

  constructor(before: HTMLElement) {
    this.root = div(document.body, 'heal-fx hidden');
    before.parentElement?.insertBefore(this.root, before);
    for (let i = 0; i < 14; i++) {
      const s = div(this.root, 'heal-cross');
      // 가운데 조준을 가리지 않게 양옆에서만 떠오른다
      const side = i % 2 === 0 ? 3 + ((i * 7) % 24) : 73 + ((i * 11) % 24);
      s.style.left = `${side}%`;
      s.style.setProperty('--size', `calc(${16 + ((i * 5) % 18)} * var(--u, 1px))`);
      s.style.animationDelay = `${((i * 37) % 30) / 100}s`;
    }
  }

  play(): void {
    this.left = HEAL_TIME;
    this.root.classList.add('hidden');
    // 이어서 먹어도 처음부터 다시 재생되게
    void this.root.offsetWidth;
    this.root.classList.remove('hidden');
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.root.classList.add('hidden');
  }

  clear(): void {
    this.left = 0;
    this.root.classList.add('hidden');
  }
}

const WARP_TIME = 0.5;

/** 앵커 순간이동(§P P-8): 가운데에서 하늘색 빛줄기가 바깥으로 스쳐 지나가고, 짧은 번쩍임이 걷히며 새 자리가 보인다 */
export class WarpFx {
  private readonly root: HTMLDivElement;
  private left = 0;

  constructor(before: HTMLElement) {
    this.root = div(document.body, 'warp-fx hidden');
    before.parentElement?.insertBefore(this.root, before);
    for (const c of ['warp-rays', 'warp-rays far', 'warp-ring', 'warp-flash']) div(this.root, c);
  }

  play(): void {
    this.left = WARP_TIME;
    this.root.classList.add('hidden');
    void this.root.offsetWidth;
    this.root.classList.remove('hidden');
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.root.classList.add('hidden');
  }

  clear(): void {
    this.left = 0;
    this.root.classList.add('hidden');
  }
}

/** 보호막(§P P-9): 두르고 있는 동안 가장자리가 하늘색으로 빛나고, 공격을 막으면 번쩍이며 깨진다 */
export class ShieldFx {
  private readonly root: HTMLDivElement;
  private left = 0;

  constructor(before: HTMLElement) {
    this.root = div(document.body, 'shield-fx hidden');
    before.parentElement?.insertBefore(this.root, before);
  }

  block(): void {
    this.left = 0.45;
    this.root.classList.remove('blocked');
    void this.root.offsetWidth;
    this.root.classList.add('blocked');
  }

  /** guard: 남은 시간(초) */
  update(guard: number, dt: number): void {
    this.left = Math.max(0, this.left - dt);
    if (this.left <= 0) this.root.classList.remove('blocked');
    this.root.classList.toggle('hidden', guard <= 0 && this.left <= 0);
    // 곧 끝나면 깜빡인다
    this.root.classList.toggle('ending', guard > 0 && guard < 2);
  }

  clear(): void {
    this.left = 0;
    this.root.classList.remove('blocked');
    this.root.classList.add('hidden');
  }
}

/** 트랩(§P P-11): 묶이면 남은 시간과 할 일을 알리고, 뇌진탕이면 게임 화면(버튼은 빼고)이 회색이 된다 */
export class TrapFx {
  private readonly root: HTMLDivElement;
  private readonly bar: HTMLDivElement;
  private readonly tip: HTMLDivElement;
  private tipText: string | null = null;

  constructor(hud: HTMLElement, private readonly canvas: HTMLElement) {
    this.root = div(hud, 'snare-fx hidden');
    div(this.root, 'snare-text').textContent = '트랩에 걸렸다! 벽의 장치를 부숴';
    this.bar = div(div(this.root, 'snare-bar'), 'snare-fill');
    this.tip = div(hud, 'trap-tip hidden');
  }

  /** 트랩을 들고 있을 때의 안내(null이면 숨긴다) */
  hint(text: string | null): void {
    if (text === this.tipText) return;
    this.tipText = text;
    this.tip.classList.toggle('hidden', text === null);
    if (text !== null) this.tip.textContent = text;
  }

  /** snare: 뇌진탕까지 남은 비율(묶이지 않았으면 0), concuss: 뇌진탕 남은 시간(초) */
  update(snare: number, concuss: number): void {
    this.root.classList.toggle('hidden', snare <= 0);
    if (snare > 0) this.bar.style.transform = `scaleX(${snare.toFixed(3)})`;
    this.canvas.classList.toggle('concussed', concuss > 0);
  }
}
