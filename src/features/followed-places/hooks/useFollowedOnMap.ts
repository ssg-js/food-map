"use client";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  communityQueryKeys,
  createCommunityApi,
  type MapViewport,
} from "@food-map/registration";

const api = createCommunityApi();

/** "팔로잉" 보기: 켜져 있는 동안 지금 지도 범위 안에서 팔로우한 사람들이 저장한 맛집을 불러온다. */
export function useFollowedOnMap(
  ownerId: string,
  viewport: MapViewport | null,
) {
  const [active, setActive] = useState(false);
  const list = useQuery({
    queryKey: communityQueryKeys.followed(ownerId, viewport),
    queryFn: () => api.followed(viewport!),
    enabled: active && !!viewport,
    retry: false,
    placeholderData: (previous) => previous,
  });
  // 지도는 핀 배열이 바뀔 때 다시 그리므로 응답이 같으면 같은 배열을 유지한다.
  const places = useMemo(
    () => (list.data?.items ?? []).map((item) => item.place),
    [list.data],
  );
  return { active, setActive, list, places };
}
export type FollowedOnMap = ReturnType<typeof useFollowedOnMap>;
