import { setFollow } from "@/shared/lib/community";
import { communityRoute } from "@/shared/lib/community-route";

type Context = { params: Promise<{ nickname: string }> };
const change = (request: Request, { params }: Context, on: boolean) =>
  communityRoute(request, async (user) =>
    setFollow(user.id, (await params).nickname, on),
  );
export const PUT = (request: Request, context: Context) =>
  change(request, context, true);
export const DELETE = (request: Request, context: Context) =>
  change(request, context, false);
