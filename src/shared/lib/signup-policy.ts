/**
 * 공개 회원가입의 보호 장치. docs/features/account-signup.md, docs/adr/2026-12-19-public-signup.md
 * - SIGNUP_ENABLED=false면 가입을 닫는다(기본은 열림). 문제가 생기면 환경변수 하나로 즉시 닫는다.
 * - SIGNUP_MAX_USERS: 로그인할 수 있는 계정(USER·OPERATOR) 수 상한. 기본 100.
 * - 시도 제한은 로그인과 같은 15분 창(auth-attempt)을 쓴다.
 */
export const SIGNUP_DEFAULT_MAX_USERS = 100;
/** 같은 접속 주소에서 15분에 시도할 수 있는 가입 횟수. */
export const SIGNUP_PER_ADDRESS_LIMIT = 5;
/** 서비스 전체에서 15분에 처리하는 가입 횟수. 주소를 바꿔 가며 시도해도 비밀번호 해시 비용을 묶어 둔다. */
export const SIGNUP_GLOBAL_LIMIT = 30;

export type SignupSettings = { enabled: boolean; maxUsers: number };

export function signupSettings(
  env: Record<string, string | undefined> = process.env,
): SignupSettings {
  const max = Number(env.SIGNUP_MAX_USERS);
  return {
    enabled: env.SIGNUP_ENABLED?.trim().toLowerCase() !== "false",
    maxUsers:
      Number.isInteger(max) && max > 0 ? max : SIGNUP_DEFAULT_MAX_USERS,
  };
}

/**
 * 시도 제한에 쓰는 접속 주소. Vercel은 `x-real-ip`·`x-forwarded-for`를 직접 덮어써서 보낸다.
 * 값이 없으면 모두 같은 "unknown" 묶음으로 센다(제한이 더 엄격해지는 쪽).
 */
export function clientAddress(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}
