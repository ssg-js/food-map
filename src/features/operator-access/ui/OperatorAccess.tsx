"use client";
import { notifySessionChanged } from "@/shared/lib/session-change";
import {
  ADMIN_ENTRY_PATH,
  OPERATOR_ACCOUNT_BADGE,
  isOperatorRole,
  personalQueryKeys,
} from "@food-map/registration";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
export function OperatorAccess({ ownerId }: { ownerId: string }) {
  const c = useQueryClient(),
    [error, setError] = useState("");
  const q = useQuery({
    queryKey: personalQueryKeys.session(ownerId),
    queryFn: async () => {
      const r = await fetch("/api/auth/session", { cache: "no-store" });
      return r.json();
    },
    retry: false,
  });
  const operator = isOperatorRole(q.data?.user?.role);
  return (
    <section className="catalog-access">
      {operator && (
        <span className="operator-badge">{OPERATOR_ACCOUNT_BADGE}</span>
      )}
      <span>{q.data?.user?.username} · 내 계정의 맛집만 표시돼요.</span>
      {/* 표시는 안내일 뿐이다. 어드민은 서버가 운영자 여부와 패스키 확인을 다시 검사한다. */}
      {operator && (
        <a className="operator-admin-link" href={ADMIN_ENTRY_PATH}>
          관리자 페이지
        </a>
      )}
      <a href="/account/security">계정 보안·비밀번호 변경</a>
      <a href="/terms">이용·데이터 안내</a>
      <button
        className="text-button"
        onClick={async () => {
          try {
            const r = await fetch("/api/auth/logout", { method: "POST" });
            if (!r.ok) throw new Error("로그아웃을 완료하지 못했어요.");
            c.clear();
            notifySessionChanged();
            window.location.replace("/login");
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        로그아웃
      </button>
      {error && <span role="alert">{error}</span>}
    </section>
  );
}
