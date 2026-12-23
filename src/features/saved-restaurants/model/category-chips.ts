import type { Category } from "@food-map/registration";

/** 지도 필터에 쓰는 카테고리 그룹. 키는 목록 API의 쿼리 이름과 같다. */
export type FilterGroup = "purpose" | "food" | "dish";
export type SavedFilters = Record<FilterGroup, string[]>;

const GROUP_BY_KIND: Partial<Record<Category["kind"], FilterGroup>> = {
  PURPOSE: "purpose",
  FOOD: "food",
  DISH: "dish",
};

/** 지도 위 칩으로 보여줄 카테고리: 분류 전(이전 카테고리)은 거를 수 없으므로 뺀다. */
export function chipCategories(categories: readonly Category[]): Category[] {
  return categories.filter((c) => GROUP_BY_KIND[c.kind] !== undefined);
}

/**
 * 칩 순서: 고른 칩을 고른 순서대로 맨 앞에 두고, 나머지는 원래 순서를 지킨다.
 * 고른 id 중 지금 없는 카테고리(삭제됨)는 건너뛴다.
 */
export function orderCategoryChips(
  categories: readonly Category[],
  selectedIds: readonly string[],
): Category[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const selected = selectedIds.flatMap((id) => {
    const c = byId.get(id);
    return c ? [c] : [];
  });
  return [
    ...selected,
    ...categories.filter((c) => !selectedIds.includes(c.id)),
  ];
}

/** 고른 칩을 켜고 끈다. 새로 고른 칩은 맨 앞에 온다. */
export function toggleChip(
  selectedIds: readonly string[],
  id: string,
): string[] {
  return selectedIds.includes(id)
    ? selectedIds.filter((x) => x !== id)
    : [id, ...selectedIds];
}

/**
 * 고른 칩을 목록 API의 그룹별 필터로 바꾼다.
 * 서버는 같은 그룹 안은 OR, 그룹 사이는 AND로 거른다(예: 가볼 곳 + 중식 = 가볼 곳 중 중식).
 */
export function filtersFromChips(
  categories: readonly Category[],
  selectedIds: readonly string[],
): SavedFilters {
  const filters: SavedFilters = { purpose: [], food: [], dish: [] };
  const byId = new Map(categories.map((c) => [c.id, c]));
  for (const id of selectedIds) {
    const c = byId.get(id);
    const group = c && GROUP_BY_KIND[c.kind];
    if (group) filters[group].push(id);
  }
  return filters;
}
