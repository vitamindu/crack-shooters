# 패치 노트 (최신이 위)

## v0.0.1 — 2026-12-19 · 0단계 뼈대
- Vite + TypeScript + Three.js 프로젝트 구성. 빈 3D 장면(바닥·조명·기준 박스)과 1280×800 설계 좌표 HUD(제목·버전·FPS).
- 첫 터치 오버레이: 터치 안에서 전체화면·가로 고정 요청과 AudioContext 생성(브라우저 정책).
- PWA: 매니페스트(전체화면·가로), 서비스 워커(자동 업데이트), 직접 만든 아이콘(SVG → PNG, `npm run icons`).
- 폰트: Noto Sans KR 700·900, Rajdhani 600·700을 `@fontsource`로 번들. 한글 폰트 조각은 쓰일 때 캐시.
- 시드 난수 `src/game/rng.ts`, `src/game/` 순수성 자동 검사(three·DOM·Math.random·실시간 시계 금지).
- 테스트: Vitest 단위 테스트, Playwright 스모크(`tests/smoke.spec.ts`).
- 서버 자리 `server/`(타입 검사만, 배포 설정 없음). GitHub Pages 배포 워크플로(`main` push 시).
