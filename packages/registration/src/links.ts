import type { Place } from "./api";

/** 네이버 지도 검색 링크. 상호와 주소로 찾는다(공공데이터 가게 번호는 네이버 장소 ID가 아니다). */
export function naverMapSearchUrl(
  place: Pick<Place, "name" | "address">,
): string {
  return `https://map.naver.com/p/search/${encodeURIComponent(
    `${place.name} ${place.address}`.trim(),
  )}`;
}
