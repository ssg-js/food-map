import { requirePageUser } from "@/shared/lib/personal-access";
import { CategoryManager } from "@/features/category-management";
import { ServiceHeaderActions } from "@/widgets/service-header";
export const metadata = { title: "카테고리 관리 · 맛집지도" };
export default async function CategoriesPage() {
  const user = await requirePageUser();
  return (
    <CategoryManager
      key={user.id}
      ownerId={user.id}
      headerActions={
        <ServiceHeaderActions
          username={user.username ?? user.name}
          role={user.role}
        />
      }
    />
  );
}
