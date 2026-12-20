"use client";
import {
  LOCATION_BLOCKED_HELP_WEB,
  LOCATION_DENIED_MESSAGE,
  type MapViewport,
  type Place,
} from "@food-map/registration";
import { PointMap } from "./PointMap";
import { useLocationPermission } from "./useLocationPermission";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
/** 지도 오른쪽 확대·축소 버튼 너비(44px)와 여백 */
const MAP_CONTROLS_GUTTER_PX = 64;
export function SelectedPlaceMap({
  apiKey,
  selectedPlace,
  points,
  onSelect,
  mode = "mock",
  searchMode = false,
  fitPoints,
  onViewportChange,
  activeId,
  onHover,
  showLocationMessage = true,
}: {
  apiKey: string;
  searchMode?: boolean;
  /** 핀 목록이 바뀔 때 모두 보이도록 지도를 맞출지. 기본은 searchMode가 아닐 때만 */
  fitPoints?: boolean;
  showLocationMessage?: boolean;
  onViewportChange?: (bounds: MapViewport) => void;
  activeId?: string | null;
  onHover?: (id: string | null) => void;
  points?: Place[];
  onSelect?: (p: Place) => void;
  mode?: "mock" | "live";
  selectedPlace?: Place | null;
}) {
  const [eventPlace, setPlace] = useState<{
    placeId: string;
    name: string;
    location?: { latitude: number; longitude: number };
  } | null>(null);
  const place =
    (selectedPlace === undefined ? eventPlace : selectedPlace) ??
    (!searchMode ? points?.find((p) => p.location) : undefined);
  const [position, setPosition] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
  }>();
  const [centerRevision, setCenterRevision] = useState(0);
  const requestVersion = useRef(0);
  const placeChosen = useRef(false);
  const [locating, setLocating] = useState(true);
  const [message, setMessage] = useState("");
  /** 마지막 위치 요청이 권한 거절로 끝났는지(Permissions API가 없거나 "prompt"로 보이는 브라우저도 있어 따로 기억한다) */
  const [denied, setDenied] = useState(false);
  /** 권한 안내를 펼쳐 둘지. 거절되면 열고, 닫기·검색 시작 시 접는다. */
  const [helpOpen, setHelpOpen] = useState(false);
  const [wasShowingMessage, setWasShowingMessage] =
    useState(showLocationMessage);
  if (wasShowingMessage !== showLocationMessage) {
    setWasShowingMessage(showLocationMessage);
    if (!showLocationMessage) setHelpOpen(false);
  }
  useEffect(() => {
    const select = (event: Event) => {
      const p = (event as CustomEvent).detail;
      if (p && typeof p.placeId === "string" && typeof p.name === "string") {
        placeChosen.current = true;
        requestVersion.current++;
        setLocating(false);
        setPlace(p);
        if (!searchMode) setPosition(null);
        setMessage("");
      }
    };
    window.addEventListener("food-map-place", select);
    return () => window.removeEventListener("food-map-place", select);
  }, [searchMode]);
  /** manual: 사용자가 버튼으로 요청했는지. 그때만 권한 안내를 크게 펼친다(자동 요청이 지도를 가리지 않게). */
  const locate = useCallback((manual = false) => {
    const version = ++requestVersion.current;
    placeChosen.current = false;
    setLocating(true);
    setMessage("현재 위치를 확인하고 있어요.");
    if (!navigator.geolocation) {
      setLocating(false);
      setMessage(
        "이 브라우저에서 위치 정보를 사용할 수 없어 기본 지도를 표시해요.",
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (requestVersion.current !== version) return;
        setCenterRevision((revision) => revision + 1);
        setUserLocation({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
        });
        setPosition({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
        });
        setPlace(null);
        setLocating(false);
        setDenied(false);
        setHelpOpen(false);
        setMessage(
          `현재 위치를 표시했어요. 오차 약 ${Math.round(p.coords.accuracy)}m`,
        );
      },
      (e) => {
        if (requestVersion.current !== version) return;
        setLocating(false);
        const permissionDenied = e.code === e.PERMISSION_DENIED;
        setDenied(permissionDenied);
        setHelpOpen(permissionDenied && manual);
        setMessage(
          permissionDenied
            ? LOCATION_DENIED_MESSAGE
            : "현재 위치를 확인하지 못해 기본 지도를 표시해요. 다시 시도해주세요.",
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }, []);
  // 막혀 있던 권한을 사용자가 브라우저 설정에서 허용하면 바로 현재 위치를 찾는다.
  const permission = useLocationPermission(locate);
  const blocked = denied || permission === "blocked";
  const invalidateLocation = useCallback(() => {
    requestVersion.current++;
  }, []);
  useEffect(() => {
    // Cancel Strict Mode's first scheduled request and ignore callbacks after unmount.
    const timer = setTimeout(() => {
      if (!placeChosen.current) locate();
    }, 0);
    return () => {
      clearTimeout(timer);
      invalidateLocation();
    };
  }, [locate, invalidateLocation]);
  const center = position ??
    (!searchMode ? place?.location : undefined) ?? {
      latitude: 37.5665,
      longitude: 126.978,
    };
  const mapPoints = useMemo(
    () =>
      (!searchMode && position ? [] : points)?.flatMap((p) =>
        p.location ? [{ id: p.placeId, title: p.name, ...p.location }] : [],
      ),
    [points, position, searchMode],
  );
  const q = position
    ? `${position.latitude},${position.longitude}`
    : place
      ? `place_id:${place.placeId}`
      : null;
  const name =
    searchMode && place?.name
      ? place.name
      : position
        ? "현재 위치"
        : (place?.name ?? "기본 지도 · 서울시청");
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 3,
        background: "#f2f4f6",
      }}
    >
      {mode === "mock" || apiKey ? (
        <PointMap
          mode={mode}
          userLocation={userLocation}
          centerRevision={centerRevision}
          showMarker={!!(position || place?.location)}
          points={mapPoints}
          onViewportChange={onViewportChange}
          activeId={activeId}
          onHover={onHover}
          fitToPoints={fitPoints ?? !searchMode}
          onSelect={(id) => {
            const p = points?.find((p) => p.placeId === id);
            if (p) {
              placeChosen.current = true;
              requestVersion.current++;
              setLocating(false);
              setMessage("");
              if (!searchMode) setPosition(null);
              onSelect?.(p);
            }
          }}
          latitude={center.latitude}
          longitude={center.longitude}
          title={name ?? "선택 장소"}
        />
      ) : (
        <div className="placeholder-caption">
          {q
            ? !apiKey
              ? "지도 연결 설정을 확인해주세요."
              : "위치를 확인하지 못했어요. 네이버 지도에서 직접 확인해주세요."
            : "현재 위치를 확인하거나 검색 결과에서 장소를 선택해주세요."}
        </div>
      )}
      <button
        type="button"
        className="button button-primary"
        disabled={locating}
        onClick={() => locate(true)}
        style={{ position: "absolute", right: 16, bottom: 24 }}
      >
        {locating ? "위치 확인 중…" : "현재 위치 표시"}
      </button>
      {blocked && helpOpen ? (
        <div
          className={`location-help${searchMode ? " is-compact" : ""}`}
          role="group"
          aria-label="위치 권한 안내"
        >
          <p role="status">{LOCATION_DENIED_MESSAGE}</p>
          <p>{LOCATION_BLOCKED_HELP_WEB}</p>
          <div className="location-help-actions">
            <button
              type="button"
              className="text-button"
              disabled={locating}
              onClick={() => locate(true)}
            >
              다시 시도
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => setHelpOpen(false)}
            >
              닫기
            </button>
          </div>
        </div>
      ) : (
        message &&
        showLocationMessage && (
          <div
            style={{
              position: "absolute",
              left: 16,
              // 검색 지도에서는 오른쪽 확대·축소 버튼(좁은 화면에서 아래쪽)을 가리지 않게 비워 둔다.
              right: searchMode ? MAP_CONTROLS_GUTTER_PX : 16,
              top: searchMode ? undefined : 16,
              bottom: searchMode ? 74 : undefined,
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "white",
              // 지도 위 안내는 작은 글씨로 띄워 지도와 이름표를 덜 가린다.
              padding: searchMode ? 8 : 10,
              fontSize: searchMode ? 12 : 13,
              lineHeight: searchMode ? "18px" : "20px",
              borderRadius: 12,
              boxShadow: "0 2px 10px rgb(0 0 0 / 10%)",
            }}
          >
            <p
              role="status"
              title={message}
              style={{
                flex: 1,
                minWidth: 0,
                margin: 0,
                whiteSpace: searchMode ? "nowrap" : undefined,
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {message}
            </p>
            {blocked && (
              <button
                type="button"
                className="text-button"
                style={{ flexShrink: 0, fontSize: "inherit" }}
                onClick={() => setHelpOpen(true)}
              >
                허용 방법
              </button>
            )}
          </div>
        )
      )}
      {q && !searchMode && (
        <a
          href={
            position
              ? `https://map.naver.com/p?c=${position.longitude},${position.latitude},17,0,0,0,dh`
              : `https://map.naver.com/p/search/${encodeURIComponent(place!.name)}`
          }
          target="_blank"
          rel="noopener noreferrer"
          style={{
            position: "absolute",
            bottom: 84,
            left: 16,
            background: "white",
            padding: 12,
            borderRadius: 12,
          }}
        >
          네이버 지도에서 보기 ↗
        </a>
      )}
    </div>
  );
}
