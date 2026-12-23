"use client";
import { useRef, useState, type MouseEvent, type PointerEvent } from "react";
import {
  SHEET_DRAG_START_DISTANCE,
  settleSheetCollapsed,
  sheetDragOffset,
} from "../model/sheet-drag";

/** globals.css의 모바일 화면 기준과 같다. 이 폭 이하에서만 시트를 끌어 접고 펼친다. */
const MOBILE_SHEET_QUERY = "(max-width: 700px)";
/** 손을 멈춘 뒤 이만큼(ms) 지나 떼면 튕긴 것으로 보지 않는다. */
const FLICK_IDLE_MS = 80;

type Drag = {
  pointerId: number;
  startY: number;
  lastY: number;
  lastTime: number;
  velocityY: number;
  travel: number;
  moving: boolean;
};

function isMobileSheet() {
  return window.matchMedia(MOBILE_SHEET_QUERY).matches;
}

/** 접혔을 때 보이는 높이(손잡이 + 제목)를 빼고, 펼침~접힘 사이 거리를 잰다. */
function measureTravel(sheet: HTMLElement) {
  const peek =
    parseFloat(getComputedStyle(sheet).getPropertyValue("--sheet-peek")) || 0;
  return Math.max(sheet.offsetHeight - peek, 0);
}

/**
 * 결과 시트 접기·펼치기.
 * - 모바일: 손잡이·제목 줄을 아래로 끌면 접히고 위로 끌면 펼쳐진다. 손가락을 따라 움직인다.
 * - 데스크톱과 키보드: 손잡이 버튼을 눌러 접고 편다.
 */
export function useSheetDrag() {
  const [collapsed, setCollapsed] = useState(false);
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const drag = useRef<Drag | null>(null);

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    const sheet = sheetRef.current;
    if (!sheet || !event.isPrimary || event.button !== 0) return;
    if (!isMobileSheet()) return;
    // 닫기(✕) 같은 다른 버튼은 끌기를 시작하지 않는다.
    const button = (event.target as Element).closest("button");
    if (button && !button.classList.contains("map-sheet-grip")) return;
    drag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: event.timeStamp,
      velocityY: 0,
      travel: measureTravel(sheet),
      moving: false,
    };
    // 손가락이 손잡이 밖으로 바로 나가도(접힌 시트를 위로 끌 때) 계속 따라가도록 누르는 순간 잡는다.
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const deltaY = event.clientY - current.startY;
    if (!current.moving) {
      if (Math.abs(deltaY) < SHEET_DRAG_START_DISTANCE) return;
      current.moving = true;
    }
    const elapsed = event.timeStamp - current.lastTime;
    if (elapsed > 0) {
      current.velocityY = (event.clientY - current.lastY) / elapsed;
    }
    current.lastY = event.clientY;
    current.lastTime = event.timeStamp;
    setDragOffset(sheetDragOffset(collapsed, deltaY, current.travel));
  }

  function onPointerEnd(event: PointerEvent<HTMLElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!current.moving) return;
    const idle = event.timeStamp - current.lastTime > FLICK_IDLE_MS;
    setCollapsed(
      settleSheetCollapsed({
        collapsed,
        deltaY: current.lastY - current.startY,
        velocityY: idle ? 0 : current.velocityY,
        travel: current.travel,
      }),
    );
    setDragOffset(null);
  }

  function onGripClick(event: MouseEvent<HTMLButtonElement>) {
    // 모바일 터치는 끌기로만 접고 편다. 키보드(detail 0)와 데스크톱은 눌러서 접고 편다.
    if (event.detail !== 0 && isMobileSheet()) return;
    setCollapsed((value) => !value);
  }

  return {
    collapsed,
    dragging: dragOffset !== null,
    dragOffset,
    sheetRef,
    onGripClick,
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
    },
  };
}
