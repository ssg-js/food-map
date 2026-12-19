import { requirePageUser } from "@/shared/lib/personal-access";
import { SavedRestaurants } from "@/features/saved-restaurants";
import { ServiceHeaderActions } from "@/widgets/service-header";
export const metadata = { title: "저장한 맛집 · 맛집지도" };
export default async function SavedPage() {
  const user = await requirePageUser();
  return (
    <SavedRestaurants
      key={user.id}
      ownerId={user.id}
      mode={process.env.EXTERNAL_API_MODE === "live" ? "live" : "mock"}
      mapKey={process.env.NEXT_PUBLIC_NAVER_MAP_KEY_ID ?? ""}
      headerActions={
        <ServiceHeaderActions
          username={user.username ?? user.name}
          role={user.role}
        />
      }
    />
  );
}
