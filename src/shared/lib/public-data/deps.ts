import {
  recordExternalFailure,
  reservePersonalRequest,
  type ExternalApi,
} from "../google-places/personal-budget";
import { storeFetch, storeServiceKey } from "./provider";
import type { StoreDependencies } from "./store-handlers";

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
  };
}
