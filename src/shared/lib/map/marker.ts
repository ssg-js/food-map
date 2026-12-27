import type { PinView } from "./pin-view";
import type { Coordinate } from "./types";

export interface Marker {
  id: string;
  kind?: "place" | "user-location" | "user-location-halo";
  coordinate: Coordinate;
  title?: string;
  description?: string;
  /** 가게 핀의 모양. 없으면 작은 점으로 그린다. */
  pin?: PinView;
}
