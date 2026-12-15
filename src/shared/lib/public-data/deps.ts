import {
  recordExternalFailure,
  reservePersonalRequest,
  type ExternalApi,
} from "../api-usage/personal-budget";
import { storeFetch, storeServiceKey } from "./provider";
import type { StoreDependencies } from "./store-handlers";
import { prismaStoreIndex } from "./store-index";

/** 적재 범위 캐시를 요청 사이에 나누도록 하나만 만든다. */
const index = prismaStoreIndex();

/** 로그인한 사용자의 공공데이터 호출에 필요한 의존성. 호출마다 사용량을 예약하고 실패를 기록한다. */
export function storeDependencies(
  ownerId: string,
  api: ExternalApi,
): StoreDependencies {
  const serviceKey = storeServiceKey();
  return {
    enabled: !!serviceKey,
    serviceKey,
    reserve: () => reservePersonalRequest(ownerId, api),
    fetcher: storeFetch(),
    onFailure: () => recordExternalFailure(api),
    index,
  };
}
