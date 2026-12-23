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

현재 단계: v1.0.6(끊김 줄이기; v1.0.5: 설치·해체 소리, 지점 표시·관전 총 수정; v1.0.4: 사람 관통·오버킬·킬 배너 회전; v1.0.3: 지도에 적 표시·점수표 버튼·롱샷 1.25초 너프; v1.0.2: 조이스틱 45%부터 뛰기; v1.0.1: 프라임 바이퍼 전용 소리; v1.0.0: 랭크전·자동 매칭·전적 상세·연사 버프·연출·자이로 수정·새 1인칭 손; v0.10.10: 명중·칼·폭발·발소리; v0.10.9: 장전 소리 철컥; v0.10.8: 총소리·처치음·에이스음 새로 만듦; v0.10.7: 데스매치 무적 유지·'무효!' 표시; v0.10.6: 바이퍼·랜서 거리 피해·핑 표시; v0.10.5: 무기 피해 조정·조준선 길이 0·프레임 대책; v0.10.4: 칼 스킨 어둠 카람빗; v0.10.3: 무기별 이동 속도·머리 판정 확대; v0.10.2: 데스매치 투척물 없앰·바이퍼 버프·온라인 끊김 줄임; v0.10.1: SALTYARD 삭제; v0.10.0: 새 맵 셋: 고대 사원 SUNSHRINE·물 TIDEWORKS·불 CINDERFORGE; v0.9.0: 적 깜빡임 제거·판정 확대·재장전 단축·온라인 표시·데스매치 무적·힐팩·방어구·프로필 사진; v0.8.5: 새 무기 스캐터·호넷·팔콘·블리츠; v0.8.4: 친구 개인·로비·경기 팀/전체 채팅; v0.8.3: 캐릭터 많을 때 끊김 줄임; v0.8.2: 플레이 패널 인원 1대1~5대5; v0.8.1: 실사 특수부대 캐릭터·적 테두리 빛(설정에서 색 선택); v0.8.0: 3지점 맵 SALTYARD·맵 선택, 점수판·MVP·온라인 전적, 피격·사망 연출, 1인칭 총 동작; v0.7.2: 무기 스킨·바이퍼 네온 펑크). 다음은 9단계(스킬 캐릭터는 게임을 완성한 뒤).

## 시작하기
```bash
npm install
npm run dev      # 개발 서버(화면)
npm run server   # 게임 서버(localhost:8787, 계정은 ./.data)
npm run check    # 타입 검사 + 단위 테스트
npm run build && npx playwright test --workers=1 --trace off   # E2E(게임 서버도 같이 켠다)
```
