"use client";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  communityQueryKeys,
  createCommunityApi,
  type MapViewport,
} from "@food-map/registration";

const api = createCommunityApi();
const STALE_TIME_MS = 60_000;

/**
 * 검색이나 칩을 켜지 않은 동안 지금 지도 범위의 맛집을 불러온다.
 * 실패해도 지도는 그대로 쓸 수 있어 오류를 띄우지 않는다(지도를 옮기면 다시 부른다).
 */
export function usePopularOnMap(
  ownerId: string,
  viewport: MapViewport | null,
  enabled: boolean,
) {
  const { data } = useQuery({
    queryKey: communityQueryKeys.popular(ownerId, viewport),
    queryFn: () => api.popular(viewport!),
    enabled: enabled && !!viewport,
    retry: false,
    staleTime: STALE_TIME_MS,
    // 지도를 옮기는 동안 앞의 핀을 유지해 깜빡이지 않게 한다.
    placeholderData: (previous) => previous,
  });
  return useMemo(
    () => ({
      places: (data?.items ?? []).map((item) => item.place),
      social: Object.fromEntries(
        (data?.items ?? []).map((item) => [item.place.placeId, item.social]),
      ),
    }),
    [data],
  );
}
