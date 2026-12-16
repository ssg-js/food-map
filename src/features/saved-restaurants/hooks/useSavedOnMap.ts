"use client";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
const CATEGORY_STALE_TIME_MS = 5 * 60_000;
const EMPTY_FILTERS: SavedFilters = { purpose: [], food: [], dish: [] };

export interface SavedPlace {
  restaurant: Restaurant;
  /** 저장할 때 남긴 가게 정보. 공공데이터 전환 전 Google 행은 null */
  place: Place | null;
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

/** 검색어 최대 길이. 서버(listCatalog)도 같은 길이로 자른다. */
export const SAVED_SEARCH_MAX_LENGTH = 100;

/** 내 맛집 검색어를 정리한다. 공백만 있으면 검색하지 않는다. */
export function normalizeSavedSearch(input: string): string {
  return input.trim().slice(0, SAVED_SEARCH_MAX_LENGTH);
}

export function activeFilterCount(filters: SavedFilters): number {
  return filters.purpose.length + filters.food.length + filters.dish.length;
}

/**
 * 지도 화면의 "내 맛집" 탭 상태.
 * 카테고리 필터와 검색어(가게·카테고리 이름)로 저장한 맛집 한 페이지(12곳)를 불러온다. 가게 정보와 좌표는 저장된 값을 쓴다.
 */
export function useSavedOnMap(ownerId: string, enabled: boolean) {
  const [filters, setFilters] = useState<SavedFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  /** 제출한 검색어. 입력 중인 글자는 화면이 들고 있고, 제출할 때만 요청한다. */
  const [search, setSearch] = useState("");
  const query: CatalogFilters = {
    ...filters,
    page,
    ...(search ? { q: search } : {}),
  };
  const list = useQuery({
    queryKey: personalQueryKeys.catalogList(ownerId, query),
    queryFn: () => api.list(query),
    enabled,
    retry: false,
    placeholderData: (previous) => previous,
  });
  // 필터 칩에 쓸 카테고리. 장소 카드와 같은 query key라 캐시를 함께 쓰고, 탭을 열 때만 불러온다.
  const categories = useQuery({
    queryKey: personalQueryKeys.categories(ownerId),
    queryFn: api.categories,
    enabled,
    retry: false,
    staleTime: CATEGORY_STALE_TIME_MS,
  });
  // 가게 정보는 저장할 때 DB에 남겨 두었으므로 외부 API를 부르지 않는다.
  // 지도는 핀 배열이 바뀔 때 카메라를 맞추므로, 응답이 같으면 같은 배열을 유지한다.
  const saved: SavedPlace[] = useMemo(
    () =>
      (list.data?.items ?? []).map((restaurant) => ({
        restaurant,
        place: restaurant.place,
      })),
    [list.data],
  );
  const places = useMemo(
    () => saved.flatMap((s) => (s.place?.location ? [s.place] : [])),
    [saved],
  );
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
    search,
    submitSearch(input: string) {
      setSearch(normalizeSavedSearch(input));
      setPage(1);
    },
    activeCount: activeFilterCount(filters),
    categories: categories.data,
    list,
    saved,
    /** 지도에 핀으로 표시할 수 있는 장소(좌표가 있는 저장 가게) */
    places,
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    setPage,
  };
}
export type SavedOnMap = ReturnType<typeof useSavedOnMap>;
