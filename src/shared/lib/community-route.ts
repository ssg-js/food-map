import { validViewport, type MapViewport } from "@food-map/registration";
import type { ZodType } from "zod";
import { readJsonRequest } from "./json-body";
import { access } from "./personal-access";
import { catalogFailure } from "./personal-catalog";
import { privateJson } from "./private-response";

type User = NonNullable<Awaited<ReturnType<typeof access>>["user"]>;

/** 공공지도 API 공통: 로그인·출처 확인 → 실행 → 오류 응답 변환 */
export async function communityRoute(
  request: Request,
  run: (user: User) => Promise<unknown>,
): Promise<Response> {
  const a = await access(request);
  if (a.denied) return a.denied;
  try {
    const result = await run(a.user);
    return result instanceof Response ? result : privateJson(result);
  } catch (e) {
    return catalogFailure(e);
  }
}

/** 요청 본문을 읽고 검사한다. 문제가 있으면 바로 돌려줄 응답을 준다. */
export async function readInput<T>(
  request: Request,
  schema: ZodType<T>,
  message: string,
): Promise<{ data: T } | { response: Response }> {
  const json = await readJsonRequest(request);
  if (!json.ok) return { response: json.response };
  const parsed = schema.safeParse(json.value);
  return parsed.success
    ? { data: parsed.data }
    : { response: privateJson({ message }, { status: 400 }) };
}

/** `bounds` 쿼리(JSON 지도 범위). 없거나 형식이 틀리면 null */
export function readBounds(request: Request): MapViewport | null {
  try {
    const value: unknown = JSON.parse(
      new URL(request.url).searchParams.get("bounds") ?? "",
    );
    return validViewport(value) ? value : null;
  } catch {
    return null;
  }
}

/** page 쿼리. 형식이 틀리면 1쪽 */
export function readPage(request: Request): number {
  const page = Number(new URL(request.url).searchParams.get("page") ?? 1);
  return Number.isSafeInteger(page) && page > 0 && page <= 10_000 ? page : 1;
}
