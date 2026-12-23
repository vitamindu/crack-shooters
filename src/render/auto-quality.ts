/**
 * 자동 그래픽(F2-8): 프레임을 보고 해상도 배율만 조금씩 오르내린다. 한 번에 크게 낮추지 않아 흐려지는 게 덜 보인다.
 * 화면을 모르는 순수 계산이라 테스트할 수 있다.
 */
import { GRAPHICS } from '../data/settings';

export class AutoQuality {
  private level = 0;
  private frames = 0;
  private start = 0;
  private good = 0;
  /** 다시 올려 본 단계: 또 끊기면 두 번은 올리지 않는다(오르내리기 반복 방지) */
  private tried = new Set<number>();
  /** 처음 낮출 때의 프레임(낮춰도 안 빨라지면 해상도 탓이 아니다) */
  private firstFps = 0;
  private settled = false;

  get pixelRatio(): number {
    return GRAPHICS.autoLevels[this.level]!;
  }

  /** 멈췄다 다시 시작할 때(메뉴, 화면 가림): 재던 것을 버린다 */
  pause(): void {
    this.frames = 0;
    this.start = 0;
  }

  /** 한 프레임. 배율이 바뀌었으면 true */
  frame(nowMs: number): boolean {
    if (this.settled) return false;
    if (this.start === 0) {
      this.start = nowMs;
      return false;
    }
    this.frames++;
    const span = nowMs - this.start;
    if (span < GRAPHICS.autoWindow * 1000) return false;
    const fps = (this.frames * 1000) / span;
    this.frames = 0;
    this.start = nowMs;
    const before = this.level;
    if (fps < GRAPHICS.autoMinFps) this.lower(fps);
    else this.raise(fps);
    return this.level !== before;
  }

  private lower(fps: number): void {
    this.good = 0;
    if (this.level === 0) this.firstFps = fps;
    // 마지막 단계(가장 흐림)는 많이 끊길 때만
    const last = GRAPHICS.autoLevels.length - (fps < GRAPHICS.autoBadFps ? 1 : 2);
    if (this.level >= last) {
      if (fps < this.firstFps * 1.08) {
        // 낮춰도 그대로다: 괜히 흐리게 두지 않고 중간으로 되돌려 멈춘다
        this.level = GRAPHICS.autoFallback;
        this.settled = true;
      }
      return;
    }
    this.level = Math.min(last, this.level + (fps < GRAPHICS.autoBadFps ? 2 : 1));
  }

  private raise(fps: number): void {
    this.good = fps >= GRAPHICS.autoGoodFps ? this.good + 1 : 0;
    if (this.good >= GRAPHICS.autoGoodWindows && this.level > 0 && !this.tried.has(this.level - 1)) {
      this.level--;
      this.tried.add(this.level);
      this.good = 0;
    }
  }
}
