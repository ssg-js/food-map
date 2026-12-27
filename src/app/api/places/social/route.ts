import { SOCIAL_IDS_LIMIT } from "@food-map/registration";
import { placeSocial } from "@/shared/lib/community";
import { communityRoute } from "@/shared/lib/community-route";
import { privateJson } from "@/shared/lib/private-response";

/** 여러 가게의 별점·리뷰 수·저장 수·키워드를 한 번에 준다. */
export function GET(request: Request) {
  return communityRoute(request, async () => {
    const raw = new URL(request.url).searchParams.get("ids") ?? "";
    const ids = [...new Set(raw.split(",").filter(Boolean))];
    if (ids.length > SOCIAL_IDS_LIMIT || ids.some((id) => id.length > 40))
      return privateJson({ message: "가게를 확인해주세요." }, { status: 400 });
    return placeSocial(ids);
  });
}
