/**
 * 첫 터치 처리. 브라우저 정책상 소리와 전체화면은 사용자 제스처 안에서만 켤 수 있다(AGENTS.md 규칙 3).
 */
export interface BootResult {
  audio: AudioContext | null;
}

export function waitForFirstTouch(overlay: HTMLElement): Promise<BootResult> {
  return new Promise((resolve) => {
    const onStart = (): void => {
      overlay.removeEventListener('pointerup', onStart);
      // 전체화면·가로 고정은 제스처 안에서 요청한다. 실패해도 게임은 계속한다.
      const root = document.documentElement;
      if (!document.fullscreenElement && root.requestFullscreen) {
        root
          .requestFullscreen({ navigationUI: 'hide' })
          .then(() => lockLandscape())
          .catch(() => undefined);
      }
      let audio: AudioContext | null = null;
      try {
        audio = new AudioContext();
        void audio.resume();
      } catch {
        audio = null;
      }
      overlay.classList.add('hidden');
      resolve({ audio });
    };
    overlay.addEventListener('pointerup', onStart);
  });
}

function lockLandscape(): void {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (o: string) => Promise<void>;
  };
  orientation.lock?.('landscape').catch(() => undefined);
}
