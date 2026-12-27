import type { ReactNode } from "react";
import { AppHeader, type ServiceSection } from "@/shared/ui/AppHeader";
import { ServicePolicyLinks } from "@/shared/ui/ServicePolicyLinks";
export function CatalogShell({
  title,
  section,
  headerActions,
  children,
}: {
  title: string;
  /** 머리글 메뉴에 없는 화면(프로필 등)은 비운다. */
  section?: ServiceSection;
  headerActions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="catalog-app">
      <AppHeader active={section} actions={headerActions} />
      <main className="catalog-main">
        <h1>{title}</h1>
        {children}
      </main>
      <footer className="catalog-policy-footer">
        <ServicePolicyLinks />
      </footer>
    </div>
  );
}
