"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** 커서가 핀에서 목록으로 옮겨 갈 시간 */
const CLOSE_DELAY_MS = 220;

/**
 * 겹친 핀의 목록을 여닫는다. 커서를 대면 열리고 떠나면 닫힌다.
 * 누르면(모바일 탭 포함) 고정되어, 지도를 움직이거나 닫기·Esc를 누를 때까지 남는다.
 */
export function usePinPopup() {
  const [openId, setOpenId] = useState<string | null>(null);
  const pinned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keep = useCallback(() => clearTimeout(timer.current), []);
  const close = useCallback(() => {
    clearTimeout(timer.current);
    pinned.current = false;
    setOpenId(null);
  }, []);
  const hover = useCallback((id: string) => {
    if (pinned.current) return;
    clearTimeout(timer.current);
    setOpenId(id);
  }, []);
  const pin = useCallback((id: string) => {
    clearTimeout(timer.current);
    pinned.current = true;
    setOpenId(id);
  }, []);
  const leave = useCallback(() => {
    if (pinned.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpenId(null), CLOSE_DELAY_MS);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId, close]);
  return { openId, hover, pin, leave, keep, close };
}
