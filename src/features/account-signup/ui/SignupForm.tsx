"use client";
import { ServicePolicyLinks } from "@/shared/ui/ServicePolicyLinks";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PUBLIC_SAVES_NOTICE,
  SIGNUP_RULES_HINT,
  createAccountApi,
  passwordConfirmationHint,
  passwordLengthHint,
  signupInputError,
} from "@food-map/registration";
import { useState } from "react";
import { PasswordField } from "./PasswordField";

const api = createAccountApi();

/** 공개 회원가입. 가입이 끝나면 같은 아이디·비밀번호로 바로 로그인한다. */
export function SignupForm() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    // 비밀번호 칸을 처음 누른 순간부터 길이 안내를 보여 준다.
    [passwordTouched, setPasswordTouched] = useState(false);
  return (
    <main className="account-page">
      <form
        className="account-card"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          const f = new FormData(e.currentTarget);
          const input = {
            username: String(f.get("username") ?? ""),
            password: String(f.get("password") ?? ""),
            passwordConfirmation: String(f.get("passwordConfirmation") ?? ""),
            acceptTerms: f.get("acceptTerms") === "on",
          };
          const problem = signupInputError(input);
          if (problem) return setError(problem);
          setBusy(true);
          try {
            await api.signup(input);
            const r = await fetch("/api/auth/login", {
              method: "POST",
              cache: "no-store",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                username: input.username.trim(),
                password: input.password,
              }),
            });
            // 가입은 됐지만 자동 로그인에 실패하면 로그인 화면에서 다시 시도하게 한다.
            window.location.replace(r.ok ? "/map" : "/login");
          } catch (e) {
            setError(e instanceof Error ? e.message : "연결을 확인해주세요.");
            setBusy(false);
          }
        }}
      >
        <p>나만의 맛집 지도</p>
        <h1>회원가입</h1>
        <label>
          아이디
          <input
            name="username"
            required
            minLength={3}
            maxLength={32}
            pattern="[a-zA-Z0-9_]+"
            autoComplete="username"
            autoCapitalize="none"
          />
        </label>
        <PasswordField
          name="password"
          label="비밀번호"
          value={password}
          onChange={setPassword}
          onFocus={() => setPasswordTouched(true)}
          hint={
            passwordTouched || password ? passwordLengthHint(password) : null
          }
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
        />
        <PasswordField
          name="passwordConfirmation"
          label="비밀번호 확인"
          value={confirmation}
          onChange={setConfirmation}
          hint={passwordConfirmationHint(password, confirmation)}
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
        />
        <p>{SIGNUP_RULES_HINT} 비밀번호를 잊으면 복구 키로만 찾을 수 있어요.</p>
        <p>{PUBLIC_SAVES_NOTICE}</p>
        <label className="account-check">
          <input name="acceptTerms" type="checkbox" />
          서비스 이용 안내와 데이터 처리 안내에 동의해요
        </label>
        {error && (
          <p id="signup-form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button button-primary" disabled={busy}>
          {busy ? "처리 중…" : "가입하기"}
        </button>
        <a href="/login">이미 계정이 있어요 · 로그인</a>
        <ServicePolicyLinks />
      </form>
    </main>
  );
}
