import { validViewport, type MapViewport } from "./viewport";
import { sessionHeaders } from "./session";
/** 가게 정보. 출처는 공공데이터(소상공인시장진흥공단 상가(상권)정보)다. */
export interface Place {
  /** 상가업소번호(bizesId) */
  placeId: string;
  /** 상호명(지점명이 있으면 함께) */
  name: string;
  /** 도로명 주소(없으면 지번 주소) */
  address: string;
  location?: { latitude: number; longitude: number };
  /** 상권업종 소분류명. 예: 돈가스 전문점 */
  category?: string;
  /** 건물관리번호. 같은 건물 가게 조회에 쓴다. */
  buildingId?: string;
  buildingName?: string;
  floor?: string;
}
/** 검색어 속 지명으로 찾은 지역. 이 범위에서 검색했고, 화면은 지도를 이곳으로 옮긴다. docs/features/place-name-search.md */
export interface SearchArea {
  /** 화면에 보여줄 이름. 예: 성수동, 강남역 */
  name: string;
  kind: "SIGUNGU" | "DONG" | "ROAD" | "STATION";
  bounds: MapViewport;
}
/** 장소 검색 응답. 지명이 없으면 area가 없고, 요청한 지도 범위에서 찾은 결과다. */
export interface PlaceSearchResult {
  items: Place[];
  area?: SearchArea;
}
/** 화면에 표시하는 가게 정보 출처 */
export const PLACE_DATA_CREDIT = "소상공인시장진흥공단 상가(상권)정보";
/** 저장한 가게가 최신 공공데이터에 없을 때 보여주는 안내 */
export const STORE_MISSING_NOTICE =
  "최신 공공데이터에 없는 가게예요. 폐업했거나 옮겼을 수 있어요.";
/** 빠진 가게 근처에 같은 상호의 영업 중 가게가 있을 때 */
export const STORE_RELOCATION_NOTICE =
  "근처에 같은 이름의 가게가 있어요. 옮겼다면 저장을 옮길 수 있어요.";
/** 영업 중인 가게의 상호·주소·위치가 저장한 정보와 다를 때 */
export const STORE_UPDATED_NOTICE = "가게 정보가 바뀌었어요.";
/** 저장한 맛집에 가게 변경을 반영하는 요청. 서버가 가게 인덱스에서 다시 확인한다. */
export type StoreChangeRequest =
  | { action: "refresh" }
  | { action: "relocate"; placeId: string };
export type CategoryKind = "FOOD" | "PURPOSE" | "DISH" | "UNCLASSIFIED";
export type EditableCategoryKind = Exclude<CategoryKind, "UNCLASSIFIED">;
export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  updatedAt?: string;
  _count?: { restaurants: number };
}
export interface Restaurant {
  id: string;
  /** 공공데이터 상가업소번호. 공공데이터 전환 전 Google 장소로 저장한 행은 null */
  placeId: string | null;
  /** 저장할 때 남긴 가게 정보. 이전 Google 행은 null */
  place: Place | null;
  /** 공공데이터 전환 전 Google 장소로 저장한 행 */
  legacy?: boolean;
  /** 최신 공공데이터 적재에 이 가게가 없다(폐업·이전·번호 변경 추정). 저장한 정보는 그대로 둔다. */
  storeMissing?: boolean;
  /** 빠진 가게와 상호가 같은 근처 영업 중 가게. 옮겼을 수 있다(사용자가 고르면 저장을 옮긴다). */
  relocation?: Place;
  /** 아직 영업 중인 가게의 최신 정보. 상호·주소·위치가 저장한 정보와 다를 때만 온다. */
  latestPlace?: Place;
  updatedAt?: string;
  categories: Category[];
}
export interface SaveInput {
  expectedUpdatedAt?: string;
  /** 공공데이터 상가업소번호. 처음 저장할 때 서버가 가게 정보를 다시 받아 남긴다. */
  placeId: string;
  categoryIds: string[];
}
export const MIN_SEARCH_LENGTH = 2;
export const MAX_CATEGORY_LENGTH = 20;
export const normalizeCategoryName = (name: string) =>
  name.trim().replace(/\s+/g, " ");

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
function isCategory(value: unknown): value is Category {
  return (
    record(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    ["FOOD", "PURPOSE", "DISH", "UNCLASSIFIED"].includes(String(value.kind))
  );
}
function isPlace(value: unknown): value is Place {
  return (
    record(value) &&
    typeof value.placeId === "string" &&
    typeof value.name === "string" &&
    typeof value.address === "string"
  );
}
function isSearchArea(value: unknown): value is SearchArea {
  return (
    record(value) &&
    typeof value.name === "string" &&
    ["SIGUNGU", "DONG", "ROAD", "STATION"].includes(String(value.kind)) &&
    validViewport(value.bounds)
  );
}
function isRestaurant(value: unknown): value is Restaurant {
  return (
    record(value) &&
    typeof value.id === "string" &&
    (value.placeId === null || typeof value.placeId === "string") &&
    (value.place === null || isPlace(value.place)) &&
    Array.isArray(value.categories) &&
    value.categories.every(isCategory)
  );
}

export class RegistrationApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public resetAt?: string,
  ) {
    super(message);
    this.name = "RegistrationApiError";
  }
}
export function isSearchBlocked(error: unknown): error is RegistrationApiError {
  return (
    error instanceof RegistrationApiError &&
    [
      "SEARCH_LIMIT_REACHED",
      "SEARCH_PROVIDER_LIMIT",
      "SEARCH_BUDGET_UNCONFIGURED",
      "SEARCH_BUDGET_UNAVAILABLE",
      "SEARCH_DISABLED",
    ].includes(error.code ?? "")
  );
}

/** 웹과 앱이 같은 DTO 계약을 쓴다. */
export function createRegistrationApi(
  baseUrl = "",
  fetcher: typeof fetch = fetch,
) {
  const origin = baseUrl.replace(/\/+$/, "");
  async function request(path: string, init?: RequestInit): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetcher(`${origin}${path}`, {
        ...init,
        signal: controller.signal,
        credentials: "include",
        headers: { ...sessionHeaders(), ...init?.headers },
        cache: "no-store",
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new RegistrationApiError(
          record(body) && typeof body.message === "string"
            ? body.message
            : "요청을 처리하지 못했어요. 잠시 후 다시 시도해주세요.",
          response.status,
          record(body) && typeof body.code === "string" ? body.code : undefined,
          record(body) && typeof body.resetAt === "string"
            ? body.resetAt
            : undefined,
        );
      }
      return body;
    } catch (error) {
      if (controller.signal.aborted)
        throw new Error(
          "응답이 늦어지고 있어요. 연결을 확인하고 다시 시도해주세요.",
        );
      if (error instanceof TypeError)
        throw new Error(
          "서버에 연결하지 못했어요. 네트워크 연결을 확인해주세요.",
        );
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
  return {
    /**
     * 지도 범위에서 장소를 찾는다. 검색어에 지명이 있으면 서버가 그 지역에서 찾고 area로 알려준다.
     * here가 true면(현 지도에서 검색) 지명이 있어도 지금 지도 범위에서 찾는다.
     */
    async search(
      query: string,
      viewport?: MapViewport,
      options: { here?: boolean } = {},
    ): Promise<PlaceSearchResult> {
      const trimmed = query.trim();
      if (trimmed.length < MIN_SEARCH_LENGTH)
        throw new Error(`검색어를 ${MIN_SEARCH_LENGTH}자 이상 입력해주세요.`);
      const body = await request(
        `/api/places/search?${new URLSearchParams({ q: trimmed, ...(viewport ? { bounds: JSON.stringify(viewport) } : {}), ...(options.here ? { here: "1" } : {}) })}`,
      );
      if (
        !record(body) ||
        !Array.isArray(body.items) ||
        !body.items.every(isPlace) ||
        (body.area !== undefined && !isSearchArea(body.area))
      )
        throw new Error("장소 검색 응답을 확인하지 못했어요.");
      return {
        items: body.items,
        ...(body.area ? { area: body.area as SearchArea } : {}),
      };
    },
    /** Place ID로 장소 하나의 표시 정보를 조회한다. 서버가 외부 API 사용량을 예약한다. */
    /** 같은 건물(건물관리번호)에 있는 음식점 */
    async building(buildingId: string): Promise<Place[]> {
      const body = await request(
        `/api/places/building/${encodeURIComponent(buildingId)}`,
      );
      if (!Array.isArray(body) || !body.every(isPlace))
        throw new Error("같은 건물 가게 응답을 확인하지 못했어요.");
      return body;
    },
    async place(placeId: string): Promise<Place> {
      const body = await request(`/api/places/${encodeURIComponent(placeId)}`);
      if (!isPlace(body)) throw new Error("장소 응답을 확인하지 못했어요.");
      return body;
    },
    async categories(): Promise<Category[]> {
      const body = await request("/api/categories");
      if (
        !record(body) ||
        !Array.isArray(body.items) ||
        !body.items.every(isCategory)
      )
        throw new Error("카테고리 응답을 확인하지 못했어요.");
      return body.items;
    },
    async createCategory(input: {
      name: string;
      kind: EditableCategoryKind;
    }): Promise<Category> {
      const normalized = normalizeCategoryName(input.name);
      if (!normalized || normalized.length > MAX_CATEGORY_LENGTH)
        throw new Error(
          `카테고리는 1~${MAX_CATEGORY_LENGTH}자로 입력해주세요.`,
        );
      const body = await request("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: normalized, kind: input.kind }),
      });
      if (!isCategory(body))
        throw new Error("생성된 카테고리를 확인하지 못했어요.");
      return body;
    },
    async findSaved(placeId: string): Promise<Restaurant | null> {
      const body = await request(
        `/api/restaurants?${new URLSearchParams({ placeId })}`,
      );
      if (body !== null && !isRestaurant(body))
        throw new Error("저장된 카테고리를 확인하지 못했어요.");
      return body;
    },
    async save(input: SaveInput): Promise<Restaurant> {
      if (!input.categoryIds.length)
        throw new Error("카테고리를 하나 이상 선택해주세요.");
      const body = await request("/api/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!isRestaurant(body))
        throw new Error("저장 결과를 확인하지 못했어요.");
      return body;
    },
  };
}
export type RegistrationApi = ReturnType<typeof createRegistrationApi>;
