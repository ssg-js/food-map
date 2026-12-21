import {
  SEARCH_RESULT_LIMIT,
  inViewport,
  validViewport,
  type MapCoordinate,
  type MapViewport,
  type Place,
  type PlaceSearchResult,
  type SearchArea,
} from "@food-map/registration";
import type { StoreIndex } from "./store-index";
import {
  matchesAllTerms,
  matchRank,
  parseSearchQuery,
  viewportCenter,
  type SearchQuery,
} from "./store-search";
import { SearchBlockedError } from "../api-usage/blocked-error";
import {
  BUILDING_ID_PATTERN,
  FOOD_CATEGORY_CODE,
  PublicDataError,
  STORE_ID_PATTERN,
  STORE_PAGE_SIZE,
  fetchStores,
  publicStoreKeys,
  toPlace,
  type PublicStore,
} from "./store-api";

const HEADERS = { "Cache-Control": "private, no-store, max-age=0" };
/** 한 번의 검색에서 공공데이터를 최대 몇 페이지까지 받을지. 넘으면 지도를 확대하도록 안내한다. */
export const MAX_SEARCH_PAGES = 3;
/** 검색 결과 수 한도: 화면 안내와 같은 값을 쓰도록 공통 패키지에 둔다. */
export { SEARCH_RESULT_LIMIT };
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
  /** 적재된 공공데이터 가게. 적재된 지역은 외부 호출 없이 여기서 찾는다. */
  index?: StoreIndex;
}

function logIndexFailure(operation: string, error: unknown) {
  // 검색어·위치는 남기지 않는다.
  console.error(
    JSON.stringify({
      event: "store_index_failed",
      operation,
      message: error instanceof Error ? error.message : "unknown",
    }),
  );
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

const squaredDistance = (
  p: Place,
  c: { latitude: number; longitude: number },
) =>
  (p.location!.latitude - c.latitude) ** 2 +
  (p.location!.longitude - c.longitude) ** 2;

/**
 * 지도 범위 검색.
 * - 적재된 지역(StoreCoverage): DB에서 찾는다. 외부 호출과 사용량 예약이 없다.
 * - 그 밖의 지역: 공공데이터에는 상호명 검색이 없으므로 지도 사각형 안의 음식점을 받아 서버에서 거른다.
 * 두 경로 모두 검색어의 모든 단어를 포함하는 가게를 상호명 일치 → 지도 중심과 가까운 순서로 돌려준다(store-search.ts).
 */
/**
 * 검색어에서 지명을 찾아 검색 범위를 정한다. docs/features/place-name-search.md
 * - 지명 단어는 위치로 쓰고 검색어에서 뺀다("성수동 짬뽕" → 성수동 범위에서 "짬뽕").
 * - here(현 지도에서 검색)면 지명 단어만 빼고 지금 지도 범위에서 찾는다.
 * - 지역표를 읽지 못하면 지명 없이 지금처럼 지도 범위에서 찾는다(검색 자체는 막지 않는다).
 */
async function resolvePlaceName(
  query: SearchQuery,
  viewport: MapViewport,
  here: boolean,
  index: StoreIndex | undefined,
): Promise<{ query: SearchQuery; area?: SearchArea; center: MapCoordinate }> {
  const center = viewportCenter(viewport);
  if (!index || !query.terms.length) return { query, center };
  let found: Awaited<ReturnType<StoreIndex["findRegion"]>> = null;
  try {
    found = await index.findRegion(query.terms, center);
  } catch (error) {
    logIndexFailure("region", error);
  }
  if (!found) return { query, center };
  const terms = query.terms.filter((t) => t !== found.term);
  const rest: SearchQuery = { terms, key: terms.join("") };
  if (here) return { query: rest, center };
  const { region } = found;
  return {
    query: rest,
    center: { latitude: region.latitude, longitude: region.longitude },
    area: {
      name: region.name,
      kind: region.kind,
      bounds: {
        south: region.south,
        west: region.west,
        north: region.north,
        east: region.east,
      },
    },
  };
}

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
  const here = url.searchParams.get("here") === "1";
  const { query, area, center } = await resolvePlaceName(
    parseSearchQuery(q),
    viewport,
    here,
    deps.index,
  );
  const bounds = area?.bounds ?? viewport;
  const result = (items: Place[]): PlaceSearchResult =>
    area ? { items, area } : { items };
  if (deps.index) {
    try {
      if (await deps.index.covers(bounds))
        return reply(
          result(
            await deps.index.search(query, bounds, SEARCH_RESULT_LIMIT, center),
          ),
        );
    } catch (error) {
      logIndexFailure("search", error);
      return reply(
        {
          message:
            "가게 검색을 잠시 사용할 수 없어요. 잠시 후 다시 시도해주세요.",
        },
        503,
      );
    }
  }
  if (!deps.enabled || !deps.serviceKey) return disabled();
  try {
    const stores: PublicStore[] = [];
    for (let page = 1; page <= MAX_SEARCH_PAGES; page++) {
      await deps.reserve();
      const { items, totalCount } = await fetchStores(
        deps.fetcher,
        "storeListInRectangle",
        {
          minx: bounds.west,
          maxx: bounds.east,
          miny: bounds.south,
          maxy: bounds.north,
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
    const middle = center;
    const places = stores
      .flatMap((store) => {
        const keys = publicStoreKeys(store);
        if (!matchesAllTerms(keys.searchKey, query.terms)) return [];
        const place = toPlace(store);
        return place?.location && inViewport(place.location, bounds)
          ? [{ place, rank: matchRank(keys.nameKey, query.key) }]
          : [];
      })
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          squaredDistance(a.place, middle) - squaredDistance(b.place, middle),
      )
      .slice(0, SEARCH_RESULT_LIMIT)
      .map(({ place }) => place);
    return reply(result(places));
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
  if (deps.index) {
    try {
      const local = await deps.index.inBuilding(
        buildingId,
        BUILDING_RESULT_LIMIT,
      );
      if (local.length) return reply(local);
    } catch (error) {
      // 같은 건물 보기는 부가 기능이라 DB 오류면 공공데이터 API로 이어간다.
      logIndexFailure("building", error);
    }
  }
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
