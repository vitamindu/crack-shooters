import { DESIGN_HEIGHT, DESIGN_WIDTH } from '../config';

export interface DesignFit {
  /** 설계 좌표 1단위가 CSS 픽셀 몇 개인지 */
  scale: number;
  /** 설계 영역을 화면 가운데 두기 위한 CSS 픽셀 오프셋 */
  offsetX: number;
  offsetY: number;
}

/** 화면(CSS 픽셀)에 1280×800 설계 영역을 비율 유지로 맞춘다. */
export function fitDesign(viewWidth: number, viewHeight: number): DesignFit {
  const scale = Math.min(viewWidth / DESIGN_WIDTH, viewHeight / DESIGN_HEIGHT);
  return {
    scale,
    offsetX: (viewWidth - DESIGN_WIDTH * scale) / 2,
    offsetY: (viewHeight - DESIGN_HEIGHT * scale) / 2,
  };
}

/** HUD 루트 요소를 설계 좌표계로 만든다(자식은 1280×800 기준 px로 배치). */
export function applyDesignFit(el: HTMLElement, viewWidth: number, viewHeight: number): DesignFit {
  const fit = fitDesign(viewWidth, viewHeight);
  el.style.width = `${DESIGN_WIDTH}px`;
  el.style.height = `${DESIGN_HEIGHT}px`;
  el.style.transform = `translate(${fit.offsetX}px, ${fit.offsetY}px) scale(${fit.scale})`;
  // 화면 비율이 16:10이 아니면 설계 영역 밖이 남는다. 화면을 덮는 것(사망·결과 화면 등)은 이만큼 바깥으로 넓힌다(§F-3 F3-10)
  el.style.setProperty('--bleed-x', `${bleed(fit.offsetX, fit.scale)}px`);
  el.style.setProperty('--bleed-y', `${bleed(fit.offsetY, fit.scale)}px`);
  // 설계 영역 밖(body)에 붙는 효과의 굵기·크기 단위
  document.documentElement.style.setProperty('--u', `${fit.scale}px`);
  return fit;
}

/** 설계 좌표로 바깥에 남은 폭(음수 inset). 소수점 때문에 가장자리에 실금이 보이지 않게 올림한다 */
export function bleed(offset: number, scale: number): number {
  return offset <= 0 || scale <= 0 ? 0 : -Math.ceil(offset / scale);
}
