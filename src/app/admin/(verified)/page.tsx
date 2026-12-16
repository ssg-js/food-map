import { redirect } from "next/navigation";
import { requireVerifiedAdminPage } from "@/shared/lib/admin-access";

export default async function AdminPage() {
  await requireVerifiedAdminPage();
  redirect("/admin/api-usage");
}
