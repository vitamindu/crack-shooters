# 블렌더 맵 소품·벽 시안 (게임에는 아직 안 들어감)

`pip install bpy`(5.3, 파이썬 3.13)로 화면 없이 돌린다. 모양은 전부 직접 만든 코드다.

- `python props.py <이름> <출력 폴더>`: crate, crate_long, crate_cloth, pot, pot_small, brazier, palm, idol → `.blend`와 `.glb`(색과 틈새 그늘은 꼭짓점 색에 굽는다)
- `python walls.py <sand|moss|tide|forge> <출력 폴더>`: 2.5m 이어 붙는 벽 무늬(1024px)
- `python walls.py <fsand|ftemple|ftide|fforge> <출력 폴더>`: 4m 이어 붙는 바닥 무늬(1024px)
- `python soften.py`: `out/` 폴더의 벽 무늬를 눌러 적이 묻히지 않게 한다(numpy, Pillow)
- `python sand.py <출력 폴더> [픽셀=2048] [돌판=1]`: 실사 느낌 모래 바닥(4m). 돌판 0이면 순수 모래(`wall_fsand0.png`). `walls.py fsand`를 대신한다
