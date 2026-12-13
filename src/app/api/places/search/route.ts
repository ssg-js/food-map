import { access } from "@/shared/lib/personal-access";
import { storeDependencies } from "@/shared/lib/public-data/deps";
import { handlePlaceSearch } from "@/shared/lib/public-data/store-handlers";

export const runtime = "nodejs";

/** 지도 범위 안의 음식점을 검색어로 찾는다(공공데이터 사각형 조회). */
export async function GET(request: Request) {
  const a = await access(request);
  if (a.denied) return a.denied;
  return handlePlaceSearch(request, storeDependencies(a.user.id, "SEARCH"));
}
