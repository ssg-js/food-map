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

/** 입력 칸 아래에 바로 보여 줄 안내. ok는 조건을 채움, error는 고쳐야 함. */
export type FieldHint = { tone: "neutral" | "ok" | "error"; text: string };

/** 비밀번호 칸을 처음 누른 순간부터 보여 주는 길이 안내. 입력할 때마다 글자 수가 바뀐다. */
export function passwordLengthHint(password: string): FieldHint {
  const length = password.length;
  if (length > PASSWORD_MAX_LENGTH)
    return {
      tone: "error",
      text: `${PASSWORD_MAX_LENGTH}자 이하로 입력해주세요 · 지금 ${length}자`,
    };
  if (length >= PASSWORD_MIN_LENGTH)
    return { tone: "ok", text: `사용할 수 있는 길이예요 · ${length}자` };
  return {
    tone: "neutral",
    text:
      length === 0
        ? `${PASSWORD_MIN_LENGTH}자 이상 입력해주세요`
        : `${PASSWORD_MIN_LENGTH}자 이상 입력해주세요 · 지금 ${length}자`,
  };
}

/**
 * 비밀번호 확인 칸 안내. 비밀번호 길이만큼 다 입력하면 바로 일치 여부를 알려 주고,
 * 그 전(아직 입력 중)에는 null을 돌려줘 아무것도 보이지 않게 한다.
 */
export function passwordConfirmationHint(
  password: string,
  confirmation: string,
): FieldHint | null {
  if (!confirmation || confirmation.length < password.length) return null;
  return confirmation === password
    ? { tone: "ok", text: "비밀번호가 일치해요" }
    : { tone: "error", text: "비밀번호가 일치하지 않아요" };
}
