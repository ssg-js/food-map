import { PublicProfileView } from "@/features/user-profile";
import { requirePageUser } from "@/shared/lib/personal-access";
import { CatalogShell } from "@/shared/ui/CatalogShell";
import { ServiceHeaderActions } from "@/widgets/service-header";
export const metadata = {
  title: "공개 프로필 · 맛집지도",
  robots: { index: false, follow: false },
};
export default async function UserPage({
  params,
}: {
  params: Promise<{ nickname: string }>;
}) {
  const user = await requirePageUser();
  // 페이지의 params는 URL 인코딩된 값으로 온다(한글 닉네임).
  const nickname = decodeURIComponent((await params).nickname);
  return (
    <CatalogShell
      title={`${nickname}님의 맛집`}
      headerActions={
        <ServiceHeaderActions
          username={user.username ?? user.name}
          role={user.role}
        />
      }
    >
      <PublicProfileView
        key={`${user.id}-${nickname}`}
        ownerId={user.id}
        nickname={nickname}
      />
    </CatalogShell>
  );
}
