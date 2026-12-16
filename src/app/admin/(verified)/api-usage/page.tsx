import { requireVerifiedAdminPage } from "@/shared/lib/admin-access";
import { AdminDashboard } from "@/widgets/admin/ui/AdminDashboard";
export const metadata = {
  title: "API 사용량 · 맛집지도",
  robots: { index: false, follow: false },
};
export default async function Admin() {
  // 레이아웃도 확인하지만, 화면마다 한 번 더 막는다(클라이언트 이동 시 레이아웃은 다시 실행되지 않는다).
  await requireVerifiedAdminPage();
  return <AdminDashboard />;
}
