import { redirect } from "next/navigation";
import { AdminVerify } from "@/features/admin-passkeys";
import { requireAdminPage } from "@/shared/lib/admin-access";
import { prisma } from "@/shared/lib/prisma";

export const metadata = {
  title: "어드민 기기 확인 · 맛집지도",
  robots: { index: false, follow: false },
};

/** 운영자만 열린다(레이아웃에서 404). 이미 확인했으면 어드민으로 보낸다. */
export default async function AdminVerifyPage() {
  const operator = await requireAdminPage();
  if (operator.verified) redirect("/admin/api-usage");
  const passkeys = await prisma.adminPasskey.count({
    where: { userId: operator.userId },
  });
  return <AdminVerify hasPasskeys={passkeys > 0} next="/admin/api-usage" />;
}
