import { router } from "expo-router";
import { AccountTools } from "../features/account-security";
import { usePersonalAuth } from "../shared/session";
export default function Security() {
  const { clearSession } = usePersonalAuth();
  return (
    <AccountTools
      onClose={() => router.back()}
      onSignedOut={async () => {
        router.replace("/");
        await clearSession();
      }}
    />
  );
}
