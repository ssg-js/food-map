import type { MapCoordinate } from "./viewport";

/**
 * 지도에서 누른 장소 아이콘(POI). 지도에 표시된 특정 장소를 눌렀을 때만 만들어진다.
 * 건물이나 빈 곳을 누른 것은 장소 선택이 아니므로 여기에 담지 않는다.
 */
export interface MapPickTarget {
  placeId: string;
  coordinate: MapCoordinate;
}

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
    typeof placeId === "string" &&
    placeId.length > 0 &&
    placeId.length <= MAX_PLACE_ID_LENGTH
  );
}
