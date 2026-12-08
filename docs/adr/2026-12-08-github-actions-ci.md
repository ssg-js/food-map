# Context

검증(lint, typecheck, test, build)이 개발자의 로컬 환경에서만 실행되었다. 에이전트 작업 환경은 macOS용 `node_modules`를 실행할 수 없어 test와 build를 확인하지 못했고, 그 상태로 PR #8이 병합되었다. 검증 결과가 실행한 사람과 환경에 따라 달라질 수 있었다.

# Options

1. 로컬 검증 유지: 추가 설정은 없지만, 누가 어디서 실행했는지에 따라 검증 여부가 달라진다.
2. GitHub Actions로 DB 없는 검증만 자동화: 빠르고 설정이 단순하다. 통합/제품 테스트는 계속 로컬에서 한다.
3. GitHub Actions에 PostgreSQL과 Playwright까지 포함: 검증 범위는 가장 넓지만 실행 시간과 설정 비용이 크다.

# Decision

2번을 1단계로 적용한다. `.github/workflows/ci.yml`이 모든 PR과 main push에서 실행된다.

- `web`: `npm ci` → `db:generate` → `lint` → `typecheck` → `test` → `build`
- `mobile`: `apps/mobile`에서 `npm ci` → 공유 패키지 동기화 → `lint` → `typecheck`

외부 API는 mock 모드로 실행하고 실제 키나 비밀값은 쓰지 않는다. `DATABASE_URL`은 Prisma 설정을 통과시키기 위한 형식상의 값이며 연결하지 않는다. 같은 브랜치의 이전 실행은 새 push가 오면 취소한다.

# Consequences

- PR에 검증 결과가 표시되고, 에이전트도 GitHub API로 결과를 확인할 수 있다.
- 저장소가 public이므로 GitHub 기본 runner 사용은 무료다.
- `test:integration`, `test:product`, `test:mobile-ui`는 여전히 로컬 PostgreSQL에서 실행해야 한다. PostgreSQL 서비스 컨테이너를 붙이는 2단계는 별도로 결정한다.
- 필요하면 GitHub 브랜치 보호 규칙으로 CI 통과를 main 병합 조건으로 만들 수 있다.
