import { isOperatorRole } from "@food-map/registration";
import { AccountMenu } from "@/features/account-menu";
import { ModeSwitch } from "@/features/operator-access";

/**
 * 서비스 화면 머리글 오른쪽: 관리자 계정이면 서비스/관리자 전환 토글, 그리고 계정 메뉴.
 * 넓은 화면은 토글을 머리글에, 좁은 화면은 계정 메뉴 안에 둔다(CSS로 하나만 보인다).
 */
export function ServiceHeaderActions({
  username,
  role,
  children,
}: {
  username: string;
  role: string;
  children?: React.ReactNode;
}) {
  const operator = isOperatorRole(role);
  return (
    <div className="header-actions">
      {children}
      {operator && <ModeSwitch mode="service" className="mode-switch-header" />}
      <AccountMenu username={username}>
        {operator && <ModeSwitch mode="service" />}
      </AccountMenu>
    </div>
  );
}
