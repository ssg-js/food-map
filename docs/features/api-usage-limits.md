# Problem

live 모드에서 장소 검색이 항상 막혔다. 검색할 때마다 `GoogleSearchBudget`에 그 달의 예산 행이 있어야 했는데, 이 행은 운영자가 스크립트로 매달 수동 생성해야 했다. 행이 없으면 `SEARCH_BUDGET_UNCONFIGURED`로 모든 요청이 차단되었다. 일 한도도 코드에 100회로 고정되어 있었고, 사용량이 한도에 가까워지는지 알 방법이 없었다.

# Why

외부 API 비용은 막아야 하지만, 설정된 한도 안의 정상 요청까지 막으면 서비스를 쓸 수 없다. 한도는 운영 환경에서 조정할 수 있어야 하고, 한도에 가까워지거나 외부 호출이 실패하는 상황을 운영자가 볼 수 있어야 한다.

# Decision

- 사용량 정책을 `ApiUsage` 하나로 통합한다. 기간(한국 시간 일·월, 2026-12-13 전에는 미국 태평양 시간)이 바뀌면 새 행으로 자동 집계하므로 수동 개방이 필요 없다.
- 서비스 전체 한도와 계정별 한도를 일·월 단위로 따로 둔다. 하나라도 넘으면 요청 전체를 막고 아무 집계도 남기지 않는다.
- 경고 비율 이상 사용하면 서버 로그에 경고를 남기고 관리자 화면에 WARNING을 표시한다.
- 외부 호출 실패를 `{API}_FAILED`로 따로 집계한다.
- DB를 확인할 수 없거나 설정·집계가 잘못되면 지금처럼 차단한다(fail closed).
- DB 스키마는 바꾸지 않는다. 결정 배경은 `docs/adr/2026-12-08-api-usage-policy.md`.

# Implementation

| 위치 | 역할 |
|---|---|
| `src/shared/lib/api-usage/usage-policy.ts` | 환경 변수 해석(`readUsageLimits`), 허용·차단·경고 판단(`evaluateUsage`), 관리자 상태(`usageStatus`). DB 없는 순수 함수 |
| `src/shared/lib/api-usage/personal-budget.ts` | `reservePersonalRequest`: advisory lock 트랜잭션에서 4개 한도를 확인하고 8개 집계를 올린다. `recordExternalFailure`: 실패 집계 |
| `src/shared/lib/api-usage/blocked-error.ts` | 차단 오류(`SearchBlockedError`)와 클라이언트 공유 코드 |
| `src/shared/lib/public-data/store-handlers.ts` | 예약 후 외부 호출, 실패 시 `onFailure` |
| `src/app/api/places/search/route.ts`, `src/app/api/places/[id]/route.ts` | 예약과 실패 기록 연결 |
| `src/app/api/admin/usage/route.ts`, `src/widgets/admin/ui/AdminDashboard.tsx` | 상태, 계정 한도, 경고, 설정 오류, 실패 횟수 표시 |
| `src/shared/config/deployment.ts` | 배포 전 한도 설정 검사(정책과 같은 규칙) |

환경 변수(`env.example`):

| 변수 | 기본값 | 의미 |
|---|---|---|
| `API_DAILY_LIMIT` / `API_MONTHLY_LIMIT` | 100 / 1000 | 서비스 전체의 일·월 한도 |
| `API_USER_DAILY_LIMIT` / `API_USER_MONTHLY_LIMIT` | 전체 한도와 같음 | 계정별 일·월 한도 |
| `API_USAGE_WARN_RATIO` | 0.8 | 경고 비율 |

집계 ID는 `{mode}:{api}:{scope}:{period}`다. `api`는 `ALL`(합계), `SEARCH`, `DETAILS`, `{API}_FAILED`, `scope`는 `global` 또는 `user:{id}`다.

서버 로그 이벤트(JSON 한 줄): `api_usage_warning`, `api_usage_blocked`, `api_usage_unconfigured`, `api_request_failed`. 검색어·장소명·계정 정보는 남기지 않는다.

# Result

- 월 예산 행 없이 live 검색이 한도 안에서 동작한다.
- 테스트: `tests/unit/usage-policy.test.ts`(정책·배포 검사 일치·실패 기록), `tests/integration/api-usage.test.ts`(실제 DB의 계정·전체 한도, 동시 요청, 롤백, 실패 기록). 실행 방법은 `docs/testing/README.md`.

# Retrospective

- 실패한 호출도 환불하지 않는 보수적 집계다. 제공자가 트래픽으로 세지 않는 실패까지 한도를 쓴다.
- 분 단위 폭주 제한은 없다. 필요하면 같은 테이블에 짧은 기간 키를 추가할 수 있지만 오래된 행 정리가 필요하다.
- 2026-12-13: Google 시절의 `GoogleSearchBudget`, `GoogleSearchDailyUsage`, `GoogleMonitoringSnapshot` 테이블과 예약 함수, `npm run search:budget`, Google Monitoring 조회를 지웠다(`prisma/migrations/20261213010000_drop_google_usage_tables`). 집계 기준을 한국 시간으로 바꾸고 Google 유료 사용 상한(`API_ALLOW_PAID_USAGE`)도 없앴다.
- 내부 카운터는 공공데이터포털의 공식 트래픽 집계가 아니다. 포털 마이페이지의 사용량을 함께 확인한다.
