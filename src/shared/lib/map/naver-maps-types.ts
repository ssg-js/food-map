import type { Coordinate, MapBounds } from "./types";

/**
 * NAVER Maps JavaScript API v3에서 이 서비스가 쓰는 부분만 정의한 타입.
 * https://navermaps.github.io/maps.js.ncp/docs/
 */
export interface NaverLatLng {
  lat(): number;
  lng(): number;
}

export interface NaverLatLngBounds {
  getSW(): NaverLatLng;
  getNE(): NaverLatLng;
}

export interface NaverPoint {
  x: number;
  y: number;
}

export interface NaverMapOptions {
  center: NaverLatLng;
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
  zoomControl?: boolean;
  mapDataControl?: boolean;
  scaleControl?: boolean;
  /** 축척 막대 위치. api.Position 값을 쓴다. */
  scaleControlOptions?: { position: number };
  mapTypeControl?: boolean;
  /** 네이버 지도 로고·저작권 표시. 약관상 숨기지 않는다. */
  logoControl?: boolean;
}

export interface NaverMap {
  setCenter(center: NaverLatLng): void;
  getCenter(): NaverLatLng | null;
  setZoom(zoom: number): void;
  getZoom(): number;
  getBounds(): NaverLatLngBounds | null;
  panTo(center: NaverLatLng): void;
  fitBounds?(
    bounds: NaverLatLngBounds,
    margin?: { top: number; right: number; bottom: number; left: number },
  ): void;
  destroy?(): void;
}

export interface NaverMarkerIcon {
  content: string;
  anchor: NaverPoint;
}

export interface NaverMarker {
  setMap(map: NaverMap | null): void;
  setPosition(position: NaverLatLng): void;
  setTitle(title: string): void;
  setIcon?(icon: NaverMarkerIcon): void;
  setZIndex?(zIndex: number): void;
}

export type NaverListener = unknown;

export interface NaverPointerEvent {
  coord?: NaverLatLng;
  latlng?: NaverLatLng;
}

export interface NaverMapsApi {
  Map: new (container: HTMLElement, options: NaverMapOptions) => NaverMap;
  Marker: new (options: {
    map: NaverMap;
    position: NaverLatLng;
    title?: string;
    icon?: NaverMarkerIcon;
    zIndex?: number;
  }) => NaverMarker;
  LatLng: new (lat: number, lng: number) => NaverLatLng;
  LatLngBounds: new (sw: NaverLatLng, ne: NaverLatLng) => NaverLatLngBounds;
  Point: new (x: number, y: number) => NaverPoint;
  /** 지도 컨트롤 위치 상수 */
  Position: { BOTTOM_LEFT: number };
  Event: {
    addListener(
      target: NaverMap | NaverMarker,
      eventName: string,
      handler: (event?: NaverPointerEvent) => void,
    ): NaverListener;
    removeListener(listener: NaverListener): void;
  };
}

declare global {
  interface Window {
    naver?: { maps?: NaverMapsApi };
    /** 키 인증 실패 시 네이버 지도 스크립트가 부르는 전역 함수 */
    navermap_authFailure?: () => void;
  }
}

export function toNaverLatLng(api: NaverMapsApi, c: Coordinate): NaverLatLng {
  return new api.LatLng(c.latitude, c.longitude);
}

export function fromNaverLatLng(latLng: NaverLatLng): Coordinate {
  return { latitude: latLng.lat(), longitude: latLng.lng() };
}

export function fromNaverBounds(bounds: NaverLatLngBounds): MapBounds {
  return {
    southwest: fromNaverLatLng(bounds.getSW()),
    northeast: fromNaverLatLng(bounds.getNE()),
  };
}
