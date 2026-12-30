# 인수인계 — Antigravity ↔ Claude Code 번갈아 작업

작업 도구가 바뀌어도 같은 방식으로 이어가기 위한 문서다. 세션을 시작하면 `AGENTS.md` → 이 문서 → `docs/00-spec.md` 순서로 읽는다. **세션을 끝내기 전에 §1 현재 상태를 반드시 갱신한다.**

## 1. 현재 상태
| 항목 | 내용 |
|---|---|
| 날짜 | 2026-12-24 |
| 단계 | **1.10.1 컴퓨터 화면 비율에 효과 맞춤: 화면을 덮는 요소를 `#hud` 안에 둘 때는 `inset: 0` 대신 `--bleed-x/y`를 쓴다(F3-10).** **1.10.0 수류탄·연막·섬광 삭제(프로토콜 24, 입력 배열 10칸). `game/throwables.ts`에는 화염병·포탄과 `explosionDamage`만 남았다. 컴퓨터 폭탄 들기(`PcControls.bombOut`)는 화면·입력만의 상태라 엔진은 설치 입력만 안다.** **1.9.0 컴퓨터 조작: `ui/pc-controls.ts`가 `TouchControls.key()`로 가상 버튼을 누른다(엔진·서버·프로토콜 그대로). 화면은 `body.pc` CSS. E2E 기기는 터치라 `input: "pc"`를 저장하고 연다(tests/pc.spec.ts). 실제 컴퓨터에서는 미확인.** **1.8.2 하늘·소품 빛: `render/sky.ts`(맨 뒤에 한 번만 그림, 색감 보정 안 탐), 소품은 `sun-bake.ts propMaterial`(꼭짓점 빛, color의 네 번째 값 = 햇빛)로 그린다. GPU 없는 서버에서 1.8.1보다 DUNEGATE 프레임 시간 약 5% 감소, SHADE는 0~5%. 태블릿은 미확인.** **1.8.0 맵 그림·모델: `render/map-art.ts`가 `assets/map/`의 webp와 `props.bin`(tools/blender/pack.py)을 뒤에서 받는다. `main.ts showMapArt`가 로딩 화면에서만 붙인다(경기 중 교체 금지). 재질 짝은 `textures.ts ART`. 못 받으면 예전 무늬·상자(요청을 막고 찍어서 확인했다. E2E에는 없다).** **1.7.1 맵 색감: `scene.ts`의 `LOOK`·`MAP_LOOK`·`GRADE`(CustomToneMapping을 바꿔 씀), 캐릭터 보정은 `bots-view.ts BODY_LIFT`.** **1.7.0 재접속: 서버 `room.ts lose/resume/countAway`(`Player.away`), `app.ts unbind(c, lost)`는 끊긴 사람의 로비 자리를 남기고 `clearOffline`이 나중에 비운다. `bind`는 `start`(resume)를 `state`보다 먼저 보낸다(화면은 끊긴 뒤 `state`가 먼저 오면 경기가 끝난 것으로 안다). 화면은 `ui/net-lost.ts`, 돌아오면 `NetMatch`를 새로 만든다(입력 번호도 0부터).** **1.6.1: 묶이면 `stepPlayer`가 이동·점프·대쉬를 막는다. 파동은 `waveTarget`으로 쏜 틱에 한 번만 판정하고 `Wave.left`는 보이는 시간. 드러난 실루엣은 `bots-view.ts reveal`(상대마다 미리 만든 `buildGhost`에 관절 자세를 복사). 카람빗은 `fuse`로 재질마다 합쳐 그린다.** **1.6.0 궁극기: 규칙은 `game/ults.ts`(누르기·결투장·파동·포탄·장판)와 `match.ts`(충전·`comeBack`·결투 진행), 서버와 예측이 `useUlt`를 같이 쓴다. 충전은 `Wallet.ult`(%). 결투장은 맵에서 아주 먼 곳의 별도 `World`(`worldOf`), 서로 다른 차원은 `sameRealm`으로 거른다. 화면은 `ult-view.ts`·`ult-hud.ts`·`models/ult-weapons.ts`. 시체 표식은 MUSEONG에게만, 드러난 위치는 그 팀에게만 `room.ts`가 보낸다. 퍼짐은 실제 속도 기준(`weapons.ts spreadGait`).** **1.5.0 트랩은 `game/trap.ts`: 쳐 둔 것은 주인의 `PlayerState.traps`, 묶임·뇌진탕은 걸린 사람의 `snare`·`concuss`(이동은 `stepPlayer`, 연사는 `stepWeapons`가 적용). 걸림 판정은 서버만(`match.ts stepTraps`). 상대 트랩 자리는 `room.ts withTraps`가 가까울 때만 보낸다. 화면은 `traps-view.ts`, 열화상은 `operator.ts setThermal`. 봇은 트랩을 부수지 않는다.** **1.4.2 `soldier`는 봇·연습장 전용(`AGENT_ORDER`에서 뺌), 불 감속은 `skills.ts fireSlow`(서버·예측 공용).** **1.4.1 능력 2킬 초기화는 `player.ts skillKill`(앵커 제외).** **1.4.0 보호막·화염병: 규칙은 `game/skills.ts`와 `match.ts`의 `hurt`·`stepFires`, 월드 모습은 `render/skill-view.ts`, 새 얼굴 `head-pig.ts`·`head-woo.ts`(눈·입·안경은 `face-kit.ts` 공용).** **1.3.1 앵커 미리보기는 `anchorSpot`, 1인칭 손은 `render/anchor-hands.ts`, 이동 화면 효과는 `screen-fx.ts WarpFx`. 서버가 한 틱 늦을 때 두 번 이동하지 않게 `online-match.ts WARP_GRACE`.** **1.3.0 LEE: 앵커 규칙은 `game/anchor.ts`(서버·예측 공용, 상태는 `PlayerState.anchor·anchorCool`), 화면은 `render/anchors-view.ts`, 버튼은 `main.ts updateSkillButtons`(능력 버튼 하나를 대쉬·앵커가 같이 쓴다). 순간이동은 보간·랙 보상에서 건너뛴다. 프로토콜 17.** **1.2.0 GANGDU·초상화: 얼굴 도구 `render/models/face-kit.ts`(머리는 `head-*.ts`, `operator.ts`의 `HEADS`에 등록), 대쉬는 `match.ts dashInput`(서버·예측 공용)+`player.ts startDash·dashKill`, 초상화 칸 `ui/agent-face.ts`. 프로토콜 16.** **1.1.0 요원(§P): 서버 `MatchRoom.select`(고르는 단계) → 모두 확정·시간 끝 → `start`. 화면 `ui/agent-screen.ts`, 사진 `render/agent-photo.ts`, 머리 `render/models/head-h.ts`, 능력 `data/agents.ts`+`regenPlayer`. 요원을 더할 때: `AgentId`·`AGENTS`·`AGENT_ORDER`, `operator.ts`의 `HEADS`. `__cs.start`는 선택 창을 건너뛴다. 프로토콜 15.** **1.0.12 무기 선택 창 종류별 세로 줄(`ui/hud.ts` `WEAPON_GROUPS`), 맵 빛 미리 굽기(`render/sun-bake.ts`: 상자의 +x·+y·+z 면을 4096×2048 R8 한 장에 놓고, 그림자 지도를 GPU로 옮겨 담음. 해 방향 `SUN_POS`가 음수가 되면 굽는 면도 바꿔야 함. 장식·사다리·캐릭터는 실시간 빛 그대로), 맵 무늬 anisotropy 끔. 컨테이너에서 맵 그리기 약 22% 감소, 태블릿 미측정. 다음 후보: 먼 캐릭터 단순화(삼각형의 약 90%가 캐릭터), 1인칭 총 재질**. **1.0.11 머리 앞에 노란 고글·챙(`operator.ts` `buildHead`, 보는 방향 구분용)**. **1.0.10 부활 전 무기 선택(`server/src/room.ts`가 죽어 있을 때의 `pick`을 버리던 버그. 화면은 기존 '무기 선택' 버튼 그대로), 캐릭터 한 번에 그리기(`models/operator.ts`: 꼭짓점의 관절 번호 `joint` + 관절 행렬 `joints`를 셰이더에서 곱함. 관절 Group을 움직이면 그대로 따라온다)**. **1.0.9 칼 버튼·보조무기 전환 키(`toggleTarget`, `ui/slot-bar.ts`), 그림자 한 번만 읽기(`render/light-shadows.ts`: three 셰이더를 고쳐 쓰므로 three를 올리면 단위 테스트로 확인), 힐팩 7.5초·한 번에 그리기, 머리 맞으면 화면 흔들림(`headHitKick`), 폭발(`BillboardPool`)·연막(깊이 먼저 적고 한 겹만 칠함)·떨어진 총 묶어 그리기**. **1.0.8 데스매치 보상(`freshAmmo`, `stepHeals`), 교전 이펙트를 한 번에 그림(`render/instance-pool.ts`), 자주 바뀌는 HUD는 `styles.css` 맨 아래에서 따로 칠함**. 작은 이펙트를 새로 만들 때는 `InstancePool`을 쓸 것. **1.0.7 경기 전 로딩 화면(`main.ts` `prepareMatch`, `ui/loading-screen.ts`, 배경은 `scene.ts` `renderAerial`이 게임 캔버스에 한 번 그린 것), 적 테두리 한 겹(`operator.ts` `outlineMaterial`)**. 경기 중 처음 만드는 것이 생기면 `prepareMatch`에 넣을 것. E2E는 `loaded(page)`로 로딩을 기다린다. **1.0.6 끊김 줄이기: 폭탄 점광원 제거, 킬로그 사진 미리 찍기(`warmKillPhotos`), 자동 해상도(`auto-quality.ts`), 준비용 총 모델을 장면에서 뺌**(프로토콜 14). 경기 중 장면에 빛을 넣거나 빼지 말 것(모든 셰이더를 다시 만든다). **1.0.5 지점 표시를 설치 가능한 바닥에 그림(`site-floor.ts`), 온라인 관전 총(`NetMatch.interpolate`가 `equipLeft`를 줄임), 설치·해체 소리(`bomb-cues.ts`, `sound.bombWork`)**(프로토콜 14). **1.0.4 조준선 버그 수정: 눈높이를 엔진으로 옮김(`PlayerState.eyeCrouch`·`eyeStep`, 화면만 늦게 따라가게 하면 총알이 조준선과 어긋난다. `step-smoother.ts` 삭제), HUD는 캔버스 크기 기준(`ResizeObserver`)**, **사람 관통(`traceBullet`)·관통 표식·오버킬 소리·킬 배너 둘레 파츠**(프로토콜 14, main 배포 완료). **1.0.3 롱샷 발사 간격·조준 회복 1.25초, 메인 화면 맵 이름 표시 삭제, 점수표 버튼, 지도에 적·'?'(`src/game/spotting.ts`)**(프로토콜 13). **1.0.2 달리기 기준 60% → 45%**(`MOVEMENT.walkThreshold`, 프로토콜 12). **1.0.1 프라임 바이퍼 전용 총성·장전음·처치음·에이스음**(`soundPreset`·`killSound: 'prime'`, `src/audio/prime.ts`에서 구움, 장전음 포함). **1.0.0은 main 배포 완료**(명세 `docs/00-spec.md` §O): 1단계 전투·화면, 2단계 전적 상세(`src/ui/match-detail.ts`), 3단계 랭크·자동 매칭(`src/game/rank.ts`, `server/src/queue.ts`, `src/ui/ranked.ts`) 끝 → 4단계 1인칭 손 전체 교체(`src/render/models/hand.ts` 거리장으로 만든 손, `arms.ts` 자세·소매, 확인은 `proto-hands.html`), 반장갑 확정, 칼은 `shoulder`로 팔꿈치를 꺾음. **v0.10.10 전투 소리**(`impacts.ts` 6종을 미리 구움, 굽기 도구는 `dsp.ts`. 발소리는 `STEP_LEVEL`로 예전 크기에 맞춰 둠 — 들리는 거리가 달라지니 함부로 키우지 말 것). **v0.10.9 장전 소리**(`foley.ts` 쇳소리 5종, `reload-cues.ts`가 viewmodel 장전 진행도에 맞춰 고름 — 장전 동작 시간을 바꾸면 `CUES`도 맞출 것). **v0.10.8 처치음·에이스음 테마**(`sound.ts` `KILL_THEMES`: default·neon·milicon, 틀은 공용이고 값만 다름), 총성은 `gunshot.ts` `GUN_VOICES`(무기별 값)를 버퍼로 구워 재생. **밀리콘 스킨(랜서) 합침**: `soundPreset: 'milicon', killSound: 'milicon'`으로 총성·처치음·에이스음이 연결돼 있다. **v0.10.7 데스매치 부활 무적은 공격해도 안 풀림, 무적 대상 `hit` 이벤트 damage 0 → HUD '무효!'(`.dmg-num.immune`)**. **v0.10.6 바이퍼 거리 감쇠 없음·랜서 거리 계단 피해(`damageSteps`)·핑 표시(`#hud-ping`, `NetClient.sendPing`/`ping`, 프로토콜 10)·경기 화면 버전·무기 이름 숨김**. **v0.10.5 무기 피해 조정·조준선 0·프레임**(`WeaponDef.headDamage`, `RANGE.length.min 0`, 자동 그래픽 `autoLowered` 0~2·`GRAPHICS.midPixelRatio 1.2`, 카람빗 점광원 제거). 측정: 5대5 맵별 그리기 호출 125~156·삼각형 13~16만, 경기 중 셰이더 새로 만들기 1번, JS는 거의 안 먹음 → 태블릿 끊김은 GPU 픽셀 부담이 주원인. **v0.10.3 무기별 이동 속도·머리 판정 4cm**(`MOVE_SPEED`·`moveSpeedOf`, `stepPlayer(..., speedMul)`, `HIT_PAD.head 0.04`). **v0.10.4 칼 스킨 어둠 카람빗**(`void_karambit`, 모델 `src/render/models/karambit.ts`, 꺼내기 `ViewModel.animateKarambit`, 시제품 `/proto-karambit.html`). v0.10.2 데스매치 투척물 없앰·바이퍼 버프·핑 튐 대책**(TDM `NO_THROWABLES`·`slotBar.setThrowsShown`, 바이퍼 반동·퍼짐 -20%, 서버 입력 `debt`·`carry`·`maxQueue 12`(`server/src/room.ts`), 클라이언트 `NetMatch.correction()`·`INTERP_DELAY 0.15`·입력 2틱 묶음, `LAG_COMP.max 0.25`). v0.10.1: **SALTYARD 삭제**(사용자 요청, 맵 파일·테스트·탑뷰 제거, 엔진 3지점 지원은 남김, 프로토콜 9). v0.10.0: SUNSHRINE(폭파 A·B + 데스매치, `src/data/maps/sunshrine.ts`), 데스매치 전용 TIDEWORKS·CINDERFORGE(점대칭 웨이포인트 `nav-mirror.ts`), `MAP_INFO[].modes`·`mapAllowsMode`·`mapForMode`로 폭파 모드에서 숨김(메뉴·로비·서버), 용암·물·금 발광 재질(`textures.ts` `GLOW`), 탑뷰 `docs/maps/*-top.png`(`node scripts/topview.mjs <id>`), 테스트 `tests/unit/game/new-maps.test.ts`, 프로토콜 8. v0.9.0: 서버가 모든 적 위치를 보냄(visibility 제거, `server/src/room.ts`), 판정 확대 `HIT_SHAPE`/`HIT_PAD`(`src/data/hitbox.ts`, 모델은 `HITBOX` 그대로), 재장전 30% 단축, 로그인 뒤 연결 유지·화면 숨김 2분 뒤 끊기(`src/main.ts`), 팀 데스매치 부활 3초 무적(첫 공격 해제)·방어구 50·총 안 떨굼·킬 재장전·힐팩(`MatchState.heals`, `src/render/heals-view.ts`, `TDM` in `src/data/match.ts`), 프로필 사진 §J-7(`src/ui/avatars.ts`, 서버 `accounts.setAvatar`·`/data/avatars`), 프로토콜 7. v0.8.5: 새 무기 4종 스캐터(권총 샷건)·호넷(연사 권총)·팔콘(소형 저격)·블리츠(SMG) — `src/data/weapons.ts`·`economy.ts`, 모델 `src/render/models/weapons.ts`, 봇 권총 구매 `BOT_PISTOLS`, E2E `tests/weapons-new.spec.ts`, 프로토콜 6. v0.8.4: 채팅(§J-6) — 친구 개인 채팅(친구 줄 "대화", 안 읽은 수, 서버 메모리 `server/src/chat.ts`에 한 쌍 50줄), 로비 채팅(로비 아래, 양 팀), 온라인 경기 팀·전체 채팅(`src/ui/game-chat.ts`, 왼쪽 위 "채팅" 버튼), 공통 상자 `src/ui/chat-box.ts`, 보관 `src/net/chat-book.ts`, 프로토콜 5. v0.8.3: 캐릭터 렌더 최적화(관절 7개·재질 하나·꼭짓점 색+아틀라스, 9명 기준 호출 약 160·삼각형 약 17만, `tests/perf.spec.ts`가 상한 검사, `__cs.gpu()`는 월드 한 번 그리기를 다시 센다). v0.8.2: 플레이 패널에 인원 1대1~5대5 선택(`src/ui/menu.ts`, 기억함). v0.8.1: 캐릭터 모델 "실사 특수부대"(`src/render/models/operator.ts`, 관절별·재질별로 합친 메시, 원본 하나를 봇마다 복제), 캐릭터 몸에 팀 색 없음 + 적 테두리 빛(F2-12, 설정 그래픽 탭 빨강·노랑·보라, 렌더러 stencil로 실루엣 바깥에만). 시제품 비교 화면 `proto-characters.html`·`proto-outline.html`(개발 서버 전용). v0.8.0: 3지점 맵 SALTYARD와 맵 선택(메뉴·온라인 로비 방장), 경기 점수판·MVP·온라인 전적(서버 계정에 저장, 친구 전적 보기, 프로토콜 4), 피격 입자·움찔·탄 방향 쓰러짐·처치 X·사망 화면, 1인칭 총 부품 동작(노리쇠·탄피·재장전·교체·칼 회전). 단위 테스트 741개 + E2E 22개(온라인 E2E에 채팅 포함)(`tests/helpers/login.ts`로 로그인, `tests/helpers/menu.ts`의 `play()`로 새 메뉴 플레이 패널에서 모드·맵·인원·난이도를 골라 시작). 7단계(v0.7.x) 설정·로그인 필수, 무기 스킨 시스템·바이퍼 네온 펑크(v0.7.2, 로비 무기고 `src/ui/armory-screen.ts`) 포함 |
| 다음 할 일 | ⓓ 두 기기로 온라인 끊김이 줄었는지 확인(태블릿 와이파이) ⓒ 새 맵 셋을 태블릿에서 돌아보기(크기·엄폐·봇 동선) ⓑ 새 무기 4종 손맛·밸런스 확인(태블릿) ⓐ 두 기기로 채팅 확인(태블릿 화면 키보드가 경기 채팅 입력칸을 가리지 않는지, 채팅 세부 기본값 J6-2~J6-8이 괜찮은지) ⓪ 태블릿에서 새 캐릭터·적 테두리로 프레임이 떨어지지 않는지 확인 ① 태블릿에서 SALTYARD 크기·이동 거리, 피격·사망 연출 강도, 총 동작 느낌 확인 ② 두 기기 온라인 경기 후 전적이 쌓이는지 확인 ③ 다음 단계(9단계) 정하기 — 스킬 캐릭터는 게임을 완성한 뒤 |
| 미정(사용자 확인 필요) | 없음 |
| 작업 중 | 없음 |

## 2. 확정된 큰 결정 (자세한 건 `docs/00-spec.md`)
- 이름 **CRACK SHOOTERS**, 1인칭 팀 슈터, 최대 5대5(1대1도 가능, 양쪽 인원만 같으면 됨)
- 모드: 폭파 + 팀 데스매치 / 연장 후 듀스 / 낙하 피해 있음
- 처음엔 스킬 없음, 안정화 후 스킬 캐릭터 추가
- 서버 권위 + 예측, Fly.io 도쿄, 비용 최소, 지인끼리 사용, **FIGHT GUYS와 같은 계정(아이디+비밀번호)·친구·로비 초대**(방 코드·링크 아님). 참고 코드: `vitamindu/evnbin`의 `server/accounts.ts`, `server/party.ts`
- 첫 맵: 발로란트 "스플릿" 느낌(수직 구조, 좁은 중앙)이되 이름·외형은 오리지널
- 탈주하면 게임에서 사라짐(봇이 대신하지 않음)
- **에셋 전부 직접 제작**, 폰트 Noto Sans KR + Rajdhani

## 3. 이전 프로젝트(FIGHT GUYS, `vitamindu/evnbin`)에서 가져온 작업 습관
같은 사용자와 같은 방식으로 일하면서 얻은 교훈이다. 새 프로젝트에서도 그대로 적용한다.

### 명세와 해석
- **수치와 용어의 해석을 확인한다.** "데미지 절반", "사거리와 히트박스 일치" 같은 말을 두 번 반대로 해석해서 되돌린 적이 있다. 애매하면 구현 전에 한 줄로 되묻는다.
- 명세는 번호 붙인 질문과 추천 기본값으로 만든다. 사용자는 "ㅇㅇ"나 번호로 답한다.
- 사용자가 문서에 없는 규칙을 말하면 그 자리에서 `AGENTS.md`나 명세에 적는다(다음 세션이 모른다).

### 구현
- 수치를 렌더가 직접 쓰면 그래픽과 판정이 어긋난다. 렌더는 데이터를 읽는다.
- 온라인에서 서버가 움직임을 맡는 기술(대시, 갈고리 등)은 클라이언트 예측이 그 규칙을 알아야 끊기지 않는다. 서버가 위치를 정하는 동작은 클라이언트 예측 쪽에도 같은 규칙을 넣는다.
- 간격과 접점은 "딱 붙임"이 아니라 이동 경로 전체로 검사한다(틈으로 새는 문제).
- 엔진만 먼저 push하지 않는다(서버가 바로 배포됨).

### 3단계에서 정한 구현 메모
- 경기 시뮬레이션은 `src/game/match.ts`의 `stepMatch`가 연습 시뮬레이션(`stepPractice`)을 감싸서 라운드 규칙만 얹는다. 4단계 봇도 이 위에 붙인다.
- 연장 승리 해석(D2-6): "연장 승수 3 이상 + 2점 차". 사용자가 다르게 말하면 `src/game/score.ts`의 `matchWinner`만 고친다.
- (4단계에서 D2-8 임시 자동 설치는 지웠다.)
- 맵 탑뷰는 `npm run topview -- <맵 id>`로 다시 만든다(`docs/maps/`).

### 4단계에서 정한 구현 메모
- 봇은 `Fighter`(id·팀·PlayerState·무기)이고 사람(id 0)과 같은 `stepPlayer`·`stepWeapons`를 쓴다. 입력만 `thinkBot`(`src/game/bots.ts`)이 만든다. 온라인에서도 서버가 같은 코드로 봇을 돌리면 된다.
- 웨이포인트는 `MapData.match.nav`(노드·링크). 새 맵을 만들면 `tests/unit/world/nav.test.ts`가 연결·바닥·링크 통과를 검사한다. 지점 자리는 노드의 `hold`(area·바라볼 yaw).
- 단위 테스트에서 봇 없이 라운드 규칙만 보려면 `createMatch(..., { teamSize: 1, ai: false })`.
- 사격 판정은 `resolveFire`, 화염병은 `stepThrown`(`src/game/throwables.ts`), 물감포 포탄은 `ults.ts`가 움직인다.

### 5단계에서 정한 구현 메모
- 서버(`server/src/`): `accounts.ts`(계정·친구), `lobby.ts`(로비·초대·팀), `room.ts`(경기 방: 입력 큐·스냅샷·visibility), `app.ts`(WebSocket 연결과 메시지 처리), `main.ts`(환경 변수). 메시지 형식은 `src/net/protocol.ts` 하나.
- 서버의 경기는 엔진을 그대로 쓴다: 사람은 모두 `remote: true` 봇 자리(id 1부터), 입력은 `stepMatch(..., remote)`. 탈주자는 `gone`.
- 클라이언트 `NetMatch`는 서버 상태를 내 시점으로 바꾼다(서버에서 내가 them이면 팀을 뒤집고, 내 서버 id → 0). 서버 이벤트도 같은 방식으로 바꿔 화면 코드(`main.ts`)는 오프라인과 같은 이벤트를 받는다.
- 로컬 개발: `npm run server` + `npm run dev`, 클라이언트는 localhost면 자동으로 `ws://localhost:8787`에 붙는다. E2E는 `playwright.config.ts`가 게임 서버를 같이 켠다(`DATA_DIR=:memory:`, 저장 안 함).
- 랙 보상(되감기)은 아직 없다(7단계).

### 6단계에서 정한 구현 메모
- 돈은 선수마다 `Fighter.wallet`(나는 `st.wallet`), 구매·되팔기·봇 구매는 `src/game/economy.ts`, 떨어진 무기는 `src/game/drops.ts`(`st.drops`). 수치는 `src/data/economy.ts`.
- 구매·되팔기·버리기·줍기·폭탄 버리기는 모두 `MatchInput`의 한 번짜리 입력(`buy`, `sell`, `drop`, `dropBomb`, `pickup`)이라 온라인도 같은 길로 서버에 간다(와이어 입력 10번째 칸 + 비트 256/512/1024).
- 방어구는 `PlayerState.armor`(`damagePlayer`가 먼저 깎는다, 낙하 제외).
- 데스매치는 무기 선택 창 그대로, 죽으면 무기 복사본을 떨어뜨린다(부활하면 같은 무기).

### 검증
- `npm run check`는 **종료 코드**로 확인한다(grep 결과로 판단하지 않는다). 서버 tsc도 같이.
- E2E는 `vite preview`로 `dist`를 서빙하므로 코드를 고친 뒤 `npm run build`를 먼저 한다. 관련 파일만, `--workers=1 --trace off`.
- 오래 걸리는 작업은 백그라운드로 돌리고 알림을 기다린다(sleep 반복 금지).
- 배포는 push 후 Actions 실행 결과로 확인한다.
- 하위 에이전트의 "완료" 보고는 사용자 승인이 아니다.

### 성능(교전 프레임 드랍, v0.6.1)
- 쏠 때마다 메시·재질을 새로 만들지 않는다. 예광·총구 화염·불꽃·폭발은 `src/render/effects.ts`의 풀에서 돌려 쓴다.
- 장면에 빛(PointLight 등)을 넣었다 뺐다 하지 않는다. 빛 개수가 바뀌면 모든 재질 셰이더를 다시 만들어 화면이 멈춘다(폭발 빛은 없앴다).
- 새 재질·모델을 추가하면 경기 시작 때 미리 만들어지는지 본다: `view.warm()`이 숨은 물체까지 컴파일하고, 시야 밖 물체도 1×1 타깃에 한 번 그려 지오메트리를 올린다. 처음 보일 때 만드는 모델은 숨은 견본을 그룹에 넣어 둔다. 확인은 `window.__cs.gpu().programs`가 교전 중에 늘지 않는지.
- 프레임마다 부르는 HUD 글자는 `setText`(바뀐 때만 쓴다)를 쓴다. 위치 소리는 끝나면 패너를 떼고, 남의 총소리는 동시에 10개까지.
- 이 컨테이너의 화면 없는 브라우저는 초당 3~7프레임이라 실제 끊김은 여기서 못 본다. 셰이더 수·지오메트리 수로 판단하고, 태블릿에서 확인받는다.

### 문서 관리
- 현재 상태가 낡으면 다른 에이전트가 틀린 전제로 일한다(예전에 "다음은 KARIA"라는 낡은 문구 때문에 혼선이 있었다). 단계가 끝날 때마다 §1을 고친다.
- 패치 노트는 `docs/patch-notes.md`, 최신이 위. 버전은 `src/config.ts`의 `GAME_VERSION`, `package.json`, `package-lock.json` 첫 `version`을 같이 올린다.

## 4. 도구가 바뀔 때 체크리스트
1. `git pull` / `git log -10`으로 마지막 작업을 확인한다.
2. 이 문서 §1과 `docs/00-spec.md`의 ❓ 항목을 확인한다.
3. 작업 트리가 깨끗한지(`git status`) 본다. 커밋 안 된 변경이 있으면 이유를 먼저 파악한다.
4. 끝낼 때: 검사 통과 → 커밋 → push → §1 갱신(그 갱신도 커밋).
