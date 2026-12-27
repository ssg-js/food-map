import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/shared/ui/icon";

export type ServiceSection = "map" | "saved" | "categories";
const SECTIONS: { id: ServiceSection; href: string; label: string }[] = [
  { id: "map", href: "/map", label: "지도" },
  { id: "saved", href: "/saved", label: "저장한 맛집" },
  { id: "categories", href: "/categories", label: "카테고리 관리" },
];

/** 서비스 화면 공통 머리글: 로고, 서비스 메뉴, 오른쪽 동작(계정 메뉴 등) */
export function AppHeader({
  active,
  actions,
}: {
  active?: ServiceSection;
  actions?: ReactNode;
}) {
  return (
    <header className="app-header">
      <Link href="/map" className="brand" aria-label="맛집지도 홈">
        <span className="brand-symbol">
          <Icon name="pin" width={25} height={25} />
        </span>
        <span className="brand-name">맛집지도</span>
      </Link>
      <nav className="catalog-nav" aria-label="서비스 메뉴">
        {SECTIONS.map((section) => (
          <Link
            key={section.id}
            href={section.href}
            aria-current={active === section.id ? "page" : undefined}
          >
            {section.label}
          </Link>
        ))}
      </nav>
      {actions}
    </header>
  );
}
