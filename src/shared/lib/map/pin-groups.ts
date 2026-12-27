import type { Coordinate } from "./types";

/**
 * 화면에서 겹치는 핀을 하나로 묶고 이름표를 놓을 자리를 정한다. docs/features/map-pins.md
 * 지도 SDK와 무관한 순수 계산이라 네이버 지도와 모의 지도가 함께 쓴다.
 */
export interface PinPoint extends Coordinate {
  id: string;
  title: string;
  category?: string;
}
export interface PinGroup<T extends PinPoint = PinPoint> {
  /** 묶음의 첫 가게 id. 지도를 옮겨도 바뀌지 않는다. */
  id: string;
  /** 핀을 놓을 좌표(첫 가게) */
  latitude: number;
  longitude: number;
  /** 겹친 가게들. 받은 순서(앞이 우선)를 지킨다. */
  members: T[];
}

/** 핀 동그라미 지름(px) */
export const PIN_SIZE = 28;
/** 핀 중심 사이가 이보다 가까우면 겹친 것으로 본다. */
export const PIN_OVERLAP_PX = PIN_SIZE + 2;
const LABEL_FONT_PX = 12;
const LABEL_HEIGHT_PX = 16;
const LABEL_MAX_WIDTH_PX = 120;
const MAX_MERCATOR_LATITUDE = 85;

/** 지도 가로 폭(px)과 경도 범위로 구한 전체 세계 지도의 폭(px). 확대 수준을 뜻한다. */
export function worldWidth(west: number, east: number, widthPx: number) {
  const degrees = (east - west + 360) % 360 || 360;
  return (widthPx * 360) / degrees;
}

/** 좌표를 웹 메르카토르 픽셀로 바꾼다. */
export function toWorldPixel(c: Coordinate, world: number) {
  const latitude = Math.max(
    -MAX_MERCATOR_LATITUDE,
    Math.min(MAX_MERCATOR_LATITUDE, c.latitude),
  );
  const sin = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((c.longitude + 180) / 360) * world,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world,
  };
}

/** 앞에 있는 가게부터 놓으면서, 이미 놓인 핀과 겹치면 그중 가장 가까운 핀에 묶는다. */
export function groupPins<T extends PinPoint>(
  points: readonly T[],
  world: number,
): PinGroup<T>[] {
  const placed: { group: PinGroup<T>; x: number; y: number }[] = [];
  for (const point of points) {
    const { x, y } = toWorldPixel(point, world);
    let nearest: (typeof placed)[number] | null = null;
    let nearestDistance = PIN_OVERLAP_PX;
    for (const other of placed) {
      const distance = Math.hypot(other.x - x, other.y - y);
      if (distance < nearestDistance) {
        nearest = other;
        nearestDistance = distance;
      }
    }
    if (nearest) nearest.group.members.push(point);
    else
      placed.push({
        x,
        y,
        group: {
          id: point.id,
          latitude: point.latitude,
          longitude: point.longitude,
          members: [point],
        },
      });
  }
  return placed.map((p) => p.group);
}

/** 이름표의 대략적인 폭. 한글은 한 글자가 글자 크기만큼, 영문·숫자는 절반쯤 차지한다. */
function labelWidth(text: string) {
  let width = 0;
  for (const char of text)
    width += char.charCodeAt(0) < 128 ? LABEL_FONT_PX * 0.6 : LABEL_FONT_PX;
  return Math.min(LABEL_MAX_WIDTH_PX, width);
}

/**
 * 이름표를 보여줄 묶음의 id. 앞의 묶음부터 놓고, 다른 핀이나 이미 놓인 이름표를 가리면 숨긴다.
 * 숨긴 이름은 핀에 커서를 대거나 고르면 보인다(CSS).
 */
export function visibleLabels(
  groups: readonly PinGroup[],
  world: number,
  labelOf: (group: PinGroup) => string,
): Set<string> {
  const pins = groups.map((g) => ({ id: g.id, ...toWorldPixel(g, world) }));
  const boxes: { left: number; right: number; top: number; bottom: number }[] =
    [];
  const shown = new Set<string>();
  groups.forEach((group, i) => {
    const { x, y } = pins[i];
    const half = labelWidth(labelOf(group)) / 2;
    const top = y + PIN_SIZE / 2;
    const box = {
      left: x - half,
      right: x + half,
      top,
      bottom: top + LABEL_HEIGHT_PX,
    };
    const radius = PIN_SIZE / 2;
    const blocked =
      pins.some(
        (p) =>
          p.id !== group.id &&
          p.x + radius > box.left &&
          p.x - radius < box.right &&
          p.y + radius > box.top &&
          p.y - radius < box.bottom,
      ) ||
      boxes.some(
        (b) =>
          b.right > box.left &&
          b.left < box.right &&
          b.bottom > box.top &&
          b.top < box.bottom,
      );
    if (blocked) return;
    boxes.push(box);
    shown.add(group.id);
  });
  return shown;
}
