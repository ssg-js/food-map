# Problem

어드민 화면(`/admin/api-usage`)은 운영자(OPERATOR)만 볼 수 있었지만, 로그인하지 않은 사람이 들어오면 로그인 페이지로 보냈고, 어드민 API는 일반 사용자에게 401("관리자 로그인이 필요해요")로 답했다. 배포하면 누구나 어드민이 있다는 사실과 그 주소를 알 수 있었다.

# Why

운영자 외에는 어드민이 존재한다는 사실 자체를 알 필요가 없다. 주소가 드러나지 않으면 비밀번호 대입 같은 시도의 대상도 줄어든다.

# Decision

- 인가 기준은 그대로 계정 역할(`role = OPERATOR`)이다. 최초 설정으로 만든 계정이 운영자가 된다.
- 운영자가 아니면 **로그인 여부와 관계없이 404**로 답한다(화면·API 모두). 로그인 페이지로 보내지 않는다.
- `/admin` 아래 모든 화면은 레이아웃에서 막고, 화면마다 한 번 더 막는다. 클라이언트 이동에서는 레이아웃이 다시 실행되지 않기 때문이다.
- 어드민 링크는 지금처럼 운영자에게만 보인다.
- 운영자 2단계 확인(어드민 기기 패스키)은 `docs/features/admin-passkey.md`. 운영자라도 기기 확인 전에는 `/admin/verify`로 보낸다. MAC 주소는 인터넷을 거쳐 서버에 전달되지 않아 웹에서 쓸 수 없다.

# Implementation

| 위치 | 역할 |
|---|---|
| `src/shared/lib/admin-access.ts` | `isAdmin`, `requireAdminPage`(운영자가 아니면 `notFound()`), `adminNotFound`(API 404 응답) |
| `src/shared/lib/operator-access.ts` | Route Handler용 `requireOperator`(같은 규칙) |
| `src/app/admin/layout.tsx` | `/admin` 아래 전체 차단 |
| `src/app/admin/page.tsx`, `src/app/admin/api-usage/page.tsx` | 화면별 차단 |
| `src/app/api/admin/usage/route.ts` | 운영자가 아니면 404 |
| `src/widgets/admin/ui/AdminDashboard.tsx` | 조회 중 401·404면 새로고침해 서버의 404 화면으로 바꾼다 |

`notFound()`는 응답 스트리밍 전에 실행돼야 404 상태가 된다. `/admin` 경로에 `loading.tsx`를 추가하면 200으로 바뀌므로 넣지 않는다.

# Result

- 운영자: 지금과 같다.
- 일반 사용자·로그인하지 않은 사용자: `/admin`, `/admin/api-usage`, `/api/admin/usage` 모두 404.
- 테스트: `tests/product/api-usage-admin.spec.ts`(일반 사용자·비로그인 404, 주소 유지), `tests/product/catalog.spec.ts`(앱 토큰 일반 사용자 404).

# Retrospective

- 404로 숨기는 것만으로는 운영자 비밀번호 유출을 막을 수 없어 2단계 확인을 추가했다(`docs/features/admin-passkey.md`).
