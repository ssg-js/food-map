# 테스트 실행 가이드

이 프로젝트의 테스트 종류와 실행 방법을 정리한다. 외부 공공데이터 API는 모의 제공자로 대체하고, 인증·소유권·사용량 한도는 실제 서버와 분리된 DB 스키마로 검증한다(`mock-strategy.md`).

## 한눈에 보기

| 종류 | 위치 | 무엇을 확인하나 | DB | CI | 명령 |
|---|---|---|---|---|---|
| 단위 | `tests/unit/` | 순수 로직, API 핸들러(모의 fetch), 공용 계약 | 불필요 | 자동 | `npm test` |
| 통합 | `tests/integration/` | 실제 PostgreSQL의 마이그레이션, 사용량 예약·동시성·롤백 | 로컬 PostgreSQL | 수동 | `npm run test:integration` |
| 제품(웹 E2E) | `tests/product/` | 실제 Next 서버를 띄워 화면 동작과 API를 브라우저로 확인. 데스크톱·휴대폰 화면 | 로컬 PostgreSQL | 수동 | `npm run test:product` |
| 앱 화면 | `tests/mobile-ui/` | Expo 앱을 웹으로 빌드해 휴대폰·태블릿 크기에서 확인 | 로컬 PostgreSQL | 수동 | `npm run test:mobile-ui` |
| 정적 검사 | - | 린트, 타입, 프로덕션 빌드 | 불필요 | 자동 | `npm run lint`, `npm run typecheck`, `npm run build` |

CI(`.github/workflows/ci.yml`)는 PR과 main push마다 단위 테스트와 정적 검사, 앱 lint·typecheck를 실행한다. 통합·제품·앱 화면 테스트는 DB가 필요해서 로컬에서 실행한다.

## 준비

```bash
nvm use                       # .nvmrc의 Node 24
npm ci                        # 의존성 설치
npm run db:generate           # Prisma 클라이언트 생성
npx playwright install chromium   # 제품·앱 화면 테스트를 처음 돌릴 때 한 번
```

통합·제품·앱 화면 테스트는 로컬 PostgreSQL이 켜져 있어야 한다.

- `.env`의 `DATABASE_URL`이 `localhost` 또는 `127.0.0.1`을 가리켜야 한다. 원격 DB면 러너가 실행을 거부한다.
- Prisma 로컬 개발 DB를 쓰면 다른 터미널에서 `npx prisma dev`를 켜 둔다.
- 테스트는 `quota_test_*`, `usage_test_*`, `product_test_*` 같은 **새 스키마**를 만들어 쓰고 끝나면 지운다. 개발 데이터(`public` 스키마)는 건드리지 않는다.
- 운영 DB로는 절대 실행하지 않는다.

## 단위 테스트

```bash
npm test                                              # 전체
node --import tsx --test tests/unit/map-lifecycle.test.ts  # 파일 하나
node --import tsx --test --test-name-pattern="마커 강조" tests/unit/map-lifecycle.test.ts  # 이름으로 골라서
```

DB와 네트워크 없이 실행된다. 공공데이터 요청은 테스트가 넘긴 가짜 `fetch`나 모의 제공자(`mockStoreFetch`)가 받는다.

## 통합 테스트

```bash
npm run test:integration
```

`scripts/integration-test-run.mjs`가 실행한다.

1. `tests/integration/api-usage.test.ts`: 새 스키마에 `prisma migrate deploy`로 최신 마이그레이션을 적용한 뒤 외부 API 사용량 정책을 확인한다(월 예산 없이 예약, 계정 한도 격리, 차단 시 무기록, 동시 요청, 잘못된 설정, 실패 기록).
2. `tests/integration/store-index.test.ts`: 새 스키마에 최신 마이그레이션을 적용한 뒤 가게 인덱스 검색 SQL(범위·단어·상호 일치 정렬·비활성·LIKE 특수문자)과 같은 건물·적재 범위, 지명 검색용 지역표(가게 좌표로 구·동·도로 만들기, 역 행, 같은 이름 고르기)를 확인한다.

환경 변수(`USAGE_TEST_DATABASE_URL`, `STORE_TEST_DATABASE_URL`) 없이 파일을 직접 실행하면 테스트는 건너뛴다(skip).

## 제품 테스트 (웹 E2E)

```bash
npm run test:product
```

`scripts/product-test-run.mjs`가 다음을 한 번에 한다.

1. `product-test-prepare.mjs`: 분리 스키마를 만들고 테스트 계정(`testa` 운영자, `testb` 일반 사용자, 비밀번호 `Test-password-12345`)을 넣는다. 서버 환경 변수는 `/private/tmp/food-map-product-test-env.json`에 저장한다(mock 모드, `API_DAILY_LIMIT=80`).
2. `next build`로 프로덕션 빌드를 만든다.
3. Playwright가 `127.0.0.1:3300`에 서버를 띄우고 `tests/product/`를 데스크톱(1440×1000)과 휴대폰(iPhone 13) 크기로 실행한다.
4. 성공·실패와 관계없이 `product-test-cleanup.mjs`가 스키마와 환경 파일을 지운다.

파일 하나만 돌리려면 단계를 나눠 실행한다.

```bash
node scripts/product-test-prepare.mjs
npx next build
npx playwright test --config playwright.product.config.ts tests/product/place-detail-card.spec.ts
npx playwright test --config playwright.product.config.ts --project desktop   # 데스크톱만
node scripts/product-test-cleanup.mjs      # 꼭 실행해 분리 스키마를 지운다
```

실패하면 `test-results/product/`에 스크린샷과 trace가 남는다. `npx playwright show-trace <trace.zip>`으로 연다.

## 앱 화면 테스트

```bash
npm run mobile:install       # 처음 한 번
npm run test:mobile-ui       # 앱을 웹 번들로 다시 내보낸 뒤 실행한다
```

Next 서버(3300)와 앱 웹 번들 서버(3200)를 함께 띄우고, `tests/mobile-ui/`를 Pixel 7·iPad Mini 크기로 실행한다. 실기기·시뮬레이터 검증은 아니다. 러너가 매번 `apps/mobile/dist-web`을 현재 소스로 다시 내보내므로 `mobile:qa:export`를 따로 실행하지 않아도 된다(예전 번들로 테스트하던 문제: `docs/troubleshooting/2026-12-17-mobile-ui-stale-web-export.md`).

## 주의

- 제품 테스트와 앱 화면 테스트는 같은 고정 포트(3300)와 환경 파일을 쓴다. **동시에 실행하지 않는다.**
- 환경 파일 경로(`/private/tmp`)는 macOS 기준이다.
- 중간에 강제로 멈춰 스키마가 남았다면 DB에서 `product_test_`, `quota_test_`, `usage_test_`로 시작하는 스키마만 지운다. `public`은 지우지 않는다.

## 기능별 테스트 위치

| 기능 | 단위 | 통합 | 제품·앱 화면 |
|---|---|---|---|
| 외부 API 사용량 한도 (`docs/features/api-usage-limits.md`) | `usage-policy.test.ts`, `registration-api.test.ts`(차단 코드) | `api-usage.test.ts` | `api-usage-admin.spec.ts`, `catalog.spec.ts`(동시 요청 한도) |
| 네이버 지도 (`docs/features/naver-map.md`) | `map-lifecycle.test.ts`, `deployment-config.test.ts` | - | - (live 키가 필요해 수동 확인) |
| 장소 카드·이름 검색 (`docs/features/place-detail-card.md`, `docs/features/saved-restaurant-search.md`) | `saved-on-map.test.ts`, `fit-points.test.ts` | - | `place-detail-card.spec.ts` |
| 공공데이터 가게 정보 (`docs/features/public-data-stores.md`) | `public-data-store.test.ts` | `api-usage.test.ts` | `catalog.spec.ts`, `place-detail-card.spec.ts` |
| 가게 인덱스·CSV 적재·폐업 표시 (`docs/features/store-index.md`) | `store-index.test.ts` | `store-index.test.ts` | - (적재 데이터가 필요해 수동 확인) |
| 위치 권한 재요청 (`docs/features/location-permission.md`) | `location-permission.test.ts` | - | `default-location.spec.ts` |
| 가게 변경 알림·반영 (`docs/features/store-changes.md`) | `store-changes.test.ts` | `store-changes.test.ts` | `store-changes.spec.ts` |
| 검색 결과 한도 안내 (`docs/features/search-result-limit.md`) | `viewport-search.test.ts` | - | `viewport-search.spec.ts` |
| 지명 검색 (`docs/features/place-name-search.md`) | `place-name-search.test.ts`, `store-index.test.ts`, `registration-api.test.ts` | `store-index.test.ts`(지역표 만들기·같은 이름 고르기·지역 안 검색) | `place-name-search.spec.ts` |
| 지도 위치 안내·검색창 하나 (`docs/features/map-search-ui-cleanup.md`) | - | - | `default-location.spec.ts`(안내가 사라짐), 검색 관련 spec 전체 |
| 네이버 지도형 지도 화면·카테고리 칩·검색 페이지·최근 검색어 (`docs/features/naver-style-map.md`) | `saved-on-map.test.ts` | - | `place-detail-card.spec.ts`(칩·최근 검색어·뒤로 가기), `viewport-search.spec.ts`(주변 음식점 칩), 검색 관련 spec 전체(검색 페이지를 열고 입력) |
| 모바일 결과 시트 끌어서 접기·펴기, '현 지도에서 검색' 버튼 위치 고정 (`docs/features/map-sheet-drag.md`) | `sheet-drag.test.ts` | - | `viewport-search.spec.ts`(시트 끌기·버튼 누름/기다림 중 위치) |
| 지도 범위 검색 | `viewport-search.test.ts`, `public-data-store.test.ts`, `store-index.test.ts` | `store-index.test.ts` | `viewport-search.spec.ts`, `mobile-ui/registration.spec.ts` |
| 어드민 접근 차단 (`docs/features/admin-access.md`) | - | - | `api-usage-admin.spec.ts`, `catalog.spec.ts` |
| 운영자 2단계 확인(어드민 기기 패스키) (`docs/features/admin-passkey.md`) | `admin-passkey.test.ts` | - | `admin-passkey.spec.ts`(Chromium 가상 인증기, localhost 접속) |
| 누름·기다림 피드백 (`docs/features/press-feedback.md`) | - | - | 제품 테스트 전체(버튼 기다림 중 다시 누르기 막힘 포함), 화면 실측 |
| 화면 확대·축소 막기 (`docs/troubleshooting/2026-12-22-disable-page-zoom.md`) | - | - | `tests/product/default-location.spec.ts`(viewport·touch-action), 실기기 확인 |
| 서비스/관리자 전환 토글·계정 메뉴, 권한 enum (`docs/features/admin-entry.md`) | `account-role.test.ts` | - | `admin-entry.spec.ts`, `frontend-readiness.spec.ts`(계정 메뉴로 로그아웃) |
| 공공지도: 닉네임·리뷰·별점·키워드·팔로우·공개 스위치 (`docs/features/public-map.md`) | `community.test.ts`(닉네임 규칙, 버전과 README 업데이트 사항 일치) | - | `public-map.spec.ts` |
| 지도 핀: 처음부터 보이는 맛집·이름과 별점·겹친 핀(+N) 목록·더 보기 (`docs/features/map-pins.md`) | `map-pins.test.ts`, `map-lifecycle.test.ts` | - | `map-pins.spec.ts`, `viewport-search.spec.ts`(100곳 한도·더 보기) |
| 공개 회원가입 (`docs/features/account-signup.md`) | `account-signup.test.ts` | - | `account-signup.spec.ts`(가입·자동 로그인, 비밀번호 안내·보기 버튼), `catalog.spec.ts`(Better Auth 기본 가입 엔드포인트 404) |
| 계정·보안·복구 | `same-origin.test.ts`, `frontend-readiness.test.ts` | - | `account-security.spec.ts`, `mobile-ui/frontend-session.spec.ts` |
| 저장·카테고리·소유권 | `registration-api.test.ts`, `personal-query-keys.test.ts` | `api-usage.test.ts`(최신 마이그레이션 적용) | `catalog.spec.ts` |
| 배포 설정·보안 | `deployment-config.test.ts`, `private-response.test.ts`, `json-body.test.ts` | - | `deployment-security.spec.ts`, `backend-hardening.spec.ts` |

새 기능을 만들면 이 표에 테스트 위치를 추가한다.
