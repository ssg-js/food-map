import { publicPlaces } from "@/shared/lib/community";
import { communityRoute, readPage } from "@/shared/lib/community-route";

/** 공개한 저장 목록 */
export function GET(
  request: Request,
  { params }: { params: Promise<{ nickname: string }> },
) {
  return communityRoute(request, async () =>
    publicPlaces((await params).nickname, readPage(request)),
  );
}
