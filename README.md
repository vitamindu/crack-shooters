# CRACK SHOOTERS

모바일(태블릿) 1인칭 팀 슈터 웹 게임. 최대 5대5, 폭파와 팀 데스매치. 지인끼리 즐기는 용도.

- 대상 기기: Galaxy Tab S9 FE+ (가로, 터치), 웹 + PWA
- 기술: TypeScript, Three.js, 서버 권위형 Node 서버(Fly.io)
- 에셋은 전부 직접 제작(코드 생성 로우폴리, WebAudio 합성음)

## 문서
| 문서 | 내용 |
|---|---|
| [`AGENTS.md`](AGENTS.md) | 작업 규칙 (모든 에이전트 공통) |
| [`CLAUDE.md`](CLAUDE.md) | Claude Code 지침 (AGENTS.md를 가리킴) |
| [`docs/HANDOFF.md`](docs/HANDOFF.md) | 현재 상태와 인수인계, 작업 습관 |
| [`docs/00-spec.md`](docs/00-spec.md) | 확정된 명세 |
| [`docs/01-architecture.md`](docs/01-architecture.md) | 기술 구조 |
| [`docs/02-roadmap.md`](docs/02-roadmap.md) | 개발 단계 |
| [`docs/patch-notes.md`](docs/patch-notes.md) | 패치 노트 |

현재 단계: 7단계 설정·다듬기 완료(v0.7.0: 설정 화면·조준선·버튼 배치·자이로·에임 어시스트·랙 보상, v0.7.1: 처음부터 로그인, v0.7.2: 무기 스킨 시스템·바이퍼 네온 펑크·관전 1인칭 뷰모델). 다음은 8단계.

## 시작하기
```bash
npm install
npm run dev      # 개발 서버(화면)
npm run server   # 게임 서버(localhost:8787, 계정은 ./.data)
npm run check    # 타입 검사 + 단위 테스트
npm run build && npx playwright test --workers=1 --trace off   # E2E(게임 서버도 같이 켠다)
```
