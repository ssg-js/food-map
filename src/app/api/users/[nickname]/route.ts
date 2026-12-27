import { publicProfile } from "@/shared/lib/community";
import { communityRoute } from "@/shared/lib/community-route";

/** 닉네임으로 보는 공개 프로필 */
export function GET(
  request: Request,
  { params }: { params: Promise<{ nickname: string }> },
) {
  return communityRoute(request, async (user) =>
    publicProfile((await params).nickname, user.id),
  );
}
