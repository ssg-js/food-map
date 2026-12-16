# Problem

어드민은 운영자(OPERATOR) 계정이면 들어갈 수 있었다. 운영자 비밀번호가 새면 어느 기기에서든 어드민을 열 수 있었다. MAC 주소처럼 기기를 구분하는 값은 웹 서버에 전달되지 않아 쓸 수 없다.

# Why

운영자 계정에는 비밀번호 외에 "등록한 기기를 가지고 있다"는 확인이 하나 더 필요하다. 패스키(WebAuthn)는 비밀키가 기기 밖으로 나가지 않고 가짜 사이트에서 동작하지 않아 피싱에도 강하다.

# Decision

- 어드민은 **운영자 + 최근 10분 안에 등록된 패스키로 확인한 로그인 세션**에서만 열린다.
  - 운영자가 아니면 404(`docs/features/admin-access.md`).
  - 운영자인데 확인 전이면 `/admin/verify`로 보낸다. 어드민 API는 403 `ADMIN_VERIFY_REQUIRED`.
- 확인 시각과 진행 중인 챌린지는 **현재 세션 행**에 저장한다. 확인은 그 로그인에만 유효하고, 챌린지는 한 번 쓰면 지운다.
- 패스키는 **로그인 수단이 아니다.** 비밀번호를 대신하지 않고, 이미 로그인한 세션에서 한 번 더 확인하는 데만 쓴다.
  - better-auth 패스키 플러그인(`@better-auth/passkey`)은 패스키 확인에 성공하면 새 로그인 세션을 만든다(비밀번호 없는 로그인). 이 목적과 맞지 않아 쓰지 않는다.
  - 플러그인이 내부에서 쓰는 SimpleWebAuthn(`@simplewebauthn/server`, `@simplewebauthn/browser`)을 직접 쓴다.
- 기기 등록 조건
  - **첫 기기: 복구 키가 맞아야 한다.** 비밀번호만으로 등록할 수 있으면 비밀번호를 훔친 사람이 자기 기기를 등록할 수 있다. 복구 키 확인은 계정 보안 시도 제한을 함께 쓴다.
  - 두 번째부터: 등록된 기기로 방금 확인한 세션이어야 한다.
  - 휴대폰은 확인을 마친 맥 화면에서 "기기 추가" → 브라우저의 다른 기기(QR) 옵션으로 등록한다.
- 삭제도 확인된 세션에서만 한다. 마지막 기기를 지우면 다음에는 복구 키로 다시 등록한다.
- 기기를 모두 잃으면 로컬 관리 스크립트로 초기화한다(`npm run admin:reset-passkeys -- <아이디>`). 웹에는 초기화 경로가 없다.
- 기기 확인(사용자 인증: 지문·Face ID·기기 암호)을 반드시 요구한다(`userVerification: required`).
- 어드민은 브라우저 세션(쿠키)으로만 쓴다. 앱 토큰(Bearer)은 운영자여도 404.
- 패스키는 요청한 출처(`AUTH_TRUSTED_ORIGINS`에 있어야 함)의 호스트에 묶인다. 브라우저는 IP 주소를 패스키 사이트로 받지 않으므로 `localhost`나 도메인으로 접속해야 한다.

# Implementation

| 위치 | 역할 |
|---|---|
| `prisma/schema.prisma` `AdminPasskey`, `Session`의 `adminVerifiedAt`·`webauthnChallenge*` | 마이그레이션 `20261216000000_admin_passkey` |
| `src/shared/lib/admin-passkey-policy.ts` | 순수 규칙: 10분 유효, 챌린지 5분, 등록 조건, 이름, 출처→RP ID(IP 거절) |
| `src/shared/lib/admin-passkey.ts` | 등록·확인(SimpleWebAuthn), 챌린지 저장·1회 사용, 복구 키 대조(상수 시간), 목록·삭제 |
| `src/shared/lib/admin-access.ts` | `operatorSession`, `requireAdminPage`, `requireVerifiedAdminPage`, 404/403 응답 |
| `src/shared/lib/auth.ts` | `trustedOrigins` 공유 |
| `src/app/admin/layout.tsx` | 운영자가 아니면 404 |
| `src/app/admin/(verified)/` | 확인된 세션만: `layout.tsx`, `page.tsx`, `api-usage/page.tsx` |
| `src/app/admin/verify/page.tsx` | 기기 확인·첫 등록 화면 |
| `src/app/api/admin/verify/route.ts` | 확인 옵션·검증 |
| `src/app/api/admin/passkeys/route.ts`, `register/route.ts`, `[id]/route.ts` | 목록, 등록 옵션·검증, 삭제 |
| `src/app/api/admin/usage/route.ts` | 확인 전 403 |
| `src/features/admin-passkeys/` | `AdminVerify`, `AdminPasskeyList`, API 클라이언트(브라우저 WebAuthn 코드는 필요할 때 불러온다) |
| `src/widgets/admin/ui/AdminDashboard.tsx` | 어드민 기기 목록 표시, 403이면 확인 화면으로 |
| `scripts/reset-admin-passkeys.mjs` | 기기 분실 시 초기화(로컬 기본, `--allow-remote`) |

# Result

- 운영자 비밀번호만으로는 어드민을 열 수 없다. 등록된 기기와 기기 확인(생체·기기 암호)이 함께 필요하다.
- 테스트
  - 단위: `tests/unit/admin-passkey.test.ts`(유효 시간, 등록 조건, 이름, 출처·IP)
  - 제품: `tests/product/admin-passkey.spec.ts`(Chromium 가상 인증기로 복구 키 등록 → 어드민, 만료 후 재확인, 확인 없이 추가 등록 거절, 비밀번호만으로 첫 등록 거절). `api-usage-admin.spec.ts`, `catalog.spec.ts`는 확인 전 403·확인 화면을 확인한다.

# Retrospective

- "계정으로 동기화" 패스키(iCloud 키체인 등)는 같은 계정의 다른 기기에서도 쓸 수 있다. 정말 한 기기로 묶으려면 하드웨어 보안키를 쓴다. 목록에 저장 방식을 보여준다.
- 확인 후 세션 쿠키가 탈취되면 10분 동안은 막지 못한다. 민감한 쓰기 기능이 생기면 그때마다 다시 확인받는 방식을 검토한다.
- 복구 키는 비밀번호 재설정과 첫 기기 등록 모두에 쓰인다. 복구 키가 가장 중요한 비밀이므로 오프라인에 보관한다.
