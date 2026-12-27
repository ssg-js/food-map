# Problem

계정은 일회용 설정 토큰(`/setup`)으로 만든 관리자 계정 하나뿐이었다. 로그인 화면에는 가입 경로가 없어, 관리자가 아닌 사용자는 계정을 만들 수 없었다. 관리자가 서비스를 테스트하며 쓰는 계정과 실제 사용자 계정도 나눌 수 없었다.

# Why

관리자 계정은 서비스를 "테스트 계정"으로 쓰고(`docs/features/admin-entry.md`), 실제 사용은 일반 사용자 계정으로 해야 데이터와 권한이 섞이지 않는다. 일반 사용자 계정을 만들 방법이 필요하다. 결정 근거와 다른 선택지는 `docs/adr/2026-12-19-public-signup.md`.

# Decision

- **누구나 가입하고, 가입한 계정은 항상 일반 사용자(USER)다.** 관리자는 `/setup`으로 만든 계정뿐이다.
- **입력 규칙은 최초 설정과 같다.** 아이디 영문·숫자·밑줄 3~32자, 비밀번호 12~128자와 확인 입력, 서비스 이용·데이터 처리 안내 동의. 규칙과 안내 문구는 웹·앱·서버가 같은 공용 함수(`signupInputError`)를 쓴다.
- **비밀번호는 입력하는 동안 바로 확인할 수 있다.**
  - 두 칸 모두 오른쪽 안에 보기 버튼이 있다(웹은 눈 아이콘, 앱은 "보기/숨기기"). 칸마다 따로 켜고, 버튼을 눌러도 입력 칸의 포커스와 모바일 키보드가 그대로다.
  - 비밀번호 칸은 처음 누르는 순간 "12자 이상 입력해주세요"가 보이고, 입력하면 지금 글자 수가, 12자가 되면 초록색 "사용할 수 있는 길이예요"가 보인다.
  - 비밀번호 확인 칸은 비밀번호 길이만큼 다 입력하면 바로 "일치해요/일치하지 않아요"를 알려 준다. 입력 중에는 틀린 글자가 있어도 아무것도 띄우지 않는다(타이핑 중 빨간 경고가 깜빡이지 않게). 다르면 칸 테두리도 빨갛게 바뀐다.
  - 안내 규칙은 공용 함수(`passwordLengthHint`, `passwordConfirmationHint`)라 웹과 앱이 같은 문구를 쓴다. 가입하기를 누를 때의 최종 검사(`signupInputError`)는 그대로 둔다.
- **가입하면 바로 로그인한다.** 가입 API는 계정만 만들고, 화면이 이어서 기존 로그인 API로 로그인한다. 자동 로그인에 실패하면 로그인 화면에서 다시 시도하게 한다.
- **보호 장치**
  - `SIGNUP_ENABLED=false`면 가입 화면·링크·API를 모두 닫는다(기본 열림).
  - `SIGNUP_MAX_USERS`(기본 100): 로그인할 수 있는 계정 수 상한.
  - 15분 창 시도 제한: 같은 접속 주소 5회, 서비스 전체 30회. 입력이 올바른 요청만 센다.
  - 웹은 같은 출처 요청만, 앱은 앱 클라이언트 헤더로 받는다(로그인과 같은 규칙).
- **계정 생성 순서**: Better Auth가 계정을 `PENDING`으로 만들고, 성공한 뒤 `USER`로 바꾼다. 중간에 실패하면 `PENDING` 계정을 지운다. `PENDING`은 로그인할 수 없다.
- **`/setup`은 관리자가 없을 때만 열린다.** 일반 사용자가 먼저 가입해도 첫 관리자 설정은 할 수 있다.

# Implementation

| 위치 | 내용 |
|---|---|
| `packages/registration/src/account-signup.ts` | 입력 규칙(`signupInputError`), 비밀번호 즉시 안내(`passwordLengthHint`, `passwordConfirmationHint`), 길이 상수, `/signup` 경로, 안내 문구 |
| `packages/registration/src/account-api.ts` | `signup()` 요청 함수(웹·앱 공용) |
| `src/shared/lib/signup-policy.ts` | 가입 스위치·인원 상한(`signupSettings`), 시도 제한 수치, 접속 주소(`clientAddress`) |
| `src/app/api/auth/signup/route.ts` | 가입 API |
| `src/app/signup/page.tsx`, `src/features/account-signup/` | 웹 가입 화면, 보기 버튼과 즉시 안내가 붙은 비밀번호 칸(`ui/PasswordField.tsx`) |
| `src/app/login/page.tsx`, `src/features/account-access/ui/AccountForm.tsx` | 로그인 화면의 "처음이에요 · 회원가입" 링크(가입이 열렸을 때만) |
| `src/app/setup/page.tsx`, `src/app/api/auth/setup/route.ts` | 관리자가 없을 때만 최초 설정 |
| `src/features/session-guard/ui/SessionGuard.tsx` | `/signup`을 로그인 없이 여는 페이지 목록에 추가 |
| `apps/mobile/src/features/account-signup/` | 앱 가입 화면, 비밀번호 칸(`ui/PasswordInput.tsx`) |
| `apps/mobile/src/features/account-access/ui/AuthGate.tsx`, `apps/mobile/src/app/_layout.tsx` | 앱 로그인 화면의 가입 진입, 가입 뒤 같은 로그인 함수로 로그인 |

# Result

- 로그인 화면에서 가입하고 바로 내 지도로 들어간다. 가입한 계정에는 관리자 표시와 어드민 진입이 없다.
- 다른 출처 요청(403), 동의 누락(400), 중복 아이디(409, 대소문자 무시), 같은 주소의 6번째 가입(429)을 거절한다.
- 비밀번호 칸을 누르면 바로 조건이 보이고, 확인 칸은 다 입력하는 순간 일치 여부가 보인다. 보기 버튼으로 입력한 글자를 확인할 수 있다.
- 테스트: `tests/unit/account-signup.test.ts`(입력 규칙, 비밀번호 즉시 안내, 스위치, 상한, 주소), `tests/product/account-signup.spec.ts`(화면 가입·자동 로그인, 비밀번호 안내와 보기 버튼, API 거절, 시도 제한).

- 2026-12-27: 가입 화면에서 저장 목록이 기본 공개라는 점을 알린다(`docs/features/public-map.md`).

# Retrospective

- 로그인 없이 여는 새 페이지는 `SessionGuard`의 공개 경로 목록에도 넣어야 한다. 빠뜨리면 화면이 열린 직후 로그인 화면으로 돌아간다(가입 화면 제품 테스트에서 발견).

- 탈퇴와 오래 쓰지 않은 계정 정리, 가입자 수가 늘었을 때의 운영 정책은 아직 없다. 상한이 그 전까지 규모를 묶는다.
- 이메일이 없어 비밀번호를 잊으면 복구 키로만 찾을 수 있다. 가입 화면에서 이를 알리고, 복구 키 발급은 계정 보안 화면에서 한다.
- 무단 가입이 문제가 되면 초대 코드 가입으로 확장한다(ADR의 2번).
