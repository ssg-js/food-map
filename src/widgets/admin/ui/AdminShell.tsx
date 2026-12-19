import Link from "next/link";
import type { ReactNode } from "react";
import { AccountMenu } from "@/features/account-menu";
import { ModeSwitch } from "@/features/operator-access";
import { Icon } from "@/shared/ui/icon";

/** 관리자 화면 공통 틀: 머리글(로고·서비스/관리자 전환·계정 메뉴)과 본문 */
export function AdminShell({
  username,
  children,
}: {
  username: string;
  children: ReactNode;
}) {
  return (
    <div className="admin-shell">
      <header className="app-header admin-topbar">
        <Link href="/admin" className="brand" aria-label="관리자 홈">
          <span className="brand-symbol">
            <Icon name="pin" width={25} height={25} />
          </span>
          <span className="brand-name">맛집지도</span>
          <span className="admin-label">관리자</span>
        </Link>
        <div className="header-actions">
          <ModeSwitch mode="admin" className="mode-switch-header" />
          <AccountMenu username={username}>
            <ModeSwitch mode="admin" />
          </AccountMenu>
        </div>
      </header>
      <div className="admin-body">{children}</div>
    </div>
  );
}
