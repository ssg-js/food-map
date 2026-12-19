import { readJsonRequest } from "@/shared/lib/json-body";
import { privateJson } from "@/shared/lib/private-response";
import { recordAuthAttempt } from "@/shared/lib/auth-attempt";
import { auth } from "@/shared/lib/auth";
import { prisma } from "@/shared/lib/prisma";
import { sameOrigin } from "@/shared/lib/same-origin";
import { privateHeaders } from "@/shared/lib/personal-access";
import {
  SIGNUP_GLOBAL_LIMIT,
  SIGNUP_PER_ADDRESS_LIMIT,
  clientAddress,
  signupSettings,
} from "@/shared/lib/signup-policy";
import {
  ACTIVE_ACCOUNT_ROLES,
  PASSWORD_MAX_LENGTH,
  signupInputError,
} from "@food-map/registration";
import { z } from "zod";

/** 공개 회원가입. 새 계정은 항상 일반 사용자(USER)다. docs/features/account-signup.md */
const schema = z.object({
  username: z.string().max(64),
  password: z.string().max(PASSWORD_MAX_LENGTH),
  passwordConfirmation: z.string().max(PASSWORD_MAX_LENGTH),
  acceptTerms: z.boolean(),
});
const TOO_MANY = "가입 시도가 너무 많아요. 15분 뒤 다시 시도해주세요.";

export async function POST(request: Request) {
  if (!process.env.BETTER_AUTH_SECRET)
    return privateJson(
      { message: "인증 서버 설정이 필요해요." },
      { status: 503 },
    );
  const settings = signupSettings();
  if (!settings.enabled)
    return privateJson(
      { message: "지금은 회원가입을 받지 않아요." },
      { status: 403, headers: privateHeaders },
    );
  if (
    !sameOrigin(request) &&
    request.headers.get("x-food-map-client") !== "native"
  )
    return privateJson(
      { message: "허용되지 않은 요청이에요." },
      { status: 403 },
    );
  const json = await readJsonRequest(request);
  if (!json.ok) return json.response;
  const body = schema.safeParse(json.value);
  if (!body.success)
    return privateJson(
      { message: "입력 내용을 확인해주세요." },
      { status: 400, headers: privateHeaders },
    );
  const inputError = signupInputError(body.data);
  if (inputError)
    return privateJson(
      { message: inputError },
      { status: 400, headers: privateHeaders },
    );
  // 비밀번호 해시와 계정 생성 비용을 묶는다. 입력이 올바른 요청만 센다.
  const [byAddress, overall] = [
    await recordAuthAttempt(`signup:${clientAddress(request.headers)}`),
    await recordAuthAttempt("signup-global"),
  ];
  if (
    byAddress.count > SIGNUP_PER_ADDRESS_LIMIT ||
    overall.count > SIGNUP_GLOBAL_LIMIT
  )
    return privateJson(
      { message: TOO_MANY },
      { status: 429, headers: privateHeaders },
    );
  const active = await prisma.user.count({
    where: { role: { in: [...ACTIVE_ACCOUNT_ROLES] } },
  });
  if (active >= settings.maxUsers)
    return privateJson(
      { message: "가입 가능한 인원이 다 찼어요. 나중에 다시 시도해주세요." },
      { status: 403, headers: privateHeaders },
    );
  const username = body.data.username.trim();
  if (
    await prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    })
  )
    return privateJson(
      { message: "이미 사용 중인 아이디예요." },
      { status: 409, headers: privateHeaders },
    );
  let createdId: string | undefined;
  try {
    // Better Auth는 계정을 PENDING으로 만든다. 성공한 뒤에만 USER로 바꿔 로그인할 수 있게 한다.
    const created = await auth.api.signUpEmail({
      body: {
        email: `${username.toLowerCase()}@local.invalid`,
        name: username,
        username,
        password: body.data.password,
      },
    });
    createdId = created.user.id;
    await prisma.user.update({
      where: { id: created.user.id, role: "PENDING" },
      data: { role: "USER" },
    });
    return privateJson(
      { ok: true, username: username.toLowerCase() },
      { status: 201, headers: privateHeaders },
    );
  } catch (error) {
    if (createdId)
      await prisma.user
        .deleteMany({ where: { id: createdId, role: "PENDING" } })
        .catch(() => {});
    // 동시에 같은 아이디로 가입하면 unique 제약이 먼저 막는다.
    const taken =
      error instanceof Error && /USERNAME_IS_ALREADY_TAKEN|already|exists/i.test(error.message);
    return privateJson(
      taken
        ? { message: "이미 사용 중인 아이디예요." }
        : { message: "가입을 완료하지 못했어요. 잠시 후 다시 시도해주세요." },
      { status: taken ? 409 : 500, headers: privateHeaders },
    );
  }
}
