import { z } from "zod";
import { sameOrigin } from "@/shared/lib/same-origin";
import { adminNotFound, operatorSession } from "@/shared/lib/admin-access";
import {
  finishRegistration,
  passkeyFailure,
  startRegistration,
} from "@/shared/lib/admin-passkey";
import { readJsonRequest } from "@/shared/lib/json-body";
import { privateJson } from "@/shared/lib/private-response";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";

const schema = z.discriminatedUnion("step", [
  z.object({
    step: z.literal("options"),
    recoveryKey: z.string().trim().max(200).optional(),
  }),
  z.object({
    step: z.literal("verify"),
    name: z.string().max(100).optional(),
    // WebAuthn 응답 구조는 SimpleWebAuthn이 검증한다.
    response: z.object({ id: z.string().min(1).max(1024) }).passthrough(),
  }),
]);

/** 어드민 기기(패스키) 등록. 첫 기기는 복구 키, 이후는 등록된 기기 확인이 필요하다. */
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
      return privateJson(
        await startRegistration(operator, request, body.data.recoveryKey),
      );
    await finishRegistration(
      operator,
      request,
      body.data.response as unknown as RegistrationResponseJSON,
      body.data.name,
    );
    return privateJson({ ok: true });
  } catch (error) {
    return passkeyFailure(error);
  }
}
