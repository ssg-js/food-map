"use client";
import Link from "next/link";
import { useState } from "react";
import { ADMIN_ENTRY_PATH } from "@food-map/registration";

export type ScreenMode = "service" | "admin";
const SERVICE_ENTRY_PATH = "/map";

/**
 * 관리자 계정만 보는 서비스/관리자 화면 전환 토글.
 * 표시 여부는 서버가 세션의 role로 정한다. 어드민은 서버가 운영자 여부와 기기 확인을 다시 검사한다.
 */
export function ModeSwitch({
  mode,
  className = "",
}: {
  mode: ScreenMode;
  className?: string;
}) {
  // 누른 즉시 표시를 옮겨, 페이지가 바뀌는 동안에도 토글이 움직이는 것처럼 보이게 한다.
  const [target, setTarget] = useState<ScreenMode>(mode);
  return (
    <nav
      className={`mode-switch ${className}`.trim()}
      aria-label="서비스와 관리자 화면 전환"
      data-mode={target}
    >
      <span className="mode-switch-thumb" aria-hidden />
      <Link
        href={SERVICE_ENTRY_PATH}
        aria-current={mode === "service" ? "page" : undefined}
        onClick={() => setTarget("service")}
      >
        서비스
      </Link>
      <Link
        href={ADMIN_ENTRY_PATH}
        prefetch={false}
        aria-current={mode === "admin" ? "page" : undefined}
        onClick={() => setTarget("admin")}
      >
        관리자
      </Link>
    </nav>
  );
}
