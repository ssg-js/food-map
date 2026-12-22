"use client";
import { useEffect } from "react";

/**
 * 화면 전체 확대·축소 막기. docs/troubleshooting/2026-12-22-disable-page-zoom.md
 * iOS Safari는 접근성 때문에 viewport의 user-scalable=no를 무시하므로,
 * 두 손가락 확대 제스처(gesturestart/gesturechange)의 기본 동작을 직접 막는다.
 * 지도는 touch 이벤트로 자체 확대하므로 영향을 받지 않는다.
 */
const GESTURE_EVENTS = ["gesturestart", "gesturechange", "gestureend"] as const;

function preventPageZoom(event: Event) {
  event.preventDefault();
}

export function PageZoomLock() {
  useEffect(() => {
    for (const name of GESTURE_EVENTS) {
      document.addEventListener(name, preventPageZoom, { passive: false });
    }
    return () => {
      for (const name of GESTURE_EVENTS) {
        document.removeEventListener(name, preventPageZoom);
      }
    };
  }, []);
  return null;
}
