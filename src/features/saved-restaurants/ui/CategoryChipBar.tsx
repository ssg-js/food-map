"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import type { SavedOnMap } from "../hooks/useSavedOnMap";

/**
 * 지도 검색창 바로 아래의 카테고리 칩 줄. 내가 만든 카테고리를 한 줄로 보여주고 옆으로 넘겨 본다.
 * 여러 개 고를 수 있고, 고른 칩은 맨 앞으로 옮긴다. 고르면 지도에 그 카테고리의 저장 맛집이 나온다.
 */
export function CategoryChipBar({
  saved,
  onToggle = saved.toggle,
  leading,
}: {
  saved: SavedOnMap;
  /** 칩을 눌렀을 때. 화면이 검색 결과 지우기 같은 일을 함께 하려면 넘긴다. */
  onToggle?: (id: string) => void;
  /** 카테고리보다 앞에 두는 칩(주변 음식점). 카테고리를 불러오기 전에도 보인다. */
  leading?: ReactNode;
}) {
  if (saved.categoriesStatus !== "success")
    return leading ? <div className="map-chip-bar">{leading}</div> : null;
  if (!saved.chips.length)
    return (
      <div className="map-chip-bar" role="group" aria-label="내 카테고리">
        {leading}
        <Link href="/categories" className="map-chip map-chip-link">
          + 카테고리 만들기
        </Link>
      </div>
    );
  return (
    <div className="map-chip-bar" role="group" aria-label="내 카테고리">
      {leading}
      {saved.active && (
        <button
          type="button"
          className="map-chip map-chip-clear"
          onClick={saved.clear}
          aria-label={`카테고리 ${saved.selectedIds.length}개 선택 해제`}
        >
          ✕
        </button>
      )}
      {saved.chips.map((c) => {
        const on = saved.selectedIds.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            className={`map-chip${on ? " is-selected" : ""}`}
            aria-pressed={on}
            onClick={() => onToggle(c.id)}
          >
            {c.name}
          </button>
        );
      })}
      <Link href="/categories" className="map-chip map-chip-link">
        편집
      </Link>
    </div>
  );
}
