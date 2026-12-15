import type { MapViewport } from "@food-map/registration";

/**
 * 가게 검색 규칙. 공공데이터 API 경로와 DB 경로가 같은 규칙으로 거르고 정렬하도록 한곳에 둔다.
 * docs/features/store-index.md
 */

/** 모든 음식점에 해당하는 일반어. 검색어에서 빼고, 남는 단어가 없으면 범위 안 음식점 전체를 돌려준다. */
export const GENERIC_TERMS: ReadonlySet<string> = new Set([
  "맛집",
  "음식점",
  "식당",
]);

/** 비교용 문자열: 유니코드 정규화(NFC), 소문자, 공백 제거. 띄어쓰기가 달라도 같은 가게를 찾는다. */
export function normalizeSearchText(value: string): string {
  return value.normalize("NFC").toLowerCase().replace(/\s+/g, "");
}

export interface SearchQuery {
  /** 모두 포함해야 하는 단어들(정규화, 일반어 제외) */
  terms: string[];
  /** 단어를 이어 붙인 값. 상호명 일치 정도를 잴 때 쓴다. 일반어뿐이면 빈 문자열 */
  key: string;
}

export function parseSearchQuery(q: string): SearchQuery {
  const terms = q
    .split(/\s+/)
    .map(normalizeSearchText)
    .filter((term) => term && !GENERIC_TERMS.has(term));
  return { terms, key: terms.join("") };
}

/** 상호명과 검색어의 일치 정도. 작을수록 앞에 둔다. */
export const MatchRank = {
  EXACT: 0,
  PREFIX: 1,
  CONTAINS: 2,
  /** 상호명이 아니라 업종·동네·주소로 걸린 가게 */
  OTHER: 3,
} as const;

export function matchRank(nameKey: string, queryKey: string): number {
  if (!queryKey) return MatchRank.OTHER;
  if (nameKey === queryKey) return MatchRank.EXACT;
  if (nameKey.startsWith(queryKey)) return MatchRank.PREFIX;
  if (nameKey.includes(queryKey)) return MatchRank.CONTAINS;
  return MatchRank.OTHER;
}

/** 검색 대상 문자열에 모든 단어가 들어 있는지 */
export function matchesAllTerms(searchKey: string, terms: string[]): boolean {
  return terms.every((term) => searchKey.includes(term));
}

export interface StoreKeyFields {
  name: string;
  branchName?: string | null;
  categoryMiddle?: string | null;
  category?: string | null;
  dongName?: string | null;
  legalDongName?: string | null;
  roadAddress?: string | null;
  lotAddress?: string | null;
  buildingName?: string | null;
}

/**
 * 상호명 일치 비교용 키(상호 + 지점명)와 검색 대상 키(상호·업종·동네·주소·건물명).
 * 지번 주소는 도로명 주소가 없을 때만 넣는다. 시도·시군구는 도로명 주소에, 법정동은 legalDongName에 이미 있어
 * 지번 주소를 함께 넣으면 검색 키가 30%쯤 커지기만 한다(2026-12 서울 CSV 측정: 평균 145바이트 중 약 40바이트).
 */
export function storeSearchKeys(store: StoreKeyFields): {
  nameKey: string;
  searchKey: string;
} {
  const join = (values: (string | null | undefined)[]) =>
    normalizeSearchText(values.filter(Boolean).join(" "));
  return {
    nameKey: join([store.name, store.branchName]),
    searchKey: join([
      store.name,
      store.branchName,
      store.categoryMiddle,
      store.category,
      store.dongName,
      store.legalDongName,
      store.roadAddress || store.lotAddress,
      store.buildingName,
    ]),
  };
}

export const viewportCenter = (v: MapViewport) => ({
  latitude: (v.south + v.north) / 2,
  longitude: (v.west + v.east) / 2,
});

/** 적재된 시도의 좌표 범위 */
export interface CoverageArea {
  south: number;
  west: number;
  north: number;
  east: number;
}

/**
 * 지도 범위의 네 모서리와 중심이 모두 적재된 시도 범위 안에 있으면 DB로 검색한다.
 * 시도 범위는 사각형이라 실제 경계보다 넓다(경기도 범위는 서울을 덮는다). 둘러싸인 지역을 함께 적재해야 한다.
 */
export function viewportCovered(
  viewport: MapViewport,
  areas: readonly CoverageArea[],
): boolean {
  if (!areas.length) return false;
  const center = viewportCenter(viewport);
  const points = [
    { latitude: viewport.south, longitude: viewport.west },
    { latitude: viewport.south, longitude: viewport.east },
    { latitude: viewport.north, longitude: viewport.west },
    { latitude: viewport.north, longitude: viewport.east },
    center,
  ];
  return points.every((p) =>
    areas.some(
      (a) =>
        p.latitude >= a.south &&
        p.latitude <= a.north &&
        p.longitude >= a.west &&
        p.longitude <= a.east,
    ),
  );
}
