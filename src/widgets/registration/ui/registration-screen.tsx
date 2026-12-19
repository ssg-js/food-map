import type { ReactNode } from "react";
import { RegistrationWorkspace } from "./RegistrationWorkspace";
import { AppHeader } from "@/shared/ui/AppHeader";
export function RegistrationScreen({
  ownerId,
  headerActions,
}: {
  ownerId: string;
  headerActions?: ReactNode;
}) {
  return (
    <div className="food-map-app">
      <a href="#registration" className="skip-link">
        맛집 등록으로 건너뛰기
      </a>
      <AppHeader active="map" actions={headerActions} />
      <RegistrationWorkspace
        key={ownerId}
        ownerId={ownerId}
        mode={process.env.EXTERNAL_API_MODE === "live" ? "live" : "mock"}
        mapKey={process.env.NEXT_PUBLIC_NAVER_MAP_KEY_ID || ""}
      />
    </div>
  );
}
