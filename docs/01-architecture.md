# 기술 구조

## 폴더와 담당
| 폴더 | 내용 | 담당 |
|---|---|---|
| `src/game/` | 순수 게임 로직: 이동, 충돌, 사격, 라운드, 경제, 봇. **DOM·Three.js를 import하지 않는다.** 난수는 시드 기반만 | gameplay |
| `src/data/` | 수치: 무기, 이동, 경제, 맵 | gameplay |
| `src/render/` | Three.js: 장면, 모델 빌더(`models/`), 이펙트, 카메라 | ui |
| `src/ui/` | DOM 화면: 메뉴, HUD, 구매 메뉴, 설정, 터치 조작 | ui |
| `src/net/` | 클라이언트 네트워크: 연결, 예측, 보간 | network |
| `server/` | Node 서버: 방, 매칭, 권위 시뮬레이션, visibility | network |
| `src/world/` 또는 `src/data/maps/` | 맵 데이터, 웨이포인트 | world |
| `src/audio/` | WebAudio 합성음, 3D 위치 음향 | ui |
| `tests/unit/`, `tests/*.spec.ts` | Vitest, Playwright | qa |

## 핵심 원칙
1. **서버 권위.** 서버가 결과를 정한다. 클라이언트는 입력을 보내고 예측한다.
2. **결정적 시뮬레이션.** `src/game/`은 같은 입력과 시드로 같은 결과를 낸다. 서버와 클라이언트가 같은 코드를 쓴다.
3. **렌더는 데이터를 읽는다.** 반경·길이·시간 같은 수치를 렌더 코드에 직접 쓰지 않고 `src/data/`나 시뮬레이션 상태에서 읽는다. (그래픽과 판정이 어긋나는 가장 흔한 원인)
4. **서버가 안 보이는 것은 보내지 않는다.** 시야 밖 적의 위치는 스냅샷에서 제외한다(월핵 방지).
5. **좌표**: 미터 단위, y가 위. 플레이어 충돌 모양은 세로 원기둥(반지름 0.4, 높이 서기 1.8 / 앉기 1.3, `src/data/movement.ts`). 캡슐 대신 원기둥을 쓰는 이유: 박스 맵에서 바닥이 평평해야 모서리에서 미끄러지지 않고 계단 판정이 단순하다. 사격 판정용 히트박스는 2단계에서 따로 둔다.
6. **시점 각도**: yaw 0이면 -Z를 본다. 오른쪽으로 돌면 yaw가 줄어든다(Three.js 카메라 기준). pitch 양수는 위.
7. **시뮬레이션**: 고정 60Hz(`SIM.tickRate`). 화면은 직전·현재 상태를 보간해 그린다.
8. **사격 판정**: `src/game/practice.ts`의 `traceRay`(벽 정렬 → 얇은 벽 관통 → 가장 가까운 히트박스). 탄은 `시점 + 반동` 방향에서 시드 난수로 퍼짐 안에 뽑는다. 화면은 반동만큼 카메라를 같이 올려서 탄이 조준점 근처로 간다.
9. **1인칭 무기**는 월드와 따로 그린다(깊이를 비우고 덧그림, `src/render/viewmodel.ts`).
10. **경기 흐름**: `src/game/match.ts`(라운드·폭탄·데스매치)가 사람과 봇(`Fighter`) 모두를 같은 `stepPlayer`·`stepWeapons`로 움직이고, 판정은 `practice.ts`의 `resolveFire`·`stepThrown`을 같이 쓴다. 점수·진영·연장 규칙은 `src/game/score.ts`의 순수 함수. 맵의 경기 배치(진영별 스폰, 구매 단계 장벽, 폭파 지점, 웨이포인트 `nav`)는 `MapData.match`에 둔다. 화면은 `src/ui/menu.ts`(시작 메뉴), `src/ui/match-hud.ts`(점수판·킬피드·배너·결과), `src/render/bomb-view.ts`(폭탄·장벽).
11. **봇**: `src/game/bots.ts`의 `thinkBot`이 감각(시야·소리) → 목표(폭탄·자리·추적) → 길(`src/game/nav.ts`의 A*) → 교전(반응·조준 오차·점사)으로 입력을 만든다. 수치는 `src/data/bots.ts`. 화면은 `src/render/bots-view.ts`.

## 네트워크 설계 요약
- 전송: WebSocket(TCP). 지연에 민감한 구간이 보이면 WebRTC 데이터채널·WebTransport를 검토한다.
- 연결: WebSocket 하나로 계정·친구·로비·경기를 모두 주고받는다(JSON, 요청에는 `rid`). 메시지 형식과 검사는 `src/net/protocol.ts`(서버와 클라이언트가 같이 쓴다).
- 틱: 서버는 60tick/s로 `stepMatch`를 돌리고(`server/src/room.ts`), 2틱마다(30번/초) 사람마다 스냅샷을 보낸다. 클라이언트는 틱마다 입력에 번호를 붙여 보낸다(9개 숫자 배열, `encodeInput`).
- 예측: `src/net/online-match.ts`의 `NetMatch`가 내 이동·무기를 먼저 계산하고, 스냅샷이 오면 서버 상태로 맞춘 뒤 확인 안 된 입력을 다시 계산한다. 다른 선수는 0.1초 뒤 시점으로 보간한다. 화면은 오프라인과 같은 `MatchState`를 "내 시점"(내가 id 0, 우리 팀 us)으로 그린다.
- 서버의 경기는 `createMatch(..., { online: true, roster })`: 로컬 사람(id 0) 없이 모든 사람이 `remote` 봇 자리이고, 입력은 `stepMatch`의 `remote` 인자로 들어간다. 탈주는 `removeFighter`.
- 판정: 서버가 입력 시각의 과거 위치로 되감아(랙 보상) 히트스캔을 판정한다(7단계). 그 전까지는 현재 위치로 판정한다.
- 계정·친구·로비 초대: FIGHT GUYS와 같은 방식(아이디+비밀번호, 토큰 해시, `accounts.json` 볼륨 저장, 친구 한정 초대 2분 TTL). 접속 중인 클라이언트는 상태와 초대를 받는다(`docs/00-spec.md` §J-2).
- 탈주: 연결이 끊긴 선수는 즉시 제거되고 돌아오지 않는다(`docs/00-spec.md` J7).

## 배포
- 클라이언트: GitHub Pages(`.github/workflows/deploy-pages.yml`).
- 서버: Fly.io 도쿄(`nrt`), 앱 `crack-shooters-srv`, 머신 1대(shared-cpu-1x, 256MB), 볼륨 `cs_data` 1GB, 접속 없으면 자동 정지(`fly.toml`, `Dockerfile`). `main`에 서버 관련 파일이 바뀌면 `.github/workflows/deploy-server.yml`이 배포한다(`FLY_API_TOKEN` secret이 없으면 건너뜀). 비용이 드는 설정은 사용자 허락 없이 바꾸지 않는다.
- 클라이언트가 붙는 서버 주소: `VITE_SERVER_URL` → 주소의 `?server=` → localhost면 `ws://<host>:8787` → `wss://crack-shooters-srv.fly.dev`(`src/net/client.ts`).
- 기본 브랜치는 `main`이다. push하면 배포된다.

## 성능 기준
- 목표 60fps, 최소 45fps(Galaxy Tab S9 FE+). 삼각형 수·드로우콜 상한은 3단계 시작 때 측정해서 `docs/`에 적는다.
