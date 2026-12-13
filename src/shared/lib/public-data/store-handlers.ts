import {
  inViewport,
  validViewport,
  type MapViewport,
  type Place,
} from "@food-map/registration";
import { SearchBlockedError } from "../google-places/search-budget";
import {
  BUILDING_ID_PATTERN,
  FOOD_CATEGORY_CODE,
  PublicDataError,
  STORE_ID_PATTERN,
  STORE_PAGE_SIZE,
  fetchStores,
  storeHaystack,
  toPlace,
  type PublicStore,
} from "./store-api";

const HEADERS = { "Cache-Control": "private, no-store, max-age=0" };
/** 한 번의 검색에서 공공데이터를 최대 몇 페이지까지 받을지. 넘으면 지도를 확대하도록 안내한다. */
export const MAX_SEARCH_PAGES = 3;
/** 화면에 돌려줄 검색 결과 수 */
export const SEARCH_RESULT_LIMIT = 30;
/** 같은 건물에서 받을 가게 수 */
export const BUILDING_RESULT_LIMIT = 100;
const RETRY_AFTER_SECONDS = 60;

export interface StoreDependencies {
  /** live 모드에서 서비스 키가 있는지 */
  enabled: boolean;
  serviceKey?: string;
  /** 외부 호출 1회마다 사용량을 예약한다. */
  reserve: () => Promise<void>;
  fetcher: typeof fetch;
  /** 예약 후 외부 호출이 실패했을 때 모니터링용으로 기록한다. */
  onFailure?: () => Promise<void>;
}

function reply(
  body: unknown,
  status = 200,
  extra: Record<string, string> = {},
) {
  return Response.json(body, { status, headers: { ...HEADERS, ...extra } });
}

const disabled = () =>
  reply(
    {
      code: "SEARCH_DISABLED",
      message: "가게 정보 연결을 준비하고 있어요. 잠시 후 다시 시도해주세요.",
    },
    503,
  );

/** 예약 차단·공공데이터 오류·기타 실패를 응답으로 바꾼다. */
async function failure(error: unknown, deps: StoreDependencies) {
  if (error instanceof SearchBlockedError)
    return reply(
      { code: error.code, message: error.message, resetAt: error.resetAt },
      error.code === "SEARCH_LIMIT_REACHED" ? 429 : 503,
      error.resetAt
        ? {
            "Retry-After": String(
              Math.max(
                1,
                Math.ceil((Date.parse(error.resetAt) - Date.now()) / 1000),
              ),
            ),
          }
        : {},
    );
  await deps.onFailure?.();
  if (error instanceof PublicDataError) {
    if (error.code === "QUOTA_EXCEEDED")
      return reply(
        { code: "SEARCH_PROVIDER_LIMIT", message: error.message },
        429,
        { "Retry-After": String(RETRY_AFTER_SECONDS) },
      );
    if (error.code === "KEY_INVALID")
      return reply({ code: "SEARCH_DISABLED", message: error.message }, 503);
  }
  return reply(
    { message: "가게 정보를 가져오지 못했어요. 잠시 후 다시 시도해주세요." },
    502,
  );
}

function readViewport(raw: string | null): MapViewport | null {
  if (!raw || raw.length >= 300) return null;
  try {
    const value: unknown = JSON.parse(raw);
    // 사각형 조회는 서쪽 < 동쪽이어야 한다(국내 범위에서는 날짜변경선을 넘지 않는다).
    return validViewport(value) && value.west < value.east ? value : null;
  } catch {
    return null;
  }
}

const center = (v: MapViewport) => ({
  latitude: (v.south + v.north) / 2,
  longitude: (v.west + v.east) / 2,
});
const squaredDistance = (
  p: Place,
  c: { latitude: number; longitude: number },
) =>
  (p.location!.latitude - c.latitude) ** 2 +
  (p.location!.longitude - c.longitude) ** 2;

/**
 * 지도 범위 검색. 공공데이터에는 상호명 검색이 없으므로 지도 사각형 안의 음식점을 받아
 * 검색어를 모두 포함하는 가게만 지도 중심에서 가까운 순서로 돌려준다.
 */
export async function handlePlaceSearch(
  request: Request,
  deps: StoreDependencies,
) {
  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 200)
    return reply({ message: "검색어를 2~200자로 입력해주세요." }, 400);
  const viewport = readViewport(url.searchParams.get("bounds"));
  if (!viewport)
    return reply(
      { message: "지도의 검색 범위를 확인해주세요.", code: "INVALID_VIEWPORT" },
      400,
    );
  if (!deps.enabled || !deps.serviceKey) return disabled();
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  try {
    const stores: PublicStore[] = [];
    for (let page = 1; page <= MAX_SEARCH_PAGES; page++) {
      await deps.reserve();
      const { items, totalCount } = await fetchStores(
        deps.fetcher,
        "storeListInRectangle",
        {
          minx: viewport.west,
          maxx: viewport.east,
          miny: viewport.south,
          maxy: viewport.north,
          indsLclsCd: FOOD_CATEGORY_CODE,
          numOfRows: STORE_PAGE_SIZE,
          pageNo: page,
        },
        deps.serviceKey,
        request.signal,
      );
      if (page === 1 && totalCount > MAX_SEARCH_PAGES * STORE_PAGE_SIZE)
        return reply(
          {
            code: "AREA_TOO_LARGE",
            message:
              "검색 범위에 가게가 너무 많아요. 지도를 확대한 뒤 다시 검색해주세요.",
          },
          400,
        );
      stores.push(...items);
      if (items.length < STORE_PAGE_SIZE || stores.length >= totalCount) break;
    }
    const middle = center(viewport);
    const places = stores
      .filter((store) => {
        const haystack = storeHaystack(store);
        return terms.every((term) => haystack.includes(term));
      })
      .flatMap((store) => {
        const place = toPlace(store);
        return place?.location && inViewport(place.location, viewport)
          ? [place]
          : [];
      })
      .sort((a, b) => squaredDistance(a, middle) - squaredDistance(b, middle))
      .slice(0, SEARCH_RESULT_LIMIT);
    return reply(places);
  } catch (error) {
    return failure(error, deps);
  }
}

/** 가게 하나(상가업소번호)의 정보 */
export async function handlePlaceDetails(
  request: Request,
  id: string,
  deps: StoreDependencies,
) {
  if (!STORE_ID_PATTERN.test(id))
    return reply({ message: "가게 번호를 확인해주세요." }, 400);
  if (!deps.enabled || !deps.serviceKey) return disabled();
  try {
    await deps.reserve();
    const { items } = await fetchStores(
      deps.fetcher,
      "storeOne",
      { key: id },
      deps.serviceKey,
      request.signal,
    );
    const place = items[0] ? toPlace(items[0]) : null;
    if (!place)
      return reply(
        { message: "가게 정보가 변경되었거나 더 이상 제공되지 않아요." },
        404,
      );
    return reply(place);
  } catch (error) {
    return failure(error, deps);
  }
}

/** 같은 건물(건물관리번호)에 있는 음식점 */
export async function handleBuildingStores(
  request: Request,
  buildingId: string,
  deps: StoreDependencies,
) {
  if (!BUILDING_ID_PATTERN.test(buildingId))
    return reply({ message: "건물 번호를 확인해주세요." }, 400);
  if (!deps.enabled || !deps.serviceKey) return disabled();
  try {
    await deps.reserve();
    const { items } = await fetchStores(
      deps.fetcher,
      "storeListInBuilding",
      {
        key: buildingId,
        indsLclsCd: FOOD_CATEGORY_CODE,
        numOfRows: BUILDING_RESULT_LIMIT,
        pageNo: 1,
      },
      deps.serviceKey,
      request.signal,
    );
    return reply(items.flatMap((store) => toPlace(store) ?? []));
  } catch (error) {
    return failure(error, deps);
  }
}
