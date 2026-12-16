# Problem

새 통합 테스트(`tests/integration/store-changes.test.ts`)를 추가해 돌린 뒤, 제품 테스트 준비(`prisma db push`)가 `ERROR: prepared statement "s0" already exists`로 계속 실패했다. 같은 무렵 기존 통합 테스트 `api-usage.test.ts`도 실패했다.

# Cause

- 로컬 DB는 `prisma dev`(prisma+postgres) 서버이고 연결을 공유한다. 다른 통합 테스트는 `pooled()` 주소(`pgbouncer=true`, prepared statement를 쓰지 않음)로 연결하는데, 새 테스트는 일반 주소로 연결해 이름 붙은 prepared statement가 공유 연결에 남았다.
- `api-usage.test.ts`의 실패는 별개였다. 월 한도 9000을 "잘못된 설정"으로 기대했는데, 이것은 Google 무료 사용량 상한 시절의 검사다. 2026-12-13 Google 정리(`2ee5043`)에서 상한을 없애 9000은 정상 값이 됐다.

# Solution

- `DEALLOCATE ALL`을 `pgbouncer=true` 연결로 실행해 남은 prepared statement를 지웠다.
- 새 테스트도 `pooled()` 주소로 실행하도록 `scripts/integration-test-run.mjs`를 고쳤다.
- `api-usage.test.ts`에서 낡은 9000 검사를 지웠다.

# Verification

`npm run test:integration` 3개 파일 모두 통과, 이후 `prisma db push`와 제품 테스트 68건 통과.

# Lessons Learned

- 로컬 `prisma dev` DB에 붙는 테스트 프로세스는 항상 `pooled()` 주소를 쓴다.
- 제품 테스트에서 `catalog.spec.ts`의 최초 설정 테스트가 가끔 40초 시간 초과로 멈추고, 이 테스트가 사용자를 지웠다 다시 만들기 때문에 뒤 테스트가 연달아 실패한 적이 있다(단독 실행과 재실행은 통과). 같은 증상이 보이면 먼저 이 테스트의 로그를 본다.
