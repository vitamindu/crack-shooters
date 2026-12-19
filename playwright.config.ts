import { defineConfig, devices } from '@playwright/test';

// E2E는 vite preview로 dist를 서빙한다. 코드를 고친 뒤에는 `npm run build`를 먼저 한다.
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 1,
  // 헤드리스는 3~7 FPS라 느리다. 첫 테스트는 서버 연결·로그인도 기다린다
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
    hasTouch: true,
    isMobile: false,
    deviceScaleFactor: 2,
    trace: 'off',
  },
  webServer: [
    {
      command: 'npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // 온라인 E2E용 게임 서버(계정은 메모리에만)
      command: 'npx tsx server/src/main.ts',
      url: 'http://localhost:8787/health',
      env: { PORT: '8787', DATA_DIR: ':memory:' },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
