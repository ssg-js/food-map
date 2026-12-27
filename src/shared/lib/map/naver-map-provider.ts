import { loadNaverMaps } from "./load-naver-maps";
import type { Marker } from "./marker";
import type { IMapProvider } from "./map-provider";
import { PIN_SIZE } from "./pin-groups";
import { pinHtml, type PinView } from "./pin-view";
import {
  fromNaverBounds,
  fromNaverLatLng,
  toNaverLatLng,
  type NaverListener,
  type NaverMap,
  type NaverMapsApi,
  type NaverMarker,
  type NaverMarkerIcon,
} from "./naver-maps-types";
import type {
  Coordinate,
  MapBounds,
  MapEvent,
  MapEventHandler,
  MapEventPayload,
  MapInitOptions,
} from "./types";

type EventHandlerMap = { [K in MapEvent]: Set<MapEventHandler<K>> };

interface MarkerEntry {
  marker: Marker;
  naverMarker: NaverMarker;
  listeners: NaverListener[];
  /** 마지막으로 그린 아이콘. 같으면 다시 그리지 않는다(다시 그리면 커서 이벤트가 끊긴다). */
  content: string;
}

/** 핀 여러 개를 화면에 맞출 때 가장자리 여백(px) */
const FIT_MARGIN_PX = 48;
const PIN_COLOR = "#3182f6";
const PIN_ACTIVE_COLOR = "#1b64da";

/** 핀 모양. 마커 종류와 강조 여부에 따라 크기와 색이 다르다. */
export function markerIcon(
  api: NaverMapsApi,
  kind: Marker["kind"],
  active: boolean,
  pin?: PinView,
): NaverMarkerIcon {
  if (pin)
    return {
      content: `<div class="map-pin" data-marker-kind="place" data-active="${active}">${pinHtml(pin)}</div>`,
      anchor: new api.Point(PIN_SIZE / 2, PIN_SIZE / 2),
    };
  const halo = kind === "user-location-halo";
  const location = kind === "user-location";
  const size = halo ? 34 : location ? 14 : active ? 22 : 18;
  const color = active ? PIN_ACTIVE_COLOR : PIN_COLOR;
  const style = [
    `width:${size}px`,
    `height:${size}px`,
    "border-radius:50%",
    `background:${halo ? "rgba(49,130,246,0.16)" : color}`,
    `border:${halo ? 0 : location ? 3 : 2}px solid #fff`,
    halo ? "" : "box-shadow:0 1px 4px rgba(0,0,0,0.3)",
    "box-sizing:border-box",
  ]
    .filter(Boolean)
    .join(";");
  return {
    content: `<div data-marker-kind="${kind ?? "place"}" data-active="${active}" style="${style}"></div>`,
    anchor: new api.Point(size / 2, size / 2),
  };
}

/** NAVER Maps JavaScript API v3 어댑터. IMapProvider로 지도 SDK를 감싼다. */
export class NaverMapProvider implements IMapProvider {
  private api: NaverMapsApi | null = null;
  private map: NaverMap | null = null;
  private initializationVersion = 0;
  private center: Coordinate = { latitude: 37.5665, longitude: 126.978 };
  private zoom = 13;
  private activeId: string | null = null;
  private markers = new Map<string, MarkerEntry>();
  private mapListeners: NaverListener[] = [];
  private handlers: EventHandlerMap = {
    center_changed: new Set(),
    zoom_changed: new Set(),
    idle: new Set(),
    bounds_changed: new Set(),
    click: new Set(),
    marker_click: new Set(),
    marker_over: new Set(),
    marker_out: new Set(),
  };

  async initialize(
    container: HTMLElement,
    options: MapInitOptions,
  ): Promise<void> {
    const version = ++this.initializationVersion;
    const api = await loadNaverMaps();
    // 불러오는 동안 destroy되거나 다시 초기화되었으면 이 결과는 버린다.
    if (version !== this.initializationVersion) return;
    this.api = api;
    this.center = options.center;
    this.zoom = options.zoom;
    this.map = new api.Map(container, {
      center: toNaverLatLng(api, options.center),
      zoom: options.zoom,
      // 값이 없는 키를 undefined로 넘기면 네이버 지도의 확대 수준이 null이 되어 빈 지도가 된다.
      ...(options.minZoom === undefined ? {} : { minZoom: options.minZoom }),
      ...(options.maxZoom === undefined ? {} : { maxZoom: options.maxZoom }),
      zoomControl: false,
      mapDataControl: false,
      // 네이버 지도처럼 현재 확대 수준의 실제 거리(예: 100m)를 막대로 보인다.
      // 오른쪽 아래는 '현재 위치 표시' 버튼 자리라 네이버 로고가 있는 왼쪽 아래에 둔다.
      scaleControl: true,
      scaleControlOptions: { position: api.Position.BOTTOM_LEFT },
      mapTypeControl: false,
    });
    this.bindMapEvents();
  }

  destroy(): void {
    this.initializationVersion++;
    this.clearMarkers();
    for (const listener of this.mapListeners)
      this.api?.Event.removeListener(listener);
    this.mapListeners = [];
    this.map?.destroy?.();
    this.map = null;
    this.api = null;
  }

  isInitialized(): boolean {
    return this.map !== null && this.api !== null;
  }

  setCenter(center: Coordinate): void {
    this.center = center;
    if (this.api) this.map?.setCenter(toNaverLatLng(this.api, center));
  }

  getCenter(): Coordinate {
    const center = this.map?.getCenter();
    return center ? fromNaverLatLng(center) : { ...this.center };
  }

  setZoom(zoom: number): void {
    this.zoom = zoom;
    this.map?.setZoom(zoom);
  }

  getZoom(): number {
    return this.map?.getZoom() ?? this.zoom;
  }

  getBounds(): MapBounds | null {
    const bounds = this.map?.getBounds();
    return bounds ? fromNaverBounds(bounds) : null;
  }

  panTo(center: Coordinate): void {
    this.center = center;
    if (this.api) this.map?.panTo(toNaverLatLng(this.api, center));
  }

  fitPoints(points: Coordinate[]): void {
    if (points.length < 2 || !this.api) return;
    const sw = new this.api.LatLng(
      Math.min(...points.map((p) => p.latitude)),
      Math.min(...points.map((p) => p.longitude)),
    );
    const ne = new this.api.LatLng(
      Math.max(...points.map((p) => p.latitude)),
      Math.max(...points.map((p) => p.longitude)),
    );
    this.map?.fitBounds?.(new this.api.LatLngBounds(sw, ne), {
      top: FIT_MARGIN_PX,
      right: FIT_MARGIN_PX,
      bottom: FIT_MARGIN_PX,
      left: FIT_MARGIN_PX,
    });
  }

  addMarker(marker: Marker): void {
    if (!this.map || !this.api) return;
    const api = this.api;
    const active = marker.id === this.activeId;
    const icon = markerIcon(api, marker.kind, active, marker.pin);
    const naverMarker = new api.Marker({
      map: this.map,
      position: toNaverLatLng(api, marker.coordinate),
      title: marker.title,
      icon,
      zIndex: this.zIndexOf(marker, active),
    });
    const listen = (
      name: string,
      event: "marker_click" | "marker_over" | "marker_out",
    ) =>
      api.Event.addListener(naverMarker, name, () => {
        if (marker.kind?.startsWith("user-location")) return;
        this.emit(event, {
          markerId: marker.id,
          coordinate: marker.coordinate,
        });
      });
    const listeners = [
      listen("click", "marker_click"),
      listen("mouseover", "marker_over"),
      listen("mouseout", "marker_out"),
    ];
    this.markers.set(marker.id, {
      marker,
      naverMarker,
      listeners,
      content: icon.content,
    });
  }

  updateMarker(marker: Marker): void {
    const entry = this.markers.get(marker.id);
    if (!entry || !this.api) {
      this.addMarker(marker);
      return;
    }
    entry.marker = marker;
    entry.naverMarker.setPosition(toNaverLatLng(this.api, marker.coordinate));
    entry.naverMarker.setTitle(marker.title ?? "");
    this.draw(entry, marker.id === this.activeId);
  }

  /** 마커 하나를 강조한다. 카메라는 움직이지 않고 마커도 다시 만들지 않는다. */
  highlightMarker(id: string | null): void {
    this.activeId = id;
    if (!this.api) return;
    for (const [key, entry] of this.markers) {
      const active =
        key === id && !entry.marker.kind?.startsWith("user-location");
      this.draw(entry, active);
    }
  }

  private draw(entry: MarkerEntry, active: boolean): void {
    if (!this.api) return;
    const { kind, pin } = entry.marker;
    const icon = markerIcon(this.api, kind, active, pin);
    if (icon.content === entry.content) return;
    entry.content = icon.content;
    entry.naverMarker.setIcon?.(icon);
    entry.naverMarker.setZIndex?.(this.zIndexOf(entry.marker, active));
  }

  removeMarker(markerId: string): void {
    const entry = this.markers.get(markerId);
    if (!entry) return;
    for (const listener of entry.listeners)
      this.api?.Event.removeListener(listener);
    entry.naverMarker.setMap(null);
    this.markers.delete(markerId);
  }

  clearMarkers(): void {
    for (const id of [...this.markers.keys()]) this.removeMarker(id);
  }

  getMarkers(): Marker[] {
    return Array.from(this.markers.values(), ({ marker }) => marker);
  }

  on<T extends MapEvent>(event: T, handler: MapEventHandler<T>): void {
    this.handlers[event].add(handler);
  }

  off<T extends MapEvent>(event: T, handler: MapEventHandler<T>): void {
    this.handlers[event].delete(handler);
  }

  private zIndexOf(marker: Marker, active: boolean): number {
    if (marker.kind === "user-location") return 200;
    if (marker.kind === "user-location-halo") return 199;
    return active ? 100 : 1;
  }

  private bindMapEvents(): void {
    const { map, api } = this;
    if (!map || !api) return;
    const on = (
      name: string,
      handler: Parameters<NaverMapsApi["Event"]["addListener"]>[2],
    ) => api.Event.addListener(map, name, handler);
    this.mapListeners = [
      on("center_changed", () => {
        this.center = this.getCenter();
        this.emit("center_changed", this.center);
      }),
      on("zoom_changed", () => {
        this.zoom = this.getZoom();
        this.emit("zoom_changed", this.zoom);
      }),
      on("bounds_changed", () => {
        const bounds = this.getBounds();
        if (bounds) this.emit("bounds_changed", bounds);
      }),
      on("idle", () => {
        const bounds = this.getBounds();
        if (bounds) this.emit("idle", bounds);
      }),
      on("click", (event) => {
        const point = event?.coord ?? event?.latlng;
        if (point) this.emit("click", { coordinate: fromNaverLatLng(point) });
      }),
    ];
  }

  private emit<T extends MapEvent>(
    event: T,
    payload: MapEventPayload[T],
  ): void {
    for (const handler of this.handlers[event]) handler(payload);
  }
}
