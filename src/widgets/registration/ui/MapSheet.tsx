"use client";
import { useState, type ReactNode } from "react";
import { Icon } from "@/shared/ui/icon";

/**
 * 지도 위에 겹치는 결과 시트. 모바일은 아래에서 올라오고, 데스크톱은 검색창 아래 왼쪽에 뜬다.
 * 위쪽 손잡이를 누르면 접어서 지도를 넓게 볼 수 있다.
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
  const [collapsed, setCollapsed] = useState(false);
  return (
    <section
      className={`map-sheet${collapsed ? " is-collapsed" : ""}`}
      aria-label="지도 결과"
      id="registration"
    >
      <button
        type="button"
        className="map-sheet-grip"
        aria-expanded={!collapsed}
        aria-label={collapsed ? "목록 펼치기" : "목록 접기"}
        onClick={() => setCollapsed((c) => !c)}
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
      <div className="map-sheet-body" hidden={collapsed}>
        {children}
      </div>
    </section>
  );
}
