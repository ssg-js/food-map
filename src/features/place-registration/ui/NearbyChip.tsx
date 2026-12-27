"use client";

/** 서버가 "모든 음식점"으로 읽는 일반어(store-search.ts의 GENERIC_TERMS). 범위 안 음식점을 지도 중심에서 가까운 순으로 준다. */
export const NEARBY_QUERY = "음식점";

/** 검색어 없이 지금 지도 안의 음식점을 바로 찾는 칩. 다시 누르면 결과를 지운다. */
export function NearbyChip({
  active,
  disabled,
  onToggle,
}: {
  active: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`map-chip${active ? " is-selected" : ""}`}
      aria-pressed={active}
      disabled={disabled}
      onClick={onToggle}
    >
      주변 음식점
    </button>
  );
}
