import { storeSearchKeys } from "./store-search";
import type { Place } from "@food-map/registration";

/**
 * 소상공인시장진흥공단 상가(상권)정보 OpenAPI (공공데이터포털 15012005).
 * 가게 정보의 유일한 외부 출처다. 응답은 저장해도 되는 공공데이터다.
 */
export const STORE_API_BASE = "https://apis.data.go.kr/B553077/api/open/sdsc2";
/** 상권업종 대분류 "음식"(2023 개편 코드) */
export const FOOD_CATEGORY_CODE = "I2";
/** 한 번에 받을 수 있는 최대 행 수 */
export const STORE_PAGE_SIZE = 1000;
const REQUEST_TIMEOUT_MS = 10_000;

export type StoreOperation =
  | "storeListInRectangle"
  | "storeOne"
  | "storeListInBuilding";

/** 응답 항목 중 이 서비스가 쓰는 필드. 숫자 필드는 문자열로 올 수도 있다. */
export interface PublicStore {
  bizesId: string;
  bizesNm: string;
  brchNm?: string | null;
  indsLclsCd?: string | null;
  indsMclsNm?: string | null;
  indsSclsNm?: string | null;
  adongNm?: string | null;
  ldongNm?: string | null;
  lnoAdr?: string | null;
  rdnmAdr?: string | null;
  bldMngNo?: string | null;
  bldNm?: string | null;
  flrNo?: string | number | null;
  lon: number | string;
  lat: number | string;
}

export type PublicDataErrorCode =
  | "KEY_INVALID"
  | "QUOTA_EXCEEDED"
  | "BAD_REQUEST"
  | "UPSTREAM";

/** 공공데이터포털 오류. 메시지에는 서비스 키를 넣지 않는다. */
export class PublicDataError extends Error {
  constructor(
    public code: PublicDataErrorCode,
    message: string,
    public upstreamCode?: string,
  ) {
    super(message);
    this.name = "PublicDataError";
  }
}

/**
 * 요청 URL을 만든다. 포털은 URL 인코딩된 키(Encoding)와 원문 키(Decoding)를 함께 발급하므로,
 * 이미 인코딩된 키(%가 들어 있음)는 그대로, 원문 키는 한 번만 인코딩해 붙인다.
 */
export function storeUrl(
  operation: StoreOperation,
  params: Record<string, string | number>,
  serviceKey: string,
): string {
  const query = new URLSearchParams({ type: "json" });
  for (const [name, value] of Object.entries(params))
    query.set(name, String(value));
  const key = serviceKey.includes("%")
    ? serviceKey
    : encodeURIComponent(serviceKey);
  return `${STORE_API_BASE}/${operation}?serviceKey=${key}&${query}`;
}

/** 포털 공통 오류 코드(XML 응답의 returnReasonCode)를 분류한다. */
function portalError(code: string | undefined): PublicDataError {
  if (code === "20" || code === "30" || code === "31" || code === "32")
    return new PublicDataError(
      "KEY_INVALID",
      "공공데이터 서비스 키를 확인해주세요.",
      code,
    );
  if (code === "22" || code === "23")
    return new PublicDataError(
      "QUOTA_EXCEEDED",
      "공공데이터 API 호출 한도에 도달했어요. 잠시 후 다시 시도해주세요.",
      code,
    );
  if (code === "10" || code === "11")
    return new PublicDataError(
      "BAD_REQUEST",
      "공공데이터 요청 값을 확인해주세요.",
      code,
    );
  return new PublicDataError(
    "UPSTREAM",
    "공공데이터 응답을 받지 못했어요.",
    code,
  );
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** 응답 본문을 해석한다. JSON 정상 응답, 결과 없음(03), XML 포털 오류를 모두 처리한다. */
export function parseStoreResponse(text: string): {
  items: PublicStore[];
  totalCount: number;
} {
  const trimmed = text.trim();
  if (trimmed.startsWith("<"))
    throw portalError(trimmed.match(/<returnReasonCode>\s*(\d+)\s*</)?.[1]);
  let body: unknown;
  try {
    body = JSON.parse(trimmed);
  } catch {
    throw new PublicDataError(
      "UPSTREAM",
      "공공데이터 응답 형식을 확인하지 못했어요.",
    );
  }
  if (!record(body) || !record(body.header))
    throw new PublicDataError(
      "UPSTREAM",
      "공공데이터 응답 형식을 확인하지 못했어요.",
    );
  const resultCode = String(body.header.resultCode ?? "");
  // 03: NODATA_ERROR(결과 없음)
  if (resultCode === "03") return { items: [], totalCount: 0 };
  if (resultCode !== "00") throw portalError(resultCode);
  const content = record(body.body) ? body.body : {};
  const raw = Array.isArray(content.items)
    ? content.items
    : record(content.items) && Array.isArray(content.items.item)
      ? content.items.item
      : [];
  const items = raw.filter(
    (item): item is PublicStore =>
      record(item) &&
      typeof item.bizesId === "string" &&
      typeof item.bizesNm === "string",
  );
  const totalCount = Number(content.totalCount ?? items.length);
  return {
    items,
    totalCount: Number.isFinite(totalCount) ? totalCount : items.length,
  };
}

export async function fetchStores(
  fetcher: typeof fetch,
  operation: StoreOperation,
  params: Record<string, string | number>,
  serviceKey: string,
  signal?: AbortSignal,
) {
  const response = await fetcher(storeUrl(operation, params, serviceKey), {
    cache: "no-store",
    redirect: "error",
    signal: signal
      ? AbortSignal.any([AbortSignal.timeout(REQUEST_TIMEOUT_MS), signal])
      : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });
  const text = await response.text();
  // 포털은 오류도 200 + XML로 주는 경우가 많아 본문을 먼저 본다.
  if (!response.ok && !text.trim().startsWith("<"))
    throw new PublicDataError(
      response.status === 429 ? "QUOTA_EXCEEDED" : "UPSTREAM",
      "공공데이터 응답을 받지 못했어요.",
      String(response.status),
    );
  return parseStoreResponse(text);
}

const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

/** 좌표 값. 빈 문자열·null은 0이 아니라 "없음"(NaN)으로 본다. */
function coordinate(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !value.trim()) return Number.NaN;
  return Number(value);
}

/** 공공데이터 가게를 웹·앱 공용 Place로 바꾼다. 좌표가 없는 항목은 버린다. */
export function toPlace(store: PublicStore): Place | null {
  const latitude = coordinate(store.lat),
    longitude = coordinate(store.lon);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  )
    return null;
  const branch = text(store.brchNm);
  const category = text(store.indsSclsNm) ?? text(store.indsMclsNm);
  const buildingId = text(store.bldMngNo);
  const buildingName = text(store.bldNm);
  const floor =
    store.flrNo === null || store.flrNo === undefined
      ? undefined
      : text(String(store.flrNo));
  const place: Place = {
    placeId: store.bizesId,
    name: branch ? `${store.bizesNm.trim()} ${branch}` : store.bizesNm.trim(),
    address: text(store.rdnmAdr) ?? text(store.lnoAdr) ?? "",
    location: { latitude, longitude },
  };
  if (category) place.category = category;
  if (buildingId) place.buildingId = buildingId;
  if (buildingName) place.buildingName = buildingName;
  if (floor) place.floor = floor;
  return place;
}

/** 공공데이터 API 응답 가게의 검색 키. CSV 적재 행과 같은 규칙(store-search.ts)을 쓴다. */
export function publicStoreKeys(store: PublicStore) {
  return storeSearchKeys({
    name: store.bizesNm,
    branchName: store.brchNm,
    categoryMiddle: store.indsMclsNm,
    category: store.indsSclsNm,
    dongName: store.adongNm,
    legalDongName: store.ldongNm,
    roadAddress: store.rdnmAdr,
    lotAddress: store.lnoAdr,
    buildingName: store.bldNm,
  });
}

/** 상가업소번호와 건물관리번호 형식. 경로에 들어가므로 영문·숫자만 받는다. */
export const STORE_ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;
export const BUILDING_ID_PATTERN = /^\d{10,30}$/;
