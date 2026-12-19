import { AdminPasskeyList } from "@/features/admin-passkeys";
import { requireVerifiedAdminPage } from "@/shared/lib/admin-access";
export const metadata = {
  title: "어드민 기기 · 맛집지도",
  robots: { index: false, follow: false },
};
export default async function AdminDevicesPage() {
  // 레이아웃도 확인하지만, 화면마다 한 번 더 막는다(클라이언트 이동 시 레이아웃은 다시 실행되지 않는다).
  await requireVerifiedAdminPage();
  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">보안</p>
          <h1>어드민 기기</h1>
          <p>관리자 화면에 들어갈 때 확인하는 기기예요.</p>
        </div>
      </header>
      <AdminPasskeyList />
    </>
  );
}
