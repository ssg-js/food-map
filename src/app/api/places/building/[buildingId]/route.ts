import { access } from "@/shared/lib/personal-access";
import { storeDependencies } from "@/shared/lib/public-data/deps";
import { handleBuildingStores } from "@/shared/lib/public-data/store-handlers";

export const runtime = "nodejs";

/** 같은 건물에 있는 음식점(공공데이터 건물 단위 상가업소 조회). */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ buildingId: string }> },
) {
  const a = await access(request);
  if (a.denied) return a.denied;
  const { buildingId } = await params;
  return handleBuildingStores(
    request,
    buildingId,
    storeDependencies(a.user.id, "BUILDING"),
  );
}
