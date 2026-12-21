import type { MapCoordinate, MapViewport } from "@food-map/registration";
import { normalizeSearchText } from "./store-search";

/**
 * 검색어 속 지명(구·동·도로·지하철역·별칭)을 지도 범위로 바꾸는 규칙.
 * 지역표(SearchRegion)를 만드는 쪽(scripts/build-search-regions.ts)과 검색하는 쪽(store-index.ts)이 함께 쓴다.
 * docs/features/place-name-search.md
 */

export type RegionKind = "SIGUNGU" | "DONG" | "ROAD" | "STATION";

/** 지역표 한 행 */
export interface RegionRow extends MapViewport {
  nameKey: string;
  name: string;
  kind: RegionKind;
  scope: string;
  latitude: number;
  longitude: number;
  storeCount: number;
}

/** 지역표를 만들 때 SQL이 돌려주는 묶음. 같은 이름이 행정동 번호별로 나뉘어 오면 합친다. */
export interface RegionGroup extends MapViewport {
  kind: Exclude<RegionKind, "STATION">;
  rawName: string;
  scope: string;
  count: number;
  latitude: number;
  longitude: number;
}

/** 가게가 이보다 적은 동·도로는 지명으로 쓰지 않는다(잘못 적힌 주소 한두 건이 지역이 되지 않게). */
export const MIN_REGION_STORES = 3;

/** 지역 범위의 최소 반폭. 역 주변과 작은 동은 이만큼(약 700m) 넓혀 검색한다. */
export const REGION_MIN_HALF_SPAN = { latitude: 0.0065, longitude: 0.008 };

/**
 * 행정동 이름을 사람들이 부르는 동 이름으로 바꾼다.
 * 역삼1동 → 역삼동, 성수1가1동 → 성수동, 상계3·4동 → 상계동, 종로1·2·3·4가동 → 종로동. 읍·면은 그대로 둔다.
 */
export function dongRegionName(dongName: string): string {
  const name = dongName.trim();
  const match = /^(.+?)(?:제?\d[\d·,.~가]*)?동$/.exec(name);
  return match ? `${match[1]}동` : name;
}

/** 역 이름 표기: 괄호(노선 안내)를 빼고 끝에 '역'을 붙인다. 강남 → 강남역, 서울역 → 서울역 */
export function stationRegionName(stationName: string): string {
  const name = stationName.replace(/\(.*?\)/g, "").trim();
  return name.endsWith("역") ? name : `${name}역`;
}

/** 범위가 최소 반폭보다 좁으면 중심을 기준으로 넓힌다. */
export function padBounds(
  bounds: MapViewport,
  center: MapCoordinate,
): MapViewport {
  const { latitude: dLat, longitude: dLng } = REGION_MIN_HALF_SPAN;
  return {
    south: Math.min(bounds.south, center.latitude - dLat),
    north: Math.max(bounds.north, center.latitude + dLat),
    west: Math.min(bounds.west, center.longitude - dLng),
    east: Math.max(bounds.east, center.longitude + dLng),
  };
}

/** SQL 묶음을 지역표 행으로 바꾼다. 이름을 정리한 뒤 같은 (종류, 이름, 범위)는 하나로 합친다. */
export function regionsFromGroups(groups: readonly RegionGroup[]): RegionRow[] {
  const merged = new Map<string, RegionRow>();
  for (const g of groups) {
    const name =
      g.kind === "DONG" ? dongRegionName(g.rawName) : g.rawName.trim();
    const nameKey = normalizeSearchText(name);
    if (nameKey.length < 2) continue;
    const key = `${g.kind}|${nameKey}|${g.scope}`;
    const old = merged.get(key);
    if (!old) {
      merged.set(key, {
        nameKey,
        name,
        kind: g.kind,
        scope: g.scope,
        latitude: g.latitude,
        longitude: g.longitude,
        south: g.south,
        west: g.west,
        north: g.north,
        east: g.east,
        storeCount: g.count,
      });
      continue;
    }
    const total = old.storeCount + g.count;
    old.latitude =
      (old.latitude * old.storeCount + g.latitude * g.count) / total;
    old.longitude =
      (old.longitude * old.storeCount + g.longitude * g.count) / total;
    old.south = Math.min(old.south, g.south);
    old.west = Math.min(old.west, g.west);
    old.north = Math.max(old.north, g.north);
    old.east = Math.max(old.east, g.east);
    old.storeCount = total;
  }
  return [...merged.values()]
    .filter((r) => r.storeCount >= MIN_REGION_STORES)
    .map((r) => ({ ...r, ...padBounds(r, r) }));
}

/** 역 한 곳을 지역표 행으로. 범위는 역 중심에서 최소 반폭만큼이다. */
export function stationRegion(station: {
  name: string;
  line: string;
  latitude: number;
  longitude: number;
}): RegionRow | null {
  const name = stationRegionName(station.name);
  const nameKey = normalizeSearchText(name);
  if (nameKey.length < 2) return null;
  const center = { latitude: station.latitude, longitude: station.longitude };
  return {
    nameKey,
    name,
    kind: "STATION",
    scope: station.line.trim() || "-",
    ...center,
    ...padBounds(
      {
        south: center.latitude,
        north: center.latitude,
        west: center.longitude,
        east: center.longitude,
      },
      center,
    ),
    storeCount: 0,
  };
}

/**
 * 자주 쓰는 줄임말과 동네 별칭 → 지역표 이름. 줄임말을 자동으로 만들지 않는 이유:
 * '중앙'→중앙역, '본'→본동처럼 상호에 흔한 단어가 지명으로 바뀌면 상호 검색이 망가진다. 그래서 사람이 고른 것만 둔다.
 */
export const REGION_ALIASES: Readonly<Record<string, readonly string[]>> = {
  홍대: ["홍대입구역"],
  건대: ["건대입구역"],
  이대: ["이대역"],
  서울대: ["서울대입구역"],
  고대: ["고려대역"],
  강남: ["강남역"],
  신촌: ["신촌역"],
  성수: ["성수역"],
  합정: ["합정역"],
  망원: ["망원역"],
  상수: ["상수역"],
  연남: ["연남동"],
  이태원: ["이태원역"],
  한남: ["한남동"],
  압구정: ["압구정역"],
  압구정로데오: ["압구정로데오역"],
  청담: ["청담역"],
  신사: ["신사역"],
  가로수길: ["신사역"],
  논현: ["논현역"],
  역삼: ["역삼역"],
  선릉: ["선릉역"],
  삼성: ["삼성역"],
  코엑스: ["삼성역"],
  잠실: ["잠실역"],
  송리단길: ["송파나루역"],
  석촌호수: ["석촌역"],
  여의도: ["여의도역"],
  영등포: ["영등포역"],
  문래: ["문래역"],
  사당: ["사당역"],
  신림: ["신림역"],
  샤로수길: ["서울대입구역"],
  왕십리: ["왕십리역"],
  용산: ["용산역"],
  경리단길: ["녹사평역"],
  해방촌: ["녹사평역"],
  망리단길: ["망원역"],
  서촌: ["경복궁역"],
  북촌: ["안국역"],
  익선동: ["종로3가역"],
  종로: ["종각역"],
  광화문: ["광화문역"],
  시청: ["시청역"],
  명동: ["명동역"],
  을지로: ["을지로3가역"],
  충무로: ["충무로역"],
  동대문: ["동대문역사문화공원역"],
  혜화: ["혜화역"],
  대학로: ["혜화역"],
  노원: ["노원역"],
  수유: ["수유역"],
  판교: ["판교역"],
  해운대: ["해운대역"],
  서면: ["서면역"],
  광안리: ["광안역"],
};

/** 검색어 한 단어로 찾아볼 지역표 이름들. 그 단어 자체와 별칭이 가리키는 이름 */
export function regionKeysFor(term: string): string[] {
  return [term, ...(REGION_ALIASES[term] ?? [])];
}

const distance2 = (a: MapCoordinate, b: MapCoordinate) =>
  (a.latitude - b.latitude) ** 2 + (a.longitude - b.longitude) ** 2;

/**
 * 검색어 단어 중 처음으로 지명에 해당하는 단어와 그 지역을 고른다.
 * 같은 이름의 지역이 여러 곳이면(신사동: 강남·관악·은평) 지금 지도 중심에서 가장 가까운 곳이다.
 */
export function pickRegion(
  terms: readonly string[],
  rows: readonly RegionRow[],
  center: MapCoordinate,
): { term: string; region: RegionRow } | null {
  for (const term of terms) {
    const keys = new Set(regionKeysFor(term));
    const candidates = rows.filter((r) => keys.has(r.nameKey));
    if (!candidates.length) continue;
    const region = candidates.reduce((best, r) =>
      distance2(r, center) < distance2(best, center) ? r : best,
    );
    return { term, region };
  }
  return null;
}

/** 역 CSV에서 쓰는 열 위치 */
export interface StationColumns {
  name: number;
  line: number | null;
  latitude: number;
  longitude: number;
}

/**
 * 도시철도 역사 CSV의 머리글에서 열을 찾는다. 국가철도공단 표준데이터(역사명·노선명·역위도·역경도)와
 * 서울교통공사 좌표 파일(역명·호선·위도·경도)처럼 이름이 조금 다른 파일을 함께 받는다.
 */
export function stationColumns(header: readonly string[]): StationColumns {
  const cells = header.map((h) => h.replace(/^\uFEFF/, "").trim());
  const find = (test: (h: string) => boolean) => {
    const i = cells.findIndex(test);
    return i < 0 ? null : i;
  };
  const name = find((h) => h === "역사명" || h === "역명" || h === "전철역명");
  const line = find((h) => h === "노선명" || h === "호선" || h === "선명");
  const latitude = find((h) => h.includes("위도"));
  const longitude = find((h) => h.includes("경도"));
  if (name === null || latitude === null || longitude === null)
    throw new Error(
      "역 CSV에 역사명(역명)·위도·경도 열이 필요해요. 도시철도 역사정보 CSV인지 확인해주세요.",
    );
  return { name, line, latitude, longitude };
}

/** 역 CSV 한 줄 → 역 지역표 행. 좌표가 없거나 한국 밖이면 건너뛴다. */
export function stationFromCells(
  cells: readonly string[],
  columns: StationColumns,
): RegionRow | null {
  const latitude = Number(cells[columns.latitude]);
  const longitude = Number(cells[columns.longitude]);
  const inKorea =
    latitude >= 33 && latitude <= 39 && longitude >= 124 && longitude <= 132;
  const name = cells[columns.name]?.trim();
  if (!name || !inKorea) return null;
  return stationRegion({
    name,
    line: columns.line === null ? "" : (cells[columns.line] ?? ""),
    latitude,
    longitude,
  });
}
