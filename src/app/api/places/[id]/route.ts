import { access } from "@/shared/lib/personal-access";
import { storeDependencies } from "@/shared/lib/public-data/deps";
import { handlePlaceDetails } from "@/shared/lib/public-data/store-handlers";

export const runtime = "nodejs";

/** 가게 하나의 정보(공공데이터 단일 상가업소 조회). */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const a = await access(request);
  if (a.denied) return a.denied;
  const { id } = await params;
  return handlePlaceDetails(
    request,
    id,
    storeDependencies(a.user.id, "DETAILS"),
  );
}
