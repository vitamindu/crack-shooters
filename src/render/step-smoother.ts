import { CAMERA_FX } from '../data/effects';

/**
 * 계단 오르내림으로 발 높이가 순간 바뀌어도 카메라는 부드럽게 따라가게 하는 보정(화면 전용).
 * 판정 위치는 그대로이고, 카메라 높이에만 offset을 더한다.
 */
export class StepSmoother {
  offset = 0;

  /** 발 높이가 dy만큼 순간 바뀌었다 */
  onStep(dy: number): void {
    const max = CAMERA_FX.stepMaxOffset;
    this.offset = Math.max(-max, Math.min(max, this.offset - dy));
  }

  update(elapsed: number): void {
    this.offset *= Math.exp(-elapsed / CAMERA_FX.stepSmoothTime);
  }

  reset(): void {
    this.offset = 0;
  }
}
