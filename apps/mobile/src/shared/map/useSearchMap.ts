import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type RegistrationController,
  type SearchMapEvent,
  type SearchMapState,
} from "@food-map/registration";
import { useCurrentLocation } from "../useCurrentLocation";
export function useSearchMap(flow: RegistrationController) {
  const [center, setCenter] = useState({
      latitude: 37.5665,
      longitude: 126.978,
    }),
    [located, setLocated] = useState(false);
  const [centerRevision, setCenterRevision] = useState(0);
  /** 지도 범위가 확정될 때마다 늘어난다. 위치 안내가 사라질 시간을 다시 잰다. */
  const [settleKey, setSettleKey] = useState(0);
  const restored = useRef<() => void>(() => {});
  const { requestPosition, locating, message, blocked, openSettings } =
    useCurrentLocation(() => restored.current());
  const locate = useCallback(async () => {
    const p = await requestPosition();
    if (p) {
      setCenter(p);
      setCenterRevision((revision) => revision + 1);
      setLocated(true);
    }
  }, [requestPosition]);
  useEffect(() => {
    restored.current = () => void locate();
  }, [locate]);
  useEffect(() => {
    const timer = setTimeout(() => {
      void locate();
    }, 0);
    return () => clearTimeout(timer);
  }, [locate]);
  const state = useMemo<SearchMapState>(
    () => ({
      type: "map-state",
      center,
      centerRevision,
      userLocation: located ? center : undefined,
      title:
        flow.selectedPlace?.name ||
        (located ? "현재 위치" : "기본 지도 · 서울시청"),
      points: flow.search.data || [],
      activeId: flow.hoveredId ?? flow.selectedPlace?.placeId ?? null,
      fitPoints: !!flow.searchArea,
    }),
    [
      center,
      centerRevision,
      located,
      flow.selectedPlace,
      flow.search.data,
      flow.searchArea,
      flow.hoveredId,
    ],
  );
  const receive = useCallback(
    (event: SearchMapEvent) => {
      if (event.type === "viewport") {
        setSettleKey((key) => key + 1);
        flow.setViewport(event.bounds);
      }
      if (event.type === "hover") flow.setHoveredId(event.id);
      if (event.type === "select") {
        const p = flow.search.data?.find((p) => p.placeId === event.id);
        if (p) flow.selectPlace(p);
      }
    },
    [flow],
  );
  const latest = useRef({ state, receive });
  useEffect(() => {
    latest.current = { state, receive };
  }, [state, receive]);
  return {
    state,
    receive,
    latest,
    locate,
    locating,
    message,
    settleKey,
    blocked,
    openSettings,
  };
}
