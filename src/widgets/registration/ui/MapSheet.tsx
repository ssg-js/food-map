"use client";
import type { ReactNode } from "react";
import { Icon } from "@/shared/ui/icon";
import { useSheetDrag } from "../hooks/useSheetDrag";

/**
 * 지도 위에 겹치는 결과 시트. 모바일은 아래에서 올라오고, 데스크톱은 검색창 아래 왼쪽에 뜬다.
 * 모바일은 손잡이·제목 줄을 아래로 끌면 접히고 위로 끌면 펼쳐진다. 데스크톱은 손잡이를 눌러 접는다.
 */
export function MapSheet({
  title,
  onClose,
  closeLabel,
  children,
}: {
  /** 시트 제목. 장소 카드처럼 내용에 제목이 있으면 비운다. */
  title?: ReactNode;
  /** 있으면 ✕ 버튼으로 시트 내용을 닫는다(검색 결과 지우기 등). */
  onClose?: () => void;
  closeLabel?: string;
  children: ReactNode;
}) {
  const {
    collapsed,
    dragging,
    dragOffset,
    sheetRef,
    onGripClick,
    dragHandlers,
  } = useSheetDrag();
  const className = [
    "map-sheet",
    collapsed && "is-collapsed",
    dragging && "is-dragging",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <section
      ref={sheetRef}
      data-map-overlay
      className={className}
      style={
        dragOffset === null
          ? undefined
          : { transform: `translateY(${dragOffset}px)` }
      }
      aria-label="지도 결과"
      id="registration"
    >
      <div className="map-sheet-drag" {...dragHandlers}>
        <button
          type="button"
          className="map-sheet-grip"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "목록 펼치기" : "목록 접기"}
          onClick={onGripClick}
        >
          <span className="map-sheet-handle" aria-hidden="true" />
        </button>
        {(title || onClose) && (
          <div className="map-sheet-head">
            {title && <h2 className="map-sheet-title">{title}</h2>}
            {onClose && (
              <button
                type="button"
                className="map-sheet-close"
                onClick={onClose}
                aria-label={closeLabel ?? "닫기"}
              >
                <Icon name="close" width={18} height={18} />
              </button>
            )}
          </div>
        )}
      </div>
      {/* 모바일은 접혀도 시트 높이를 유지한 채 아래로 내려가므로, 숨기지 않고 비활성(inert)만 한다. */}
      <div className="map-sheet-body" inert={collapsed}>
        {children}
      </div>
    </section>
  );
}
