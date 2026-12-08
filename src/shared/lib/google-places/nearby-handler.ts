import {
  PICK_MAX_RESULTS,
  PICK_RADIUS_METERS,
  validCoordinate,
  type MapCoordinate,
} from "@food-map/registration";
import { SearchBlockedError } from "./search-budget";

const HEADERS = { "Cache-Control": "private, no-store, max-age=0" };
const PROVIDER_TIMEOUT_MS = 10_000;
const RETRY_AFTER_SECONDS = 60;
export const NEARBY_ENDPOINT = "https://places.googleapis.com/v1/places:searchNearby";
/** 검색과 같은 Pro 필드만 요청한다. 평점·사진 같은 Enterprise 필드는 받지 않는다. */
export const NEARBY_FIELD_MASK =
  "places.id,places.displayName.text,places.formattedAddress,places.location,places.attributions";
/** 텍스트 검색과 같은 기준으로 음식점만 찾는다. */
export const NEARBY_INCLUDED_TYPES = ["restaurant"] as const;

export interface NearbyDependencies {
  enabled: boolean;
  apiKey?: string;
  reserve: () => Promise<void>;
  fetcher: typeof fetch;
  onFailure?: () => Promise<void>;
}

function reply(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { ...HEADERS, ...extra } });
}

function readCoordinate(url: URL): MapCoordinate | null {
  const lat = url.searchParams.get("lat"),
    lng = url.searchParams.get("lng");
  if (!lat || !lng || lat.length > 32 || lng.length > 32) return null;
  const coordinate = { latitude: Number(lat), longitude: Number(lng) };
  return validCoordinate(coordinate) ? coordinate : null;
}

/** 지도에서 누른 지점 반경의 음식점을 Google Places Nearby Search로 찾는다. */
export async function handlePlaceNearby(request: Request, deps: NearbyDependencies) {
  const center = readCoordinate(new URL(request.url));
  if (!center)
    return reply(
      { message: "지도에서 고른 위치를 확인해주세요.", code: "INVALID_LOCATION" },
      400,
    );
  if (!deps.enabled || !deps.apiKey)
    return reply(
      {
        code: "SEARCH_DISABLED",
        message: "장소 조회 연결을 준비하고 있어요. 잠시 후 다시 시도해주세요.",
      },
      503,
    );
  try {
    await deps.reserve();
    const response = await deps.fetcher(NEARBY_ENDPOINT, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.any([AbortSignal.timeout(PROVIDER_TIMEOUT_MS), request.signal]),
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": deps.apiKey,
        "X-Goog-FieldMask": NEARBY_FIELD_MASK,
      },
      body: JSON.stringify({
        includedTypes: NEARBY_INCLUDED_TYPES,
        maxResultCount: PICK_MAX_RESULTS,
        rankPreference: "DISTANCE",
        languageCode: "ko",
        locationRestriction: {
          circle: { center, radius: PICK_RADIUS_METERS },
        },
      }),
    });
    if (!response.ok) await deps.onFailure?.();
    if (response.status === 429)
      return reply(
        {
          code: "SEARCH_PROVIDER_LIMIT",
          message: "지도 서비스의 조회 한도에 도달했어요. 잠시 후 다시 이용해주세요.",
        },
        429,
        { "Retry-After": String(RETRY_AFTER_SECONDS) },
      );
    if (!response.ok)
      return reply({ message: "주변 음식점을 찾지 못했어요. 잠시 후 다시 시도해주세요." }, 502);
    const data: unknown = await response.json();
    if (!data || typeof data !== "object") throw new Error("Invalid response");
    // 주변에 결과가 없으면 Google은 places 필드를 생략한다.
    const places = (data as { places?: unknown }).places ?? [];
    if (!Array.isArray(places)) throw new Error("Invalid response");
    return reply(
      places.flatMap((value: unknown) => {
        if (!value || typeof value !== "object") return [];
        const p = value as {
          id?: unknown;
          displayName?: { text?: unknown };
          formattedAddress?: unknown;
          location?: unknown;
          attributions?: unknown;
        };
        return typeof p.id === "string" &&
          typeof p.displayName?.text === "string" &&
          typeof p.formattedAddress === "string" &&
          validCoordinate(p.location)
          ? [
              {
                placeId: p.id,
                name: p.displayName.text,
                address: p.formattedAddress,
                location: { latitude: p.location.latitude, longitude: p.location.longitude },
                attributions: Array.isArray(p.attributions) ? p.attributions : [],
              },
            ]
          : [];
      }),
    );
  } catch (error) {
    if (error instanceof SearchBlockedError)
      return reply(
        { code: error.code, message: error.message, resetAt: error.resetAt },
        error.code === "SEARCH_LIMIT_REACHED" ? 429 : 503,
        error.resetAt
          ? {
              "Retry-After": String(
                Math.max(1, Math.ceil((Date.parse(error.resetAt) - Date.now()) / 1000)),
              ),
            }
          : {},
      );
    await deps.onFailure?.();
    return reply({ message: "주변 음식점을 찾지 못했어요. 연결을 확인하고 다시 시도해주세요." }, 502);
  }
}
