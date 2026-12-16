"use client";
import { useEffect, useRef, useState } from "react";
import { MockPointMap } from "./MockPointMap";
import type { Marker } from "@/shared/lib/map";
import type { MapCoordinate, MapViewport } from "@food-map/registration";
import { NAVER_AUTH_FAILURE_EVENT, NaverMapProvider } from "@/shared/lib/map";
export type MapPoint = {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
};
export type PointProps = {
  onViewportChange?: (bounds: MapViewport) => void;
  activeId?: string | null;
  onHover?: (id: string | null) => void;
  fitToPoints?: boolean;
  latitude: number;
  longitude: number;
  title: string;
  mode?: "mock" | "live";
  showMarker?: boolean;
  userLocation?: MapCoordinate;
  centerRevision?: number;
  points?: MapPoint[];
  onSelect?: (id: string) => void;
};
function LivePointMap({
  latitude,
  longitude,
  title,
  points,
  onSelect,
  showMarker = true,
  userLocation,
  centerRevision,
  onViewportChange,
  activeId,
  fitToPoints = true,
}: PointProps) {
  const container = useRef<HTMLDivElement>(null),
    provider = useRef<NaverMapProvider | null>(null),
    initial = useRef({ latitude, longitude });
  const [ready, setReady] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (!container.current) return;
    let active = true;
    const map = new NaverMapProvider();
    provider.current = map;
    void map
      .initialize(container.current, { center: initial.current, zoom: 16 })
      .then(() => {
        if (active) setReady(true);
      })
      .catch(() => {
        if (active)
          setError(
            "지도를 불러오지 못했어요. 네트워크와 네이버 지도 Client ID(NEXT_PUBLIC_NAVER_MAP_KEY_ID)를 확인해주세요.",
          );
      });
    return () => {
      active = false;
      map.destroy();
      provider.current = null;
    };
  }, []);
  useEffect(() => {
    const fail = () =>
      setError(
        "네이버 지도 인증에 실패했어요. 네이버 클라우드 콘솔의 Maps Application에서 Web 서비스 URL에 현재 주소를 등록했는지 확인해주세요.",
      );
    window.addEventListener(NAVER_AUTH_FAILURE_EVENT, fail);
    return () => window.removeEventListener(NAVER_AUTH_FAILURE_EVENT, fail);
  }, []);
  useEffect(() => {
    if (ready) provider.current?.panTo({ latitude, longitude });
  }, [ready, latitude, longitude, centerRevision]);
  useEffect(() => {
    if (!ready || !provider.current) return;
    const map = provider.current;
    const markers: Marker[] = (points || []).map((p) => ({
      id: p.id,
      coordinate: { latitude: p.latitude, longitude: p.longitude },
      title: p.title,
    }));
    if (!markers.length && showMarker && !userLocation)
      markers.push({
        id: "selected-place",
        coordinate: { latitude, longitude },
        title,
      });
    if (userLocation) {
      markers.push({
        id: "current-user-location-halo",
        kind: "user-location-halo",
        coordinate: userLocation,
        title: "현재 위치",
      });
      markers.push({
        id: "current-user-location",
        kind: "user-location",
        coordinate: userLocation,
        title: "현재 위치",
      });
    }
    const ids = new Set(markers.map((m) => m.id));
    for (const m of map.getMarkers())
      if (!ids.has(m.id)) map.removeMarker(m.id);
    for (const marker of markers) map.updateMarker(marker);
    map.highlightMarker(activeId || null);
  }, [
    ready,
    points,
    showMarker,
    userLocation,
    title,
    latitude,
    longitude,
    activeId,
  ]);
  // 핀 목록이 바뀔 때만 카메라를 맞춘다. hover·선택 강조로 다시 맞추면 사용자가 옮긴 지도가 되돌아간다.
  // points는 호출하는 쪽에서 useMemo로 고정한다(SelectedPlaceMap, useSavedOnMap).
  useEffect(() => {
    if (ready && fitToPoints && points?.length)
      provider.current?.fitPoints(points);
  }, [ready, fitToPoints, points]);
  useEffect(() => {
    const map = provider.current;
    if (!ready || !map || !onViewportChange) return;
    const report = () => {
      const b = map.getBounds();
      if (b)
        onViewportChange({
          south: b.southwest.latitude,
          west: b.southwest.longitude,
          north: b.northeast.latitude,
          east: b.northeast.longitude,
        });
    };
    let frame = 0;
    const changed = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(report);
    };
    map.on("idle", report);
    map.on("bounds_changed", changed);
    report();
    return () => {
      cancelAnimationFrame(frame);
      map.off("idle", report);
      map.off("bounds_changed", changed);
    };
  }, [ready, onViewportChange]);
  useEffect(() => {
    const map = provider.current;
    if (!ready || !map) return;
    const click = (e: { markerId: string }) => onSelect?.(e.markerId);
    map.on("marker_click", click);
    return () => map.off("marker_click", click);
  }, [ready, onSelect]);
  return (
    <div
      role="region"
      aria-label={`${title} 지도`}
      data-map-status={error ? "error" : ready ? "ready" : "loading"}
      data-latitude={latitude}
      data-longitude={longitude}
      style={{ position: "absolute", inset: 0 }}
    >
      <div ref={container} style={{ position: "absolute", inset: 0 }} />
      {!ready && !error && (
        <p role="status" className="map-location-status loading">
          지도를 불러오고 있어요.
        </p>
      )}
      {error && (
        <p role="alert" className="map-location-status error">
          {error}
        </p>
      )}
    </div>
  );
}

/** 모드에 따라 네이버 지도(live) 또는 모의 지도(mock)를 보여준다. */
export function PointMap(props: PointProps) {
  if (props.mode !== "live")
    return (
      <MockPointMap
        key={`${props.latitude}:${props.longitude}:${props.centerRevision ?? 0}`}
        {...props}
      />
    );
  return <LivePointMap {...props} />;
}
