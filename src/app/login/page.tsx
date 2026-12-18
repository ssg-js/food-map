import { AccountForm } from "@/features/account-access";
import { signupSettings } from "@/shared/lib/signup-policy";
import { SIGNUP_PATH } from "@food-map/registration";
export const dynamic = "force-dynamic";
export const metadata = { title: "로그인 · 맛집 지도" };
export default function Login() {
  return (
    <AccountForm signupHref={signupSettings().enabled ? SIGNUP_PATH : undefined} />
  );
}
