import { notFound } from "next/navigation";
import { SignupForm } from "@/features/account-signup";
import { signupSettings } from "@/shared/lib/signup-policy";
export const dynamic = "force-dynamic";
export const metadata = { title: "회원가입 · 맛집 지도" };
export default function Signup() {
  if (!signupSettings().enabled) notFound();
  return <SignupForm />;
}
