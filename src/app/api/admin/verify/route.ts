import { z } from "zod";
import { sameOrigin } from "@/shared/lib/same-origin";
import { adminNotFound, operatorSession } from "@/shared/lib/admin-access";
import {
  finishVerification,
  passkeyFailure,
  startVerification,
} from "@/shared/lib/admin-passkey";
import { readJsonRequest } from "@/shared/lib/json-body";
import { privateJson } from "@/shared/lib/private-response";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";

const schema = z.discriminatedUnion("step", [
  z.object({ step: z.literal("options") }),
  z.object({
    step: z.literal("verify"),
    // WebAuthn 응답 구조는 SimpleWebAuthn이 검증한다.
    response: z.object({ id: z.string().min(1).max(1024) }).passthrough(),
  }),
]);

/** 어드민 진입 전 등록된 기기(패스키)로 확인한다. 성공하면 이 로그인 세션이 10분 동안 어드민을 쓸 수 있다. */
export async function POST(request: Request) {
  const operator = await operatorSession(request.headers);
  if (!operator) return adminNotFound();
  if (!sameOrigin(request))
    return privateJson(
      { message: "허용되지 않은 요청이에요." },
      { status: 403 },
    );
  const json = await readJsonRequest(request);
  if (!json.ok) return json.response;
  const body = schema.safeParse(json.value);
  if (!body.success)
    return privateJson(
      { message: "요청 내용을 확인해주세요." },
      { status: 400 },
    );
  try {
    if (body.data.step === "options")
      return privateJson(await startVerification(operator, request));
    await finishVerification(
      operator,
      request,
      body.data.response as unknown as AuthenticationResponseJSON,
    );
    return privateJson({ ok: true });
  } catch (error) {
    return passkeyFailure(error);
  }
}
