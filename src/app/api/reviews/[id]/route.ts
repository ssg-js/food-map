import {
  adminVerifyRequired,
  operatorSession,
} from "@/shared/lib/admin-access";
import { communityRoute } from "@/shared/lib/community-route";
import { CatalogError } from "@/shared/lib/personal-catalog";
import { prisma } from "@/shared/lib/prisma";

/** 내 리뷰를 지운다. 운영자는 등록된 기기로 확인한 뒤 남의 리뷰도 내릴 수 있다. */
export function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return communityRoute(request, async (user) => {
    const { id } = await params;
    const own = await prisma.review.deleteMany({
      where: { id, userId: user.id },
    });
    if (own.count) return { ok: true };
    const operator = await operatorSession(request.headers);
    if (operator && !operator.verified) return adminVerifyRequired();
    if (operator && (await prisma.review.deleteMany({ where: { id } })).count)
      return { ok: true };
    throw new CatalogError("리뷰를 찾을 수 없어요.", 404);
  });
}
