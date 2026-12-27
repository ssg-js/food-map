"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { foodIcon, PIN_SIZE, type PinPoint } from "@/shared/lib/map";

/** 핀 오른쪽 위의 +N 배지를 가리지 않는 간격 */
const GAP_PX = 22;
const EDGE_PX = 8;
const MAX_WIDTH_PX = 240;
const MIN_WIDTH_PX = 150;
const MAX_HEIGHT_PX = 260;
const MIN_HEIGHT_PX = 120;

/** 지도 위에 떠 있는 검색창·시트(`data-map-overlay`)를 피해 쓸 수 있는 세로 범위 */
function freeRange(host: DOMRect, left: number, right: number) {
  let top = 0;
  let bottom = host.height;
  for (const node of document.querySelectorAll("[data-map-overlay]")) {
    const r = node.getBoundingClientRect();
    if (r.right - host.left <= left || r.left - host.left >= right) continue;
    if (r.top - host.top < host.height / 4)
      top = Math.max(top, r.bottom - host.top);
    else bottom = Math.min(bottom, r.top - host.top);
  }
  return bottom - top >= MIN_HEIGHT_PX
    ? { top, bottom }
    : { top: 0, bottom: host.height };
}

/**
 * 겹친 핀의 가게 목록. 핀 오른쪽에 뜨고, 자리가 없으면 왼쪽에 뜬다.
 * 양쪽 모두 좁으면 화면 안으로 밀어 넣는다.
 */
export function PinGroupList({
  members,
  ratings,
  x,
  y,
  onSelect,
  onClose,
  onEnter,
  onLeave,
}: {
  members: readonly PinPoint[];
  ratings?: Readonly<Record<string, number | null>>;
  /** 지도 안에서 핀 중심의 위치(px) */
  x: number;
  y: number;
  onSelect: (id: string) => void;
  onClose: () => void;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{
    left: number;
    top: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    const host = node?.offsetParent?.getBoundingClientRect();
    if (!node || !host) return;
    const offset = PIN_SIZE / 2 + GAP_PX;
    const right = host.width - EDGE_PX - (x + offset);
    const left = x - offset - EDGE_PX;
    const onRight = right >= MIN_WIDTH_PX || right >= left;
    const width = Math.max(
      MIN_WIDTH_PX,
      Math.min(MAX_WIDTH_PX, onRight ? right : left),
    );
    const start = Math.max(
      EDGE_PX,
      Math.min(
        host.width - EDGE_PX - width,
        onRight ? x + offset : x - offset - width,
      ),
    );
    const range = freeRange(host, start, start + width);
    const maxHeight = Math.min(
      MAX_HEIGHT_PX,
      range.bottom - range.top - EDGE_PX * 2,
    );
    const height = Math.min(maxHeight, node.scrollHeight);
    setBox({
      left: start,
      width,
      maxHeight,
      top: Math.max(
        range.top + EDGE_PX,
        Math.min(range.bottom - EDGE_PX - height, y - PIN_SIZE),
      ),
    });
  }, [x, y, members]);
  return (
    <div
      ref={ref}
      className="pin-list"
      role="group"
      aria-label={`겹친 맛집 ${members.length}곳`}
      style={box ?? { visibility: "hidden", width: MAX_WIDTH_PX }}
      onPointerEnter={onEnter}
      onPointerLeave={(e) => e.pointerType === "mouse" && onLeave()}
    >
      <div className="pin-list-head">
        <strong>맛집 {members.length}곳</strong>
        <button type="button" onClick={onClose} aria-label="겹친 맛집 닫기">
          ✕
        </button>
      </div>
      <ul>
        {members.map((p) => {
          const rating = ratings?.[p.id];
          return (
            <li key={p.id}>
              <button type="button" onClick={() => onSelect(p.id)}>
                <span aria-hidden="true">{foodIcon(p.category)}</span>
                <span className="pin-list-name">{p.title}</span>
                {rating ? (
                  <span
                    className="pin-list-rating"
                    aria-label={`별점 ${rating}점`}
                  >
                    ★{rating.toFixed(1)}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
