import { adminNotFound, operatorSession } from "@/shared/lib/admin-access";
import { listPasskeys } from "@/shared/lib/admin-passkey";
import { privateJson } from "@/shared/lib/private-response";

/** 등록된 어드민 기기 목록과 현재 세션의 확인 여부 */
export async function GET(request: Request) {
  const operator = await operatorSession(request.headers);
  if (!operator) return adminNotFound();
  return privateJson({
    verified: operator.verified,
    passkeys: await listPasskeys(operator.userId),
  });
}
