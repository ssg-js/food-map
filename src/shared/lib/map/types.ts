export interface Coordinate {
  latitude: number;
  longitude: number;
}

export interface MapBounds {
  southwest: Coordinate;
  northeast: Coordinate;
}

export interface MapInitOptions {
  center: Coordinate;
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
}

export type MapEvent =
  | "center_changed"
  | "zoom_changed"
  | "idle"
  | "bounds_changed"
  | "click"
  | "marker_click"
  | "marker_over"
  | "marker_out";

export interface MapClickEvent {
  coordinate: Coordinate;
}

export interface MarkerClickEvent {
  markerId: string;
  coordinate: Coordinate;
}

export type MapEventPayload = {
  center_changed: Coordinate;
  zoom_changed: number;
  idle: MapBounds;
  bounds_changed: MapBounds;
  click: MapClickEvent;
  marker_click: MarkerClickEvent;
  /** 커서가 핀에 닿음·떠남 */
  marker_over: MarkerClickEvent;
  marker_out: MarkerClickEvent;
};

export type MapEventHandler<T extends MapEvent = MapEvent> = (
  payload: MapEventPayload[T],
) => void;
