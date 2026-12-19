import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { isOperatorRole } from "@food-map/registration";
import { auth } from "./auth";
import { prisma } from "./prisma";
import { privateJson } from "./private-response";
import { isAdminVerified } from "./admin-passkey-policy";
import type { OperatorSession } from "./admin-passkey";

/**
 * 운영자 접근 확인. docs/features/admin-access.md, docs/features/admin-passkey.md
 * - 운영자(OPERATOR)가 아니면 로그인 여부와 관계없이 404로 답해 어드민이 있다는 사실도 드러내지 않는다.
 * - 운영자라도 최근 10분 안에 등록된 패스키로 확인한 세션이어야 어드민을 쓸 수 있다.
 * - 어드민은 브라우저 세션(쿠키)으로만 쓴다. 앱 토큰(Bearer)은 운영자여도 받지 않는다.
 */
export async function operatorSession(
  source: Headers,
): Promise<OperatorSession | null> {
  if (source.get("authorization")?.startsWith("Bearer ")) return null;
  if (!process.env.BETTER_AUTH_SECRET) return null;
  const session = await auth.api.getSession({
    headers: source,
    query: { disableCookieCache: true },
  });
  if (!session || !isOperatorRole(session.user.role)) return null;
  const row = await prisma.session.findUnique({
    where: { id: session.session.id },
    select: { adminVerifiedAt: true },
  });
  return {
    userId: session.user.id,
    username: session.user.username ?? session.user.name,
    sessionId: session.session.id,
    verified: isAdminVerified(row?.adminVerifiedAt, Date.now()),
  };
}

/** 운영자인지(패스키 확인 여부와 무관) */
export async function isAdmin(source?: Headers): Promise<boolean> {
  return !!(await operatorSession(source ?? (await headers())));
}

/** /admin 레이아웃: 운영자가 아니면 404 화면 */
export async function requireAdminPage(): Promise<OperatorSession> {
  const operator = await operatorSession(await headers());
  if (!operator) notFound();
  return operator;
}

/** 확인이 필요한 어드민 화면: 운영자가 아니면 404, 확인 전이거나 10분이 지났으면 기기 확인 화면으로 */
export async function requireVerifiedAdminPage(): Promise<OperatorSession> {
  const operator = await requireAdminPage();
  if (!operator.verified) redirect("/admin/verify");
  return operator;
}

/** 어드민 API에서 운영자가 아닐 때 돌려줄 응답 */
export function adminNotFound(): Response {
  return privateJson(
    { message: "요청한 주소를 찾을 수 없어요." },
    { status: 404 },
  );
}

/** 운영자지만 패스키 확인이 필요할 때 돌려줄 응답 */
export function adminVerifyRequired(): Response {
  return privateJson(
    {
      code: "ADMIN_VERIFY_REQUIRED",
      message: "등록된 기기로 다시 확인해주세요.",
    },
    { status: 403 },
  );
}

export { privateHeaders } from "./private-response";
