# Problem

어드민(`/admin`)은 운영자(OPERATOR)만 열 수 있었지만, 서비스 화면에는 진입점이 "API 사용량" 링크 하나뿐이었다. 운영자는 주소를 기억해 직접 입력해야 했고, 지금 쓰는 계정이 관리자 계정인지도 화면에서 알 수 없었다. 회원가입이 생기면(`docs/features/account-signup.md`) 관리자가 서비스를 테스트하는 계정과 실제 사용자 계정이 함께 존재하므로, 둘을 화면에서 구분해야 한다.

권한 값은 `User.role` 자유 문자열이라, 오타나 정의되지 않은 값이 저장돼도 DB가 막지 못했다.

# Why

- 관리자는 서비스를 "테스트 계정"으로 쓰고, 필요할 때 같은 화면에서 어드민으로 넘어가는 흐름이 자연스럽다.
- 관리자 계정의 데이터도 다른 계정처럼 `ownerId`로 분리되어 있다. 관리자가 테스트로 저장한 맛집은 실제 사용자 계정에 섞이지 않는다. 화면 표시는 이 사실을 사용자에게 알려준다.
- 권한은 인가의 기준이다. 정의된 값만 저장되도록 DB 타입으로 강제한다.

# Decision

- **권한은 `role` 하나로 충분하다.** 값: `PENDING`(가입 처리 중), `USER`, `OPERATOR`, `QUARANTINED`(이전 공용 데이터 격리).
  - 자유 문자열을 Prisma enum `Role`로 바꾼다. 마이그레이션은 기존 값을 그대로 캐스트하며, 정의되지 않은 값이 있으면 전체가 롤백된다.
  - "관리자 중 일부 기능만 허용" 같은 세분화 권한은 실제로 필요한 기능이 생길 때 권한 테이블(또는 권한 목록)로 추가한다. 쓰는 곳이 없는 권한 구조는 검증되지 않은 규칙만 늘린다.
  - 값의 의미와 검사 함수(`isOperatorRole`, `isActiveAccountRole`)는 웹·앱 공용 패키지에 둔다. 서버 인가 코드도 같은 함수를 쓴다.
- **운영자에게만 계정 메뉴에 표시와 버튼을 보인다.**
  - "관리자 · 테스트 계정" 표시, "관리자 페이지" 버튼(`/admin`).
  - 이전 "API 사용량" 링크는 어드민 안의 메뉴로 충분해 이 버튼으로 바꿨다.
  - 표시는 안내일 뿐이다. 어드민은 서버가 운영자 여부와 패스키 확인을 다시 검사한다(`docs/features/admin-access.md`, `docs/features/admin-passkey.md`). 일반 사용자가 주소를 입력하면 여전히 404다.
- **패스키 확인은 그대로 둔다.** 버튼을 누르면 확인 전 세션은 `/admin/verify`로 간다. 로그인은 비밀번호, 어드민 진입은 비밀번호 + 등록 기기 패스키다.
- **앱은 웹 어드민을 연다.** 어드민은 브라우저 세션(쿠키)으로만 쓰고 앱 토큰(Bearer)은 받지 않는다. 앱의 "관리자 페이지(웹에서 열기)"는 브라우저로 `/admin`을 열고, 그 브라우저에서 로그인과 패스키 확인을 한다.

# Implementation

| 위치 | 내용 |
|---|---|
| `packages/registration/src/account-role.ts` | 권한 값, `isOperatorRole`, `isActiveAccountRole`, `ADMIN_ENTRY_PATH`, 관리자 표시 문구 |
| `prisma/schema.prisma`, `prisma/migrations/20261219000000_user_role_enum/` | `enum Role`, `User.role Role @default(USER)` |
| `src/shared/lib/auth.ts`, `account-security.ts`, `admin-access.ts`, `src/app/api/admin/session/route.ts` | 권한 검사를 공용 함수로 통일 |
| `src/features/operator-access/` | 웹 계정 메뉴: 관리자 표시, "관리자 페이지" 버튼 |
| `apps/mobile/src/shared/session.ts`, `apps/mobile/src/features/account-access/ui/AuthGate.tsx` | 앱 로그인 정보에 권한(`role`)을 담는다 |
| `apps/mobile/src/features/operator-access/` | 앱 계정 메뉴: 관리자 표시, 웹 어드민 열기 |

# Result

- 운영자는 서비스 화면에서 관리자 계정임을 보고, 버튼 하나로 어드민 기기 확인 화면에 간다.
- 일반 사용자 화면에는 변화가 없고 어드민 주소는 404다.
- DB가 정의되지 않은 권한 값을 거부한다.
- 테스트: `tests/unit/account-role.test.ts`(권한 규칙, 공용 목록과 DB enum 일치), `tests/product/admin-entry.spec.ts`(운영자·일반 사용자 화면과 어드민 진입).

# Retrospective

- 권한 마이그레이션은 Vercel production 빌드가 운영 DB에 자동 적용한다(`docs/adr/2026-12-18-migrate-on-production-deploy.md`). 운영 DB의 권한 값은 이 네 가지뿐이라 캐스트가 안전하다.
- 앱에서 어드민을 바로 열지 못하고 브라우저에서 다시 로그인해야 한다. 앱 토큰으로 어드민을 여는 것은 패스키 확인을 우회할 여지가 생겨 하지 않는다.
- 세분화 권한이 필요한 첫 기능이 생기면 이 문서와 `docs/features/admin-access.md`를 함께 고친다.
