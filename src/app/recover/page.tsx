import { AccountSecurityForm } from "@/features/account-security";
export const metadata = {
  title: "계정 찾기 · 맛집지도",
  robots: { index: false, follow: false },
};
export default function Recover() {
  return <AccountSecurityForm recover />;
}
