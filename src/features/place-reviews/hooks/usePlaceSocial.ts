"use client";
import { useQuery } from "@tanstack/react-query";
import {
  SOCIAL_IDS_LIMIT,
  communityQueryKeys,
  createCommunityApi,
} from "@food-map/registration";

const api = createCommunityApi();
const STALE_TIME_MS = 60_000;

/** 목록에 보이는 가게들의 별점·저장 수·키워드를 요청 한 번으로 가져온다. 실패해도 목록은 그대로 쓴다. */
export function usePlaceSocial(ownerId: string, placeIds: readonly string[]) {
  const ids = [...new Set(placeIds)].sort().slice(0, SOCIAL_IDS_LIMIT);
  return useQuery({
    queryKey: communityQueryKeys.social(ownerId, ids),
    queryFn: () => api.social(ids),
    enabled: ids.length > 0,
    retry: false,
    staleTime: STALE_TIME_MS,
  }).data;
}
