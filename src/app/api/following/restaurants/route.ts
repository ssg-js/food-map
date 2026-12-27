import { followedPlaces } from "@/shared/lib/community";
import { communityRoute, readBounds } from "@/shared/lib/community-route";
import { privateJson } from "@/shared/lib/private-response";

/** 내가 팔로우한 사람들이 저장한, 지금 지도 범위 안의 맛집 */
export function GET(request: Request) {
  return communityRoute(request, async (user) => {
    const bounds = readBounds(request);
    return bounds
      ? followedPlaces(user.id, bounds)
      : privateJson({ message: "지도 범위를 확인해주세요." }, { status: 400 });
  });
}
