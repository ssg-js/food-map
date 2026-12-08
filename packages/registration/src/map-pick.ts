import type { Place } from "./api";
import type { MapCoordinate } from "./viewport";

/** 지도를 누른 지점에서 음식점을 찾는 반경(m). 건물 하나와 바로 옆 가게 정도를 덮는다. */
export const PICK_RADIUS_METERS = 50;
/** 한 번에 보여줄 후보 수. Google Nearby Search의 최대값(20)보다 작게 둔다. */
export const PICK_MAX_RESULTS = 10;

/** 지도에서 누른 위치. 가게 아이콘(POI)을 누르면 Google Place ID가 함께 온다. */
export interface MapPickTarget {
  coordinate: MapCoordinate;
  placeId?: string;
}

const EARTH_RADIUS_METERS = 6_371_000;
const MAX_PLACE_ID_LENGTH = 512;

export function validCoordinate(value: unknown): value is MapCoordinate {
  if (!value || typeof value !== "object") return false;
  const { latitude, longitude } = value as Record<string, unknown>;
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

export function validPickTarget(value: unknown): value is MapPickTarget {
  if (!value || typeof value !== "object") return false;
  const { coordinate, placeId } = value as Record<string, unknown>;
  return (
    validCoordinate(coordinate) &&
    (placeId === undefined ||
      (typeof placeId === "string" &&
        placeId.length > 0 &&
        placeId.length <= MAX_PLACE_ID_LENGTH))
  );
}

/** 두 좌표 사이의 거리(m). 하버사인 공식. */
export function distanceMeters(a: MapCoordinate, b: MapCoordinate): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) *
      Math.cos(toRadians(b.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * 지도에서 고른 위치의 후보 중 바로 선택할 장소를 정한다.
 * 누른 가게 아이콘이 후보에 있으면 그 가게, 후보가 하나뿐이면 그 장소, 아니면 사용자가 고르도록 null.
 */
export function pickPreferred(
  results: readonly Place[],
  target: MapPickTarget,
): Place | null {
  if (target.placeId) {
    const exact = results.find((place) => place.placeId === target.placeId);
    if (exact) return exact;
  }
  return results.length === 1 ? results[0] : null;
}
