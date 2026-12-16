import { inViewport, viewportFromCenter } from "@food-map/registration";

type Point = { id: string; latitude: number; longitude: number };

/** 핀이 한 곳일 때 쓰는 확대 수준(골목이 보이는 정도) */
const SINGLE_POINT_ZOOM = 16;
const MIN_FIT_ZOOM = 3;
/** 핀이 화면 가장자리에 붙지 않도록 남기는 여백 비율 */
const FIT_PADDING_RATIO = 0.85;

/** 모든 핀이 화면 안에 들어오는 카메라(중심·확대 수준). 모의 지도에서 네이버 지도의 fitBounds를 흉내 낸다. */
export function fitCamera(
  points: readonly Point[],
  width: number,
  height: number,
): { latitude: number; longitude: number; zoom: number } | null {
  if (!points.length) return null;
  const lats = points.map((p) => p.latitude),
    lngs = points.map((p) => p.longitude);
  const center = {
    latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
    longitude: (Math.min(...lngs) + Math.max(...lngs)) / 2,
  };
  for (let zoom = SINGLE_POINT_ZOOM; zoom > MIN_FIT_ZOOM; zoom--) {
    const bounds = viewportFromCenter(
      center,
      zoom,
      width * FIT_PADDING_RATIO,
      height * FIT_PADDING_RATIO,
    );
    if (points.every((p) => inViewport(p, bounds))) return { ...center, zoom };
  }
  return { ...center, zoom: MIN_FIT_ZOOM };
}
