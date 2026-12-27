# 블렌더 맵 소품·벽·바닥 (v1.8.0부터 게임에 들어감)

`pip install bpy`(5.3, 파이썬 3.13)로 화면 없이 돌린다. 모양은 전부 직접 만든 코드다.

- `python props.py <이름> <출력 폴더>`: crate, crate_long, crate_cloth, pot, pot_small, brazier, palm, idol → `.blend`와 `.glb`(색과 틈새 그늘은 꼭짓점 색에 굽는다)
- `python walls.py <sand|moss|tide|forge|scoral|ssage|stower> <출력 폴더>`: 2.5m 이어 붙는 벽 무늬(1024px)
- `python walls.py <fsand|ftemple|ftide|fforge|froad> <출력 폴더>`: 4m 이어 붙는 바닥 무늬(1024px)
- `python soften.py`: `out/` 폴더의 벽 무늬를 눌러 적이 묻히지 않게 한다(numpy, Pillow)
- `python sky.py <출력 폴더>`: 맵별 하늘 그림 5장(2048×512, 블렌더 없이 numpy만 쓴다). 색은 화면에 보이는 그대로다
- `python sand.py <출력 폴더> [픽셀=2048] [돌판=1]`: 실사 느낌 모래 바닥(4m). 돌판 0이면 순수 모래(`wall_fsand0.png`). `walls.py fsand`를 대신한다
- `python pack.py <glb 폴더> <출력 .bin>`: glb 소품을 게임용 파일 하나로 묶는다 → `src/assets/map/props.bin`

게임에 넣은 그림은 `soften.py`가 만든 `soft_*.png`를 webp로 줄인 것이다: 벽 512px(품질 82), 바닥 1024px(80), 모래 바닥 2048px(78) → `src/assets/map/`.
