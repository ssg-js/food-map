"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  registerAdminPasskey,
  verifyAdminPasskey,
} from "../api/admin-passkey-api";

/**
 * 어드민 진입 전 기기 확인 화면.
 * - 등록된 기기가 있으면 그 기기로 확인(Face ID·지문·기기 암호)
 * - 없으면 복구 키로 첫 기기를 등록(등록하면서 확인도 끝난다)
 */
export function AdminVerify({
  hasPasskeys,
  next,
}: {
  hasPasskeys: boolean;
  next: string;
}) {
  const router = useRouter();
  const [recoveryKey, setRecoveryKey] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      router.replace(next);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "기기 확인에 실패했어요.");
      setBusy(false);
    }
  }

  return (
    <main className="account-page">
      <section className="account-card">
        <h1>어드민 기기 확인</h1>
        {hasPasskeys ? (
          <>
            <p>
              운영자 계정은 등록된 기기로 한 번 더 확인해요. 확인하면 10분 동안
              어드민을 쓸 수 있어요.
            </p>
            <button
              className="button button-primary"
              disabled={busy}
              onClick={() => void run(verifyAdminPasskey)}
            >
              {busy ? "확인 중…" : "등록된 기기로 확인"}
            </button>
          </>
        ) : (
          <>
            <p>
              아직 등록된 기기가 없어요. 복구 키를 입력하고 이 기기를
              등록하세요. 비밀번호만으로는 기기를 등록할 수 없어요.
            </p>
            <form
              style={{ display: "grid", gap: 16 }}
              onSubmit={(e) => {
                e.preventDefault();
                void run(() => registerAdminPasskey({ recoveryKey, name }));
              }}
            >
              <label>
                복구 키
                <input
                  type="password"
                  autoComplete="off"
                  value={recoveryKey}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  required
                  maxLength={200}
                />
              </label>
              <label>
                기기 이름
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 내 맥북"
                  maxLength={30}
                />
              </label>
              <button
                className="button button-primary"
                disabled={busy || !recoveryKey.trim()}
              >
                {busy ? "등록 중…" : "이 기기 등록"}
              </button>
            </form>
            <p className="field-help">
              복구 키가 없으면 <a href="/account/security">계정 보안</a>에서
              먼저 발급하세요.
            </p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
