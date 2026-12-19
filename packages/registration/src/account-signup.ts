/**
 * 회원가입 입력 규칙. 웹·앱 화면과 서버(`/api/auth/signup`)가 같은 기준을 쓴다.
 * 문서: docs/features/account-signup.md
 */
export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,32}$/;
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
export const SIGNUP_PATH = "/signup";
export const SIGNUP_RULES_HINT =
  "아이디는 영문·숫자·밑줄 3~32자, 비밀번호는 12자 이상이에요.";

export type SignupInput = {
  username: string;
  password: string;
  passwordConfirmation: string;
  acceptTerms: boolean;
};

/** 보내기 전에 화면에서 알려줄 문제. 없으면 null. 서버도 같은 순서로 검사한다. */
export function signupInputError(input: SignupInput): string | null {
  if (!USERNAME_PATTERN.test(input.username.trim()))
    return "아이디는 영문·숫자·밑줄 3~32자로 입력해주세요.";
  if (
    input.password.length < PASSWORD_MIN_LENGTH ||
    input.password.length > PASSWORD_MAX_LENGTH
  )
    return `비밀번호는 ${PASSWORD_MIN_LENGTH}~${PASSWORD_MAX_LENGTH}자로 입력해주세요.`;
  if (input.password !== input.passwordConfirmation)
    return "비밀번호 확인이 일치하지 않아요. 다시 입력해주세요.";
  if (!input.acceptTerms)
    return "서비스 이용 안내와 데이터 처리 안내에 동의해주세요.";
  return null;
}
