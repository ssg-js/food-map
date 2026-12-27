import { popularPlaces } from "@/shared/lib/community";
import { communityRoute, readBounds } from "@/shared/lib/community-route";
import { privateJson } from "@/shared/lib/private-response";

/** 지금 지도 범위에서 사람들이 저장했거나 리뷰를 남긴 맛집 */
export function GET(request: Request) {
  return communityRoute(request, async (user) => {
    const bounds = readBounds(request);
    return bounds
      ? popularPlaces(user.id, bounds)
      : privateJson({ message: "지도 범위를 확인해주세요." }, { status: 400 });
  });
}
