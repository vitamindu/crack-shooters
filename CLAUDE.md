# CRACK SHOOTERS — Claude Code 지침

**규칙의 단일 기준은 [`AGENTS.md`](AGENTS.md)다.** 먼저 읽고 그대로 따른다. 그다음 `docs/HANDOFF.md`(현재 상태·시행착오)와 `docs/00-spec.md`(확정된 명세)를 읽는다.

Claude Code에서만 해당하는 내용:
- 서브에이전트는 `.claude/agents/`에 역할 정의를 두면 쓸 수 있다(아직 없음. 필요해질 때 `AGENTS.md`의 역할 표를 기준으로 만든다).
- 답변·커밋은 무조건 한국어(진행 알림·요약·질문 포함, AGENTS.md 1번), 커밋 끝에 세션 trailer를 붙인다(하네스가 알려 주는 형식).
- 무거운 작업(여러 에이전트, 긴 E2E)은 시작 전에 사용자에게 미리 알린다.
- Antigravity에서 이어받은 세션이었다면 `docs/HANDOFF.md`의 "현재 상태"와 `git log`를 먼저 확인한다.
