import { sameOrigin } from "@/shared/lib/same-origin";
import { adminNotFound, operatorSession } from "@/shared/lib/admin-access";
import { deletePasskey, passkeyFailure } from "@/shared/lib/admin-passkey";
import { privateJson } from "@/shared/lib/private-response";

/** 어드민 기기 삭제. 방금 등록된 기기로 확인한 세션에서만 할 수 있다. */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const operator = await operatorSession(request.headers);
  if (!operator) return adminNotFound();
  if (!sameOrigin(request))
    return privateJson(
      { message: "허용되지 않은 요청이에요." },
      { status: 403 },
    );
  try {
    await deletePasskey(operator, (await params).id);
    return privateJson({ ok: true });
  } catch (error) {
    return passkeyFailure(error);
  }
}
