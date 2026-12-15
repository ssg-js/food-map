import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { currentUser, type PersonalUser } from "./auth";
import { privateJson } from "./private-response";

/**
 * 운영자(OPERATOR) 접근 확인. 운영자가 아니면 로그인 여부와 관계없이 404로 답해
 * 어드민 화면·API가 있다는 사실도 드러내지 않는다. docs/features/admin-access.md
 */
export async function isAdmin(source?: Headers): Promise<boolean> {
  return (await currentUser(source ?? (await headers())))?.role === "OPERATOR";
}

/** 어드민 페이지·레이아웃에서 호출한다. 운영자가 아니면 404 화면을 보여준다. */
export async function requireAdminPage(): Promise<PersonalUser> {
  const user = await currentUser(await headers());
  if (user?.role !== "OPERATOR") notFound();
  return user;
}

/** 어드민 API에서 운영자가 아닐 때 돌려줄 응답 */
export function adminNotFound(): Response {
  return privateJson(
    { message: "요청한 주소를 찾을 수 없어요." },
    { status: 404 },
  );
}

export { privateHeaders } from "./private-response";
