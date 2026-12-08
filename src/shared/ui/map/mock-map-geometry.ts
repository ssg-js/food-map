import {
  wrapLongitude,
  type MapCoordinate,
  type MapViewport,
} from "@food-map/registration";

/** 이 거리(px) 안에서 손을 떼면 드래그가 아니라 누른 것으로 본다. */
export const TAP_TOLERANCE_PX = 6;

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface ScreenSize {
  width: number;
  height: number;
}

/** 모의 지도 화면의 한 점(px, 지도 왼쪽 위 기준)을 위경도로 바꾼다. 날짜변경선을 넘는 범위도 처리한다. */
export function coordinateAtPoint(
  bounds: MapViewport,
  size: ScreenSize,
  point: ScreenPoint,
): MapCoordinate {
  const longitudeSpan = (bounds.east - bounds.west + 360) % 360 || 360;
  return {
    latitude:
      bounds.north - (point.y / size.height) * (bounds.north - bounds.south),
    longitude: wrapLongitude(
      bounds.west + (point.x / size.width) * longitudeSpan,
    ),
  };
}

export function isTap(start: ScreenPoint, end: ScreenPoint): boolean {
  return Math.hypot(end.x - start.x, end.y - start.y) <= TAP_TOLERANCE_PX;
}
