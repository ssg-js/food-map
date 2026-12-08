import type { Coordinate, MapBounds } from "./types";

export interface GoogleLatLngLiteral {
  lat: number;
  lng: number;
}

export interface GoogleMapOptions {
  center: GoogleLatLngLiteral;
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
  disableDefaultUI?: boolean;
  clickableIcons?: boolean;
  gestureHandling?: "greedy" | "cooperative" | "auto" | "none";
}

export interface GoogleMapsEventListener {
  remove(): void;
}

export interface GoogleMapMouseEvent {
  latLng: {
    lat(): number;
    lng(): number;
  } | null;
  /** 가게 아이콘(POI)을 눌렀을 때만 있는 Google Place ID (IconMouseEvent) */
  placeId?: string | null;
  /** 기본 동작(Google 정보 창)을 막는다. IconMouseEvent에만 있다. */
  stop?: () => void;
}

export interface GoogleMap {
  fitBounds?(
    bounds: { north: number; south: number; east: number; west: number },
    padding: number,
  ): void;
  setCenter(center: GoogleLatLngLiteral): void;
  getCenter(): {
    lat(): number;
    lng(): number;
  } | null;
  setZoom(zoom: number): void;
  getZoom(): number | undefined;
  getBounds(): {
    getNorthEast(): {
      lat(): number;
      lng(): number;
    };
    getSouthWest(): {
      lat(): number;
      lng(): number;
    };
  } | null;
  panTo(center: GoogleLatLngLiteral): void;
}

export interface GoogleMarker {
  setIcon?(icon: {
    path: number;
    scale: number;
    fillColor: string;
    fillOpacity: number;
    strokeColor: string;
    strokeWeight: number;
  }): void;
  setZIndex?(z: number): void;
  setMap(map: GoogleMap | null): void;
  setPosition(position: GoogleLatLngLiteral): void;
  setTitle(title: string): void;
  addListener(eventName: "click", handler: () => void): GoogleMapsEventListener;
}

export interface GoogleMapsApi {
  Map: new (container: HTMLElement, options: GoogleMapOptions) => GoogleMap;
  Marker: new (options: {
    map: GoogleMap;
    position: GoogleLatLngLiteral;
    title?: string;
  }) => GoogleMarker;
  event: {
    addListener(
      target: GoogleMap,
      eventName: "center_changed" | "zoom_changed" | "idle" | "bounds_changed",
      handler: () => void,
    ): GoogleMapsEventListener;
    addListener(
      target: GoogleMap,
      eventName: "click",
      handler: (event: GoogleMapMouseEvent) => void,
    ): GoogleMapsEventListener;
  };
}

declare global {
  interface Window {
    gm_authFailure?: () => void;
    google?: {
      maps?: GoogleMapsApi;
    };
  }
}

export function toGoogleLatLng(coordinate: Coordinate): GoogleLatLngLiteral {
  return {
    lat: coordinate.latitude,
    lng: coordinate.longitude,
  };
}

export function fromGoogleLatLng(latLng: {
  lat(): number;
  lng(): number;
}): Coordinate {
  return {
    latitude: latLng.lat(),
    longitude: latLng.lng(),
  };
}

export function fromGoogleLatLngBounds(bounds: {
  getNorthEast(): {
    lat(): number;
    lng(): number;
  };
  getSouthWest(): {
    lat(): number;
    lng(): number;
  };
}): MapBounds {
  return {
    northeast: fromGoogleLatLng(bounds.getNorthEast()),
    southwest: fromGoogleLatLng(bounds.getSouthWest()),
  };
}
