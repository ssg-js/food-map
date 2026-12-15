import { adminNotFound, isAdmin } from "./admin-access";

/** Route Handler용 운영자 확인. 운영자가 아니면 404 응답, 운영자면 null */
export async function requireOperator(request: Request) {
  return (await isAdmin(request.headers)) ? null : adminNotFound();
}
