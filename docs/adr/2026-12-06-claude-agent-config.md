# Context

이 프로젝트는 ChatGPT(Codex)와 Cursor로 개발되었고, 에이전트 규칙이 `AGENTS.md`, `apps/mobile/AGENTS.md`, `.cursor/rules/*.mdc`에 흩어져 있었다. `CLAUDE.md`는 `@AGENTS.md` 한 줄로 그 내용을 불러오기만 했다. 앞으로는 Claude로 개발하기로 했다.

기존 규칙에는 다음 문제가 있었다.

- 기술 스택 목록처럼 `package.json`에서 바로 읽을 수 있는 정보가 중복되어, 코드와 어긋날 수 있었다.
- Cursor 전용 규칙(명령어 옵션 주석 스타일, 작업 프롬프트 호출)은 Claude가 읽지 않는다.
- 현재 요구사항(개인 서비스 명세)과 이력 문서(MVP 로드맵)의 구분이 규칙 파일에 드러나지 않았다.
- `src/features/`에 빈 폴더와 여러 기능을 묶은 폴더(`catalog`)가 있어, 폴더만으로 기능의 코드 위치를 알기 어려웠다.

# Options

1. `CLAUDE.md`가 `AGENTS.md`를 계속 import한다. 도구 간 호환은 유지되지만 Cursor 규칙이 빠지고 중복 정보가 남는다.
2. 규칙을 `CLAUDE.md`로 합치고 Codex/Cursor 설정 파일을 제거한다. 한 곳에서 관리할 수 있다.

# Decision

2번을 택한다.

- 루트 `CLAUDE.md`와 `apps/mobile/CLAUDE.md`가 유일한 에이전트 규칙이다.
- 버전과 설정 정보는 적지 않고, 코드의 어느 파일에서 읽을지만 안내한다.
- 코드에 없는 맥락(현재 기준 문서, 이력 문서 구분, 승인·검증·디자인 절차)만 남긴다.
- 명령어 옵션 주석 스타일은 제거한다. 작업 프롬프트 호출과 디자인 폴더 절차는 `CLAUDE.md`로 옮긴다.
- feature 폴더 규칙을 추가한다: 한 폴더에 한 기능, 기능 문서와 같은 이름, 고정된 내부 구조, `index.ts` 공개 API, 빈 폴더 금지, 기능 문서에 코드 위치 기재.

# Consequences

- 삭제: `AGENTS.md`, `apps/mobile/AGENTS.md`, `.cursor/rules/output-style.mdc`, `.cursor/rules/work-prompt.mdc`.
- Codex나 Cursor로 다시 작업하면 규칙을 읽지 못한다. 필요하면 `AGENTS.md`에서 `CLAUDE.md`를 가리키게 하면 된다.
- 기존 `src/features/`는 아직 새 규칙과 맞지 않는다(빈 폴더 `favorite-restaurant`, `filter-restaurant`, `search-restaurant`, 여러 기능이 섞인 `catalog`, 루트에 파일이 흩어진 `auth`, `components/` 세그먼트 이름). 기능 단위로 승인받아 순차 정리한다.
