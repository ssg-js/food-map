import { MyProfileForm } from "@/features/user-profile";
import { requirePageUser } from "@/shared/lib/personal-access";
import { CatalogShell } from "@/shared/ui/CatalogShell";
import { ServiceHeaderActions } from "@/widgets/service-header";
export const metadata = { title: "내 프로필 · 맛집지도" };
export default async function ProfilePage() {
  const user = await requirePageUser();
  return (
    <CatalogShell
      title="내 프로필"
      headerActions={
        <ServiceHeaderActions
          username={user.username ?? user.name}
          role={user.role}
        />
      }
    >
      <MyProfileForm key={user.id} ownerId={user.id} />
    </CatalogShell>
  );
}
