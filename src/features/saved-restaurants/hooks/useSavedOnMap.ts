"use client";
import { useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  createCatalogApi,
  personalQueryKeys,
  type CatalogFilters,
  type Place,
  type Restaurant,
} from "@food-map/registration";

const api = createCatalogApi();

/** 지도 필터에 쓰는 카테고리 그룹. 키는 목록 API의 쿼리 이름과 같다. */
export type FilterGroup = "purpose" | "food" | "dish";
export type SavedFilters = Record<FilterGroup, string[]>;
const EMPTY_FILTERS: SavedFilters = { purpose: [], food: [], dish: [] };

export interface SavedPlace {
  restaurant: Restaurant;
  /** Google 장소 정보. 조회 전이거나 실패하면 null */
  place: Place | null;
  isError: boolean;
}

/** 같은 그룹 안의 카테고리를 켜고 끈다. 그룹 사이 조건(AND)과 그룹 안 조건(OR)은 서버가 처리한다. */
export function toggleFilter(
  filters: SavedFilters,
  group: FilterGroup,
  id: string,
): SavedFilters {
  const ids = filters[group];
  return {
    ...filters,
    [group]: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
  };
}

export function activeFilterCount(filters: SavedFilters): number {
  return filters.purpose.length + filters.food.length + filters.dish.length;
}

/**
 * 지도 화면의 "내 맛집" 탭 상태.
 * 카테고리 필터로 저장한 맛집 한 페이지(12곳)를 불러오고, 지도 핀에 필요한 장소 정보를 장소별로 조회한다.
 * 장소 정보는 Place ID만 저장하는 정책에 따라 화면에 있는 동안만 메모리에 둔다(gcTime 0).
 */
export function useSavedOnMap(ownerId: string, enabled: boolean) {
  const [filters, setFilters] = useState<SavedFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const query: CatalogFilters = { ...filters, page };
  const list = useQuery({
    queryKey: personalQueryKeys.catalogList(ownerId, query),
    queryFn: () => api.list(query),
    enabled,
    retry: false,
    placeholderData: (previous) => previous,
  });
  const items = list.data?.items ?? [];
  const details = useQueries({
    queries: items.map((restaurant) => ({
      queryKey: personalQueryKeys.place(ownerId, restaurant.googlePlaceId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.details(restaurant.googlePlaceId, signal),
      enabled,
      retry: false,
      staleTime: Infinity,
      gcTime: 0,
    })),
  });
  const saved: SavedPlace[] = items.map((restaurant, i) => ({
    restaurant,
    place: details[i]?.data ?? null,
    isError: details[i]?.isError ?? false,
  }));
  const total = list.data?.total ?? 0;
  const pageSize = list.data?.pageSize ?? 12;
  return {
    filters,
    toggle(group: FilterGroup, id: string) {
      setFilters((f) => toggleFilter(f, group, id));
      setPage(1);
    },
    clear() {
      setFilters(EMPTY_FILTERS);
      setPage(1);
    },
    activeCount: activeFilterCount(filters),
    list,
    saved,
    /** 지도에 핀으로 표시할 수 있는 장소(정보 조회가 끝난 곳) */
    places: saved.flatMap((s) => (s.place ? [s.place] : [])),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    setPage,
  };
}
export type SavedOnMap = ReturnType<typeof useSavedOnMap>;
