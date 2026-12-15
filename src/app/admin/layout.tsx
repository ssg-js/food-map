import type { ReactNode } from "react";
import { requireAdminPage } from "@/shared/lib/admin-access";

/** /admin 아래 모든 화면: 운영자가 아니면(로그인하지 않은 경우 포함) 404 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAdminPage();
  return children;
}
