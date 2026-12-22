"use client";
import { useEffect, useState, type ReactNode } from "react";

/** 지도가 멈춘 뒤 안내를 보여 주는 시간 */
export const MAP_TOAST_VISIBLE_MS = 2200;
/** 사라질 때 흐려지는 시간(CSS `.map-toast` 전환과 같다) */
export const MAP_TOAST_FADE_MS = 400;

/**
 * 지도 위 위치 안내. 내용만큼만 작게 위쪽 가운데 띄우고,
 * 지도가 멈추면(settleKey가 바뀌면) 잠깐 뒤 흐려지며 사라진다.
 * hold가 참이면(위치 확인 중) 사라지지 않고 기다린다.
 */
export function MapToast({
  message,
  settleKey,
  hold = false,
  action,
}: {
  message: string;
  /** 지도 범위가 확정될 때마다 바뀌는 값. 바뀌면 사라질 시간을 다시 잰다. */
  settleKey: number;
  hold?: boolean;
  action?: ReactNode;
}) {
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState({ message, settleKey });
  // 새 안내가 오거나 지도가 다시 멈추면 다시 보인다.
  if (shown.message !== message || shown.settleKey !== settleKey) {
    setShown({ message, settleKey });
    if (shown.message !== message) setHidden(false);
  }
  useEffect(() => {
    if (!message || hold || hidden) return;
    const timer = setTimeout(() => setHidden(true), MAP_TOAST_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message, settleKey, hold, hidden]);
  if (!message) return null;
  return (
    <div
      className={`map-toast${hidden ? " is-hidden" : ""}`}
      aria-hidden={hidden || undefined}
    >
      <p role="status" title={message}>
        {message}
      </p>
      {!hidden && action}
    </div>
  );
}
