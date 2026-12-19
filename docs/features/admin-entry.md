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
- **운영자에게만 서비스/관리자 전환 토글을 보인다.** (2026-12-20 변경)
  - 처음에는 서비스 화면의 계정 카드에 "관리자 · 테스트 계정" 표시와 "관리자 페이지" 버튼을 넣었다. 서비스 화면에 관리자 메뉴가 섞여 좁은 화면에서 줄바꿈이 깨졌고, 서비스 화면과 관리자 화면의 경계가 흐렸다.
  - 지금은 화면 전환 토글(`서비스 | 관리자`)로 바꾼다. 서비스 쪽에는 관리자 메뉴가 없고, 관리자 쪽(`/admin`)에 API 사용량·어드민 기기 탭이 모여 있다. 관리자 화면에서도 같은 토글로 서비스로 돌아온다.
  - 넓은 화면은 토글을 머리글에, 좁은 화면(700px 이하)은 계정 메뉴 안 맨 위에 둔다. 머리글 공간이 좁아 로고·서비스 메뉴·계정 버튼만 남긴다.
  - 계정 카드(아이디·계정 보안·이용 안내·로그아웃)는 모든 화면 위에 큰 블록을 차지해, 머리글 오른쪽의 계정 메뉴(`src/features/account-menu/`)로 옮겼다.
  - 토글은 서버가 세션의 role로 그릴지 정한다. 일반 사용자 HTML에는 토글이 없다.
  - 표시는 안내일 뿐이다. 어드민은 서버가 운영자 여부와 패스키 확인을 다시 검사한다(`docs/features/admin-access.md`, `docs/features/admin-passkey.md`). 일반 사용자가 주소를 입력하면 여전히 404다.
- **패스키 확인은 그대로 둔다.** 버튼을 누르면 확인 전 세션은 `/admin/verify`로 간다. 로그인은 비밀번호, 어드민 진입은 비밀번호 + 등록 기기 패스키다.
- **앱은 웹 어드민을 연다.** 어드민은 브라우저 세션(쿠키)으로만 쓰고 앱 토큰(Bearer)은 받지 않는다. 앱 계정 메뉴의 토글에서 `관리자 ↗`를 누르면 브라우저로 `/admin`을 열고, 그 브라우저에서 로그인과 기기 확인을 한다.

# Implementation

| 위치 | 내용 |
|---|---|
| `packages/registration/src/account-role.ts` | 권한 값, `isOperatorRole`, `isActiveAccountRole`, `ADMIN_ENTRY_PATH` |
| `prisma/schema.prisma`, `prisma/migrations/20261219000000_user_role_enum/` | `enum Role`, `User.role Role @default(USER)` |
| `src/shared/lib/auth.ts`, `account-security.ts`, `admin-access.ts`, `src/app/api/admin/session/route.ts` | 권한 검사를 공용 함수로 통일 |
| `src/features/operator-access/` | 웹 서비스/관리자 전환 토글(`ModeSwitch`) |
| `src/features/account-menu/` | 웹 머리글 계정 메뉴(아이디·계정 보안·이용 안내·로그아웃, 좁은 화면의 토글 자리) |
| `src/shared/ui/AppHeader.tsx`, `src/shared/ui/CatalogShell.tsx` | 서비스 화면 공통 머리글(현재 메뉴 표시, 오른쪽 동작 자리) |
| `src/widgets/service-header/` | 서비스 머리글 오른쪽 조합: 토글(운영자만)·계정 메뉴 |
| `src/widgets/admin/` | 관리자 화면 틀(`AdminShell`: 머리글·토글·계정 메뉴), 탭(`AdminTabs`), API 사용량(`AdminDashboard`) |
| `src/app/admin/layout.tsx`, `src/app/admin/(verified)/layout.tsx`, `src/app/admin/(verified)/devices/page.tsx` | 관리자 틀 적용, 확인된 화면의 탭, 어드민 기기 화면 |
| `apps/mobile/src/shared/session.ts`, `apps/mobile/src/features/account-access/ui/AuthGate.tsx` | 앱 로그인 정보에 권한(`role`)을 담는다 |
| `apps/mobile/src/features/operator-access/` | 앱 계정 메뉴: 서비스/관리자 전환(관리자는 웹으로 열기) |

# Result

- 운영자는 토글 하나로 서비스와 관리자 화면을 오간다. 서비스 화면에는 관리자 메뉴가 섞이지 않는다.
- 관리자 화면은 API 사용량과 어드민 기기를 탭으로 나눠 보여준다.
- 일반 사용자에게는 토글이 없고 어드민 주소는 404다.
- DB가 정의되지 않은 권한 값을 거부한다.
- 테스트: `tests/unit/account-role.test.ts`(권한 규칙, 공용 목록과 DB enum 일치), `tests/product/admin-entry.spec.ts`(운영자는 토글로 관리자 화면에 갔다가 돌아오고, 일반 사용자에게는 토글이 없다. 넓은·좁은 화면 모두).

# Retrospective

- 권한 마이그레이션은 Vercel production 빌드가 운영 DB에 자동 적용한다(`docs/adr/2026-12-18-migrate-on-production-deploy.md`). 운영 DB의 권한 값은 이 네 가지뿐이라 캐스트가 안전하다.
- 앱에서 어드민을 바로 열지 못하고 브라우저에서 다시 로그인해야 한다. 앱 토큰으로 어드민을 여는 것은 패스키 확인을 우회할 여지가 생겨 하지 않는다.
- 세분화 권한이 필요한 첫 기능이 생기면 이 문서와 `docs/features/admin-access.md`를 함께 고친다.
