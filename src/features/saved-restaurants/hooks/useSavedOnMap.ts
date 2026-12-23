"use client";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  createCatalogApi,
  personalQueryKeys,
  type CatalogFilters,
  type MapViewport,
  type Place,
  type Restaurant,
} from "@food-map/registration";
import {
  chipCategories,
  filtersFromChips,
  orderCategoryChips,
  toggleChip,
} from "../model/category-chips";

const api = createCatalogApi();
const CATEGORY_STALE_TIME_MS = 5 * 60_000;

export interface SavedPlace {
  restaurant: Restaurant;
  /** 저장할 때 남긴 가게 정보. 공공데이터 전환 전 Google 행은 null */
  place: Place | null;
}

/**
 * 지도 위 카테고리 칩과 "내 맛집" 보기 상태.
 * 칩을 하나 이상 고르면 지금 지도 범위 안의 저장한 맛집(최대 100곳)을 불러와 핀과 목록으로 보여준다.
 * 가게 정보와 좌표는 저장할 때 남긴 값을 쓰므로 외부 API를 부르지 않는다.
 */
export function useSavedOnMap(ownerId: string, viewport: MapViewport | null) {
  /** 고른 칩 id. 앞에 있을수록 최근에 고른 칩이다. */
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // 칩에 쓸 카테고리. 장소 카드와 같은 query key라 캐시를 함께 쓴다.
  const categories = useQuery({
    queryKey: personalQueryKeys.categories(ownerId),
    queryFn: api.categories,
    retry: false,
    staleTime: CATEGORY_STALE_TIME_MS,
  });
  const chips = useMemo(
    () => chipCategories(categories.data ?? []),
    [categories.data],
  );
  const active = selectedIds.length > 0;
  const query: CatalogFilters = {
    ...filtersFromChips(chips, selectedIds),
    page: 1,
    ...(viewport ? { bounds: viewport } : {}),
  };
  const list = useQuery({
    queryKey: personalQueryKeys.catalogList(ownerId, query),
    queryFn: () => api.list(query),
    enabled: active && !!viewport,
    retry: false,
    // 지도를 옮기는 동안 앞의 핀을 유지해 깜빡이지 않게 한다.
    placeholderData: (previous) => previous,
  });
  // 지도는 핀 배열이 바뀔 때 다시 그리므로, 응답이 같으면 같은 배열을 유지한다.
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
  return {
    /** 칩 순서대로 정렬한 카테고리(고른 칩이 맨 앞) */
    chips: orderCategoryChips(chips, selectedIds),
    categoriesStatus: categories.status,
    selectedIds,
    /** 칩을 하나 이상 골라 "내 맛집" 보기가 켜졌는지 */
    active,
    toggle: (id: string) => setSelectedIds((ids) => toggleChip(ids, id)),
    clear: () => setSelectedIds([]),
    list,
    saved,
    /** 지도에 핀으로 표시할 수 있는 장소(좌표가 있는 저장 가게) */
    places,
    /** 지금 지도 범위 안의 맛집 수 */
    total: list.data?.total ?? 0,
    /** 범위와 상관없이 고른 칩에 맞는 맛집 수 */
    overall: list.data?.overall ?? list.data?.total ?? 0,
    pageSize: list.data?.pageSize ?? 0,
  };
}
export type SavedOnMap = ReturnType<typeof useSavedOnMap>;
