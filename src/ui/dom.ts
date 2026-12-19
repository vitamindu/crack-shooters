/**
 * 프레임마다 부르는 HUD 갱신용. 같은 글자를 다시 넣어도 브라우저는 레이아웃을 새로 계산해서
 * 교전 중(체력·총알·돈이 바뀌는 순간) 프레임을 깎아 먹는다. 바뀐 때만 쓴다.
 */
export function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}
