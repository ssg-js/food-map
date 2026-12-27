import { isOperatorRole } from "@food-map/registration";
import { InstallAppButton } from "@/features/pwa";
import { requirePageUser } from "@/shared/lib/personal-access";
import { RegistrationScreen } from "@/widgets/registration/ui/registration-screen";
import { ServiceHeaderActions } from "@/widgets/service-header";
export default async function MapPage() {
  const user = await requirePageUser();
  return (
    <RegistrationScreen
      ownerId={user.id}
      operator={isOperatorRole(user.role)}
      headerActions={
        <ServiceHeaderActions
          username={user.username ?? user.name}
          role={user.role}
        >
          <InstallAppButton />
        </ServiceHeaderActions>
      }
    />
  );
}
