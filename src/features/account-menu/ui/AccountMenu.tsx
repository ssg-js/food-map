"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { notifySessionChanged } from "@/shared/lib/session-change";

/** 머리글 오른쪽 계정 버튼과 펼침 메뉴: 계정 안내, 계정 보안, 이용 안내, 로그아웃 */
export function AccountMenu({
  username,
  children,
}: {
  username: string;
  /** 메뉴 맨 위에 넣을 내용(좁은 화면의 관리자 전환 토글) */
  children?: ReactNode;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();

  // 열려 있을 때만 바깥 누르기와 Esc로 닫는다.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function logout() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("로그아웃을 완료하지 못했어요.");
      client.clear();
      notifySessionChanged();
      window.location.replace("/login");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="account-menu" ref={root} data-open={open}>
      <button
        type="button"
        className="account-menu-button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`계정 메뉴 · ${username}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="account-avatar" aria-hidden>
          {username.slice(0, 1).toUpperCase()}
        </span>
        <span className="account-menu-name">{username}</span>
      </button>
      <div
        id={panelId}
        className="account-menu-panel"
        hidden={!open}
        onClick={(event) => {
          // 메뉴 안의 링크를 누르면 이동과 함께 닫는다.
          if ((event.target as HTMLElement).closest("a")) setOpen(false);
        }}
      >
        <div className="account-menu-profile">
          <span className="account-avatar" aria-hidden>
            {username.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <strong>{username}</strong>
            <small>로그인 아이디는 나만 볼 수 있어요.</small>
          </div>
        </div>
        {children && <div className="account-menu-mode">{children}</div>}
        <a href="/profile">내 프로필·팔로잉</a>
        <a href="/account/security">계정 보안·비밀번호 변경</a>
        <a href="/terms">이용·데이터 안내</a>
        <button type="button" className="account-menu-logout" onClick={logout}>
          로그아웃
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
