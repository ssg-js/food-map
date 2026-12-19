"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ADMIN_TABS = [
  { href: "/admin/api-usage", label: "API 사용량" },
  { href: "/admin/devices", label: "어드민 기기" },
] as const;

/** 기기 확인을 마친 관리자 화면의 메뉴 */
export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav className="admin-tabs" aria-label="관리자 메뉴">
      {ADMIN_TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={pathname === tab.href ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
