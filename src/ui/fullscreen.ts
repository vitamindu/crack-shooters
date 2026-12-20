/**
 * 전체화면 전환 헬퍼(AGENTS.md 규칙 3: 반드시 사용자 터치/클릭 이벤트 안에서 호출).
 * 진입 시 가로 화면 고정도 함께 시도하며, 브라우저가 막아도 오류를 던지지 않는다.
 */

export function isFullscreen(): boolean {
  return Boolean(document.fullscreenElement);
}

export function canFullscreen(): boolean {
  return typeof document.documentElement?.requestFullscreen === 'function';
}

function lockLandscape(): void {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (o: string) => Promise<void>;
  };
  orientation.lock?.('landscape').catch(() => undefined);
}

/** 터치/클릭 제스처 안에서 호출해 전체화면 진입을 시도한다 */
export function enterFullscreen(): void {
  const root = document.documentElement;
  if (!document.fullscreenElement && root.requestFullscreen) {
    root
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => lockLandscape())
      .catch(() => undefined);
  }
}

/** 터치/클릭 제스처 안에서 호출해 전체화면을 켜거나 끈다 */
export function toggleFullscreen(): void {
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => undefined);
  } else {
    enterFullscreen();
  }
}

/** 전체화면 상태가 바뀔 때 콜백을 호출한다 */
export function onFullscreenChange(cb: (full: boolean) => void): () => void {
  const handler = (): void => cb(isFullscreen());
  document.addEventListener('fullscreenchange', handler);
  return () => document.removeEventListener('fullscreenchange', handler);
}
