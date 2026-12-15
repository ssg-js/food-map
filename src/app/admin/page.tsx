import { redirect } from "next/navigation";
import { requireAdminPage } from "@/shared/lib/admin-access";

export default async function AdminPage() {
  await requireAdminPage();
  redirect("/admin/api-usage");
}
