"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  inViewport,
  viewportFromCenter,
  wrapLongitude,
} from "@food-map/registration";
import type { PointProps } from "./PointMap";
import { pinHtml, worldWidth } from "@/shared/lib/map";
import { fitCamera } from "./fit-points";
import { PinGroupList } from "./PinGroupList";
import { usePinGroups } from "./usePinGroups";
import { usePinPopup } from "./usePinPopup";
export function MockPointMap(props: PointProps) {
  const { onViewportChange } = props;
  const element = useRef<HTMLDivElement>(null),
    drag = useRef<{
      x: number;
      y: number;
      latitude: number;
      longitude: number;
    } | null>(null);
  const [camera, setCamera] = useState({
      latitude: props.latitude,
      longitude: props.longitude,
      zoom: 14,
    }),
    [size, setSize] = useState({ width: 800, height: 480 });
  const bounds = useMemo(
    () => viewportFromCenter(camera, camera.zoom, size.width, size.height),
    [camera, size],
  );
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0 && entry.contentRect.height > 0)
        setSize((old) =>
          old.width === entry.contentRect.width &&
          old.height === entry.contentRect.height
            ? old
            : {
                width: entry.contentRect.width,
                height: entry.contentRect.height,
              },
        );
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    onViewportChange?.(bounds);
  }, [bounds, onViewportChange]);
  // 네이버 지도와 같이, 핀 구성이 바뀔 때만 모든 핀이 보이도록 카메라를 맞춘다.
  // 렌더 중 이전 값과 비교해 조정한다(effect에서 setState하지 않는다). 지도 크기가 처음 측정될 때도 다시 맞춘다.
  const { fitToPoints, points } = props;
  const [fitted, setFitted] = useState<{
    points: PointProps["points"];
    width: number;
    height: number;
  } | null>(null);
  if (
    fitToPoints &&
    points?.length &&
    (fitted?.points !== points ||
      fitted.width !== size.width ||
      fitted.height !== size.height)
  ) {
    setFitted({ points, width: size.width, height: size.height });
    const next = fitCamera(points, size.width, size.height);
    if (next) setCamera(next);
  }
  const items = usePinGroups(
    points,
    worldWidth(bounds.west, bounds.east, size.width),
    props.ratings,
    props.activeId,
  );
  const popup = usePinPopup();
  const openGroup = items.find((i) => i.group.id === popup.openId)?.group;
  const width = (bounds.east - bounds.west + 360) % 360 || 360;
  const presets = [
    { name: "성수", latitude: 37.5455, longitude: 127.0543 },
    { name: "강남", latitude: 37.4979, longitude: 127.0276 },
    { name: "서울시청", latitude: 37.5665, longitude: 126.978 },
  ];
  return (
    <div
      ref={element}
      role="region"
      aria-label={`${props.title} 지도`}
      data-testid="mock-map-surface"
      data-map-status="ready"
      data-latitude={camera.latitude}
      data-longitude={camera.longitude}
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        touchAction: "none",
        background:
          "repeating-linear-gradient(35deg,#e8edf1 0px,#e8edf1 65px,white 65px,white 80px)",
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button, .pin-list")) return;
        popup.close();
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          latitude: camera.latitude,
          longitude: camera.longitude,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const start = drag.current;
        if (!start) return;
        setCamera((c) => ({
          ...c,
          latitude: Math.max(
            -84,
            Math.min(
              84,
              start.latitude +
                ((e.clientY - start.y) * (bounds.north - bounds.south)) /
                  size.height,
            ),
          ),
          longitude: wrapLongitude(
            start.longitude - ((e.clientX - start.x) * width) / size.width,
          ),
        }));
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      <div className="mock-map-caption">
        <strong>
          {props.onViewportChange ? "현재 지도 범위" : props.title}
        </strong>
        <span>모의 지도 · 실제 지도가 아니에요</span>
        <small>드래그로 이동 · 확대/축소 가능</small>
      </div>
      <div aria-label="지도 핀">
        {items
          .filter(({ group }) => inViewport(group, bounds))
          .map(({ group, pin, active }) => {
            const single = group.members.length === 1;
            return (
              <button
                key={group.id}
                aria-label={
                  single ? `${pin.name} 핀` : `${pin.name} 외 ${pin.more}곳 핀`
                }
                aria-expanded={single ? undefined : popup.openId === group.id}
                data-place-id={group.id}
                data-latitude={group.latitude}
                data-longitude={group.longitude}
                data-highlighted={active}
                className="search-map-pin map-pin"
                data-active={active}
                style={{
                  left: `${(((group.longitude - bounds.west + 360) % 360) / width) * 100}%`,
                  top: `${((bounds.north - group.latitude) / (bounds.north - bounds.south)) * 100}%`,
                  zIndex: active ? 20 : 10,
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType !== "mouse") return;
                  if (single) props.onHover?.(group.id);
                  else popup.hover(group.id);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType !== "mouse") return;
                  if (single) props.onHover?.(null);
                  else popup.leave();
                }}
                onFocus={() => single && props.onHover?.(group.id)}
                onBlur={() => single && props.onHover?.(null)}
                onClick={() => {
                  if (!single) return popup.pin(group.id);
                  popup.close();
                  props.onSelect?.(group.id);
                }}
                title={single ? pin.name : undefined}
                dangerouslySetInnerHTML={{ __html: pinHtml(pin) }}
              />
            );
          })}
      </div>
      {props.userLocation && inViewport(props.userLocation, bounds) && (
        <div
          role="img"
          aria-label="현재 위치"
          data-testid="current-location-marker"
          data-latitude={props.userLocation.latitude}
          data-longitude={props.userLocation.longitude}
          className="mock-location-dot"
          style={{
            left: `${(((props.userLocation.longitude - bounds.west + 360) % 360) / width) * 100}%`,
            top: `${((bounds.north - props.userLocation.latitude) / (bounds.north - bounds.south)) * 100}%`,
            zIndex: 30,
            pointerEvents: "none",
          }}
        />
      )}
      {!props.points?.length &&
        !props.userLocation &&
        props.showMarker !== false &&
        inViewport(
          { latitude: props.latitude, longitude: props.longitude },
          bounds,
        ) && (
          <div
            aria-label={props.title}
            role="img"
            className="search-map-pin is-plain"
            style={{
              left: `${(((props.longitude - bounds.west + 360) % 360) / width) * 100}%`,
              top: `${((bounds.north - props.latitude) / (bounds.north - bounds.south)) * 100}%`,
              transform: "translate(-50%,-50%)",
            }}
          >
            1
          </div>
        )}
      {openGroup && inViewport(openGroup, bounds) && (
        <PinGroupList
          key={openGroup.id}
          members={openGroup.members}
          ratings={props.ratings}
          x={
            (((openGroup.longitude - bounds.west + 360) % 360) / width) *
            size.width
          }
          y={
            ((bounds.north - openGroup.latitude) /
              (bounds.north - bounds.south)) *
            size.height
          }
          onSelect={(id) => {
            popup.close();
            props.onSelect?.(id);
          }}
          onClose={popup.close}
          onEnter={popup.keep}
          onLeave={popup.leave}
        />
      )}
      <div className="mock-map-zoom">
        <button
          aria-label="지도 확대"
          onClick={() =>
            setCamera((c) => ({ ...c, zoom: Math.min(19, c.zoom + 1) }))
          }
        >
          ＋
        </button>
        <button
          aria-label="지도 축소"
          onClick={() =>
            setCamera((c) => ({ ...c, zoom: Math.max(3, c.zoom - 1) }))
          }
        >
          −
        </button>
      </div>
      <div className="mock-map-presets">
        {presets.map((p) => (
          <button
            key={p.name}
            onClick={() => setCamera({ ...p, zoom: 14 })}
            aria-label={`모의 지도 ${p.name}${p.name === "강남" ? "으로" : "로"} 이동`}
          >
            {p.name}
          </button>
        ))}
      </div>
    </div>
  );
}
