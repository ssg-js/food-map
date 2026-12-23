"use client";
import { Icon } from "@/shared/ui/icon";

export const SEARCH_PLACEHOLDER = "동네·역, 가게 이름, 메뉴";

/**
 * 지도 위에 떠 있는 검색창. 실제 입력은 누르면 열리는 검색 페이지에서 한다.
 * 검색한 뒤에는 검색어를 보여주고, ✕로 검색 결과를 지울 수 있다.
 */
export function MapSearchBar({
  query,
  onOpen,
  onClear,
}: {
  /** 지금 지도에 보이는 결과의 검색어. 없으면 안내 문구를 보여준다. */
  query: string;
  onOpen: () => void;
  onClear: () => void;
}) {
  return (
    <div className="map-search-bar">
      <button
        type="button"
        className="map-search-open"
        onClick={onOpen}
        aria-label={query ? `검색어 ${query} · 검색 열기` : "장소 검색 열기"}
        aria-haspopup="dialog"
      >
        <Icon name="search" width={20} height={20} />
        <span className={query ? "map-search-query" : "map-search-placeholder"}>
          {query || SEARCH_PLACEHOLDER}
        </span>
      </button>
      {query && (
        <button
          type="button"
          className="map-search-clear"
          onClick={onClear}
          aria-label="검색 결과 지우기"
        >
          <Icon name="close" width={18} height={18} />
        </button>
      )}
    </div>
  );
}
