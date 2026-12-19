import type { ReactNode } from "react";
import { requireVerifiedAdminPage } from "@/shared/lib/admin-access";
import { AdminTabs } from "@/widgets/admin";

/** 기기 확인이 필요한 어드민 화면: 확인 전이거나 기한이 지났으면 /admin/verify로 */
export default async function VerifiedAdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireVerifiedAdminPage();
  return (
    <>
      <AdminTabs />
      <main className="admin-main">{children}</main>
    </>
  );
}
