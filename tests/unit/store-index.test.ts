import { test } from "node:test";
import assert from "node:assert/strict";
import type { MapViewport, Place } from "../../packages/registration/src/index";
import {
  matchRank,
  MatchRank,
  normalizeSearchText,
  parseSearchQuery,
  storeSearchKeys,
  viewportCovered,
} from "../../src/shared/lib/public-data/store-search";
import {
  coverageBounds,
  CsvFormatError,
  CsvParser,
  csvRowToStore,
  detectEncoding,
  headerIndex,
  sourceMonthFromFileName,
} from "../../src/shared/lib/public-data/store-csv";
import {
  escapeLike,
  recordToPlace,
  type StoreIndex,
} from "../../src/shared/lib/public-data/store-index";
import type { RegionRow } from "../../src/shared/lib/public-data/search-region";
import { flattenRestaurant } from "../../src/shared/lib/catalog";
import {
  handleBuildingStores,
  handlePlaceSearch,
  SEARCH_RESULT_LIMIT,
  type StoreDependencies,
} from "../../src/shared/lib/public-data/store-handlers";

test("검색어: 공백·대소문자를 무시하고 일반어(맛집·식당·음식점)는 뺀다", () => {
  assert.equal(normalizeSearchText(" 김밥 천국 ABC "), "김밥천국abc");
  assert.deepEqual(parseSearchQuery("성수  김밥천국"), {
    terms: ["성수", "김밥천국"],
    key: "성수김밥천국",
  });
  assert.deepEqual(parseSearchQuery("강남 맛집"), {
    terms: ["강남"],
    key: "강남",
  });
  assert.deepEqual(parseSearchQuery("맛집 식당"), { terms: [], key: "" });
});

test("상호명 일치 정도: 완전 일치 → 앞부분 → 포함 → 그 외", () => {
  const { nameKey } = storeSearchKeys({
    name: "김밥 천국",
    branchName: "성수점",
  });
  assert.equal(nameKey, "김밥천국성수점");
  assert.equal(matchRank("김밥천국", "김밥천국"), MatchRank.EXACT);
  assert.equal(matchRank(nameKey, "김밥천국"), MatchRank.PREFIX);
  assert.equal(matchRank(nameKey, "성수점"), MatchRank.CONTAINS);
  assert.equal(matchRank(nameKey, "분식"), MatchRank.OTHER);
  assert.equal(matchRank(nameKey, ""), MatchRank.OTHER);
});

test("검색 대상 키에는 상호·업종·동네·주소·건물명이 공백 없이 들어간다", () => {
  const { searchKey } = storeSearchKeys({
    name: "김밥 천국",
    category: "김밥 전문점",
    dongName: "성수1가1동",
    roadAddress: "서울특별시 성동구 성수이로 1",
    buildingName: "성수 빌딩",
  });
  for (const part of [
    "김밥천국",
    "김밥전문점",
    "성수1가1동",
    "성수이로1",
    "성수빌딩",
  ])
    assert.ok(searchKey.includes(part), part);
});

test("지번 주소는 도로명 주소가 없을 때만 검색 키에 넣는다", () => {
  const base = { name: "가게", legalDongName: "성수동1가" };
  const withRoad = storeSearchKeys({
    ...base,
    roadAddress: "서울특별시 성동구 성수이로 1",
    lotAddress: "서울특별시 성동구 성수동1가 1-1",
  }).searchKey;
  assert.ok(!withRoad.includes("1-1"));
  assert.ok(withRoad.includes("성수동1가"));
  const lotOnly = storeSearchKeys({
    ...base,
    lotAddress: "서울특별시 성동구 성수동1가 1-1",
  });
  assert.ok(lotOnly.searchKey.includes("성수동1가1-1"));
});

test("적재 범위: 지도의 네 모서리와 중심이 모두 적재된 시도 범위 안일 때만 DB로 검색한다", () => {
  const gyeonggi = { south: 36.9, west: 126.4, north: 38.3, east: 127.9 };
  const inside: MapViewport = {
    south: 37.2,
    west: 127.0,
    north: 37.3,
    east: 127.1,
  };
  const crossing: MapViewport = {
    south: 38.2,
    west: 127.0,
    north: 38.4,
    east: 127.1,
  };
  assert.equal(viewportCovered(inside, []), false);
  assert.equal(viewportCovered(inside, [gyeonggi]), true);
  assert.equal(viewportCovered(crossing, [gyeonggi]), false);
  // 두 시도 범위에 걸쳐 있어도 모든 점이 어느 한 범위 안이면 적재된 것으로 본다.
  const north = { south: 38.3, west: 126.9, north: 38.6, east: 127.2 };
  assert.equal(viewportCovered(crossing, [gyeonggi, north]), true);
});

test("적재 범위는 좌표가 튀는 가게 몇 곳 때문에 넓어지지 않는다", () => {
  const latitudes = Array.from({ length: 10_000 }, (_, i) => 37 + i / 10_000);
  const longitudes = Array.from({ length: 10_000 }, (_, i) => 127 + i / 10_000);
  latitudes.push(33.2); // 잘못 들어간 좌표(제주)
  longitudes.push(126.5);
  const bounds = coverageBounds({ latitudes, longitudes });
  assert.ok(bounds.south > 36.9, String(bounds.south));
  assert.ok(bounds.west > 126.9, String(bounds.west));
  assert.ok(bounds.north > 37.99 && bounds.east > 127.99);
});

test("CSV 파서: 따옴표·쉼표·줄바꿈·이스케이프·CRLF를 처리하고 조각 경계에서도 이어 읽는다", () => {
  const text = 'a,b,c\r\n"1,2","줄\n바꿈","따옴표 ""안"""\r\n\r\nx,,z';
  const whole = new CsvParser();
  const expected = [
    ["a", "b", "c"],
    ["1,2", "줄\n바꿈", '따옴표 "안"'],
    ["x", "", "z"],
  ];
  assert.deepEqual([...whole.push(text), ...whole.end()], expected);
  for (let size = 1; size <= 5; size++) {
    const parser = new CsvParser();
    const rows: string[][] = [];
    for (let i = 0; i < text.length; i += size)
      rows.push(...parser.push(text.slice(i, i + size)));
    rows.push(...parser.end());
    assert.deepEqual(rows, expected, `chunk ${size}`);
  }
  const broken = new CsvParser();
  broken.push('a,"열린 따옴표');
  assert.throws(() => broken.end(), CsvFormatError);
});

test("인코딩: BOM·UTF-8이면 utf-8, 아니면 EUC-KR로 읽는다", () => {
  const utf8 = new TextEncoder().encode("상호명,지점명");
  assert.equal(detectEncoding(utf8), "utf-8");
  assert.equal(
    detectEncoding(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8])),
    "utf-8",
  );
  // 앞부분 끝에서 잘린 UTF-8 글자는 오류로 보지 않는다.
  assert.equal(detectEncoding(utf8.slice(0, 4)), "utf-8");
  const eucKr = new Uint8Array([0xbb, 0xf3, 0xc8, 0xa3, 0xb8, 0xed]); // "상호명"
  assert.equal(detectEncoding(eucKr), "euc-kr");
  assert.equal(new TextDecoder("euc-kr").decode(eucKr), "상호명");
});

const HEADER = [
  "﻿상가업소번호",
  "상호명",
  "지점명",
  "상권업종대분류코드",
  "상권업종중분류코드",
  "상권업종중분류명",
  "상권업종소분류코드",
  "상권업종소분류명",
  "시도코드",
  "시도명",
  "시군구코드",
  "행정동코드",
  "행정동명",
  "법정동명",
  "지번주소",
  "도로명주소",
  "건물관리번호",
  "건물명",
  "층정보",
  "경도",
  "위도",
];
const csvRow = (over: Record<string, string> = {}) => {
  const values: Record<string, string> = {
    상가업소번호: "MA0101202210A0085735",
    상호명: "김밥 천국",
    지점명: "성수점",
    상권업종대분류코드: "I2",
    상권업종중분류코드: "I201",
    상권업종중분류명: "한식",
    상권업종소분류코드: "I20101",
    상권업종소분류명: "김밥 전문점",
    시도코드: "11",
    시도명: "서울특별시",
    시군구코드: "11200",
    행정동코드: "1120069000",
    행정동명: "성수1가1동",
    법정동명: "성수동1가",
    지번주소: "서울특별시 성동구 성수동1가 1",
    도로명주소: "서울특별시 성동구 성수이로 1",
    건물관리번호: "1120011400100010000000001",
    건물명: "성수빌딩",
    층정보: "1",
    경도: "127.05",
    위도: "37.545",
    ...over,
  };
  return HEADER.map((h) => values[h.replace("﻿", "")]);
};

test("CSV 헤더: 한글 열 이름(BOM 포함)으로 위치를 찾고, 필수 열이 없으면 알려준다", () => {
  const index = headerIndex(HEADER);
  assert.equal(index.bizesId, 0);
  assert.equal(index.lat, HEADER.length - 1);
  assert.throws(() => headerIndex(["상호명", "경도"]), /bizesId/);
});

test("CSV 행: 음식점(I2)만 Store 행으로 바꾸고 잘못된 값은 이유와 함께 건너뛴다", () => {
  const index = headerIndex(HEADER);
  const result = csvRowToStore(csvRow(), index);
  assert.equal(result.kind, "store");
  if (result.kind !== "store") return;
  assert.equal(result.row.id, "MA0101202210A0085735");
  assert.equal(result.row.address, "서울특별시 성동구 성수이로 1");
  assert.equal(result.row.sidoCode, "11");
  assert.equal(result.row.nameKey, "김밥천국성수점");
  assert.ok(result.row.searchKey.includes("성수동1가"));
  assert.deepEqual(csvRowToStore(csvRow({ 상권업종대분류코드: "G2" }), index), {
    kind: "not-food",
  });
  const reason = (over: Record<string, string>) => {
    const r = csvRowToStore(csvRow(over), index);
    return r.kind === "invalid" ? r.reason : r.kind;
  };
  assert.equal(reason({ 위도: "" }), "coordinate");
  assert.equal(reason({ 경도: "0" }), "coordinate");
  assert.equal(reason({ 상가업소번호: "../x" }), "id");
  assert.equal(reason({ 상호명: " " }), "name");
  const lot = csvRowToStore(csvRow({ 도로명주소: "" }), index);
  assert.equal(
    lot.kind === "store" && lot.row.address,
    "서울특별시 성동구 성수동1가 1",
  );
});

test("파일 이름에서 기준월을 찾는다", () => {
  assert.equal(
    sourceMonthFromFileName("상가(상권)정보_경기_202609.csv"),
    "202609",
  );
  assert.equal(sourceMonthFromFileName("stores.csv"), null);
  assert.equal(sourceMonthFromFileName("20261340.csv"), null);
});

test("DB 행 변환과 LIKE 특수문자 처리", () => {
  assert.equal(escapeLike("100%_\\"), "100\\%\\_\\\\");
  assert.deepEqual(
    recordToPlace({
      id: "1",
      name: "김밥천국",
      branchName: "성수점",
      category: null,
      categoryMiddle: "한식",
      address: "주소",
      buildingId: null,
      buildingName: null,
      floor: null,
      latitude: 37.5,
      longitude: 127,
    }),
    {
      placeId: "1",
      name: "김밥천국 성수점",
      address: "주소",
      location: { latitude: 37.5, longitude: 127 },
      category: "한식",
    },
  );
});

const area = { south: 37.54, west: 127.04, north: 37.55, east: 127.06 };
const place: Place = {
  placeId: "db-1",
  name: "DB 가게",
  address: "주소",
  location: { latitude: 37.545, longitude: 127.05 },
};
function fakeIndex(over: Partial<StoreIndex> = {}) {
  const calls: { search: unknown[][]; building: string[] } = {
    search: [],
    building: [],
  };
  const index: StoreIndex = {
    covers: async () => true,
    search: async (...args) => {
      calls.search.push(args);
      return [place];
    },
    inBuilding: async (id) => {
      calls.building.push(id);
      return [place];
    },
    findRegion: async () => null,
    ...over,
  };
  return { index, calls };
}
function apiDeps(index: StoreIndex) {
  const calls = { reserved: 0, fetched: 0 };
  const deps: StoreDependencies = {
    enabled: true,
    serviceKey: "test-key",
    reserve: async () => {
      calls.reserved++;
    },
    fetcher: async () => {
      calls.fetched++;
      return Response.json({
        header: { resultCode: "03", resultMsg: "NODATA_ERROR" },
      });
    },
    index,
  };
  return { deps, calls };
}
const searchRequest = (q: string) =>
  new Request(
    `http://localhost/api/places/search?${new URLSearchParams({ q, bounds: JSON.stringify(area) })}`,
  );

test("검색: 적재된 지역이면 DB에서 찾고 외부 호출·사용량 예약을 하지 않는다", async () => {
  const { index, calls: indexCalls } = fakeIndex();
  const { deps, calls } = apiDeps(index);
  const response = await handlePlaceSearch(
    searchRequest("성수 김밥 맛집"),
    deps,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { items: [place] });
  assert.deepEqual(indexCalls.search[0], [
    { terms: ["성수", "김밥"], key: "성수김밥" },
    area,
    SEARCH_RESULT_LIMIT,
    {
      latitude: (area.south + area.north) / 2,
      longitude: (area.west + area.east) / 2,
    },
  ]);
  assert.deepEqual(calls, { reserved: 0, fetched: 0 });
});

const seongsuDong: RegionRow = {
  nameKey: "성수동",
  name: "성수동",
  kind: "DONG",
  scope: "11200",
  latitude: 37.5445,
  longitude: 127.0557,
  south: 37.535,
  west: 127.04,
  north: 37.555,
  east: 127.07,
  storeCount: 1200,
};

test("검색: 지명이 있으면 그 지역에서 나머지 단어로 찾고, 찾은 지역을 함께 돌려준다", async () => {
  const { index, calls } = fakeIndex({
    findRegion: async (terms) =>
      terms.includes("성수동") ? { term: "성수동", region: seongsuDong } : null,
  });
  const { deps } = apiDeps(index);
  const response = await handlePlaceSearch(searchRequest("성수동 짬뽕"), deps);
  assert.deepEqual(await response.json(), {
    items: [place],
    area: {
      name: "성수동",
      kind: "DONG",
      bounds: { south: 37.535, west: 127.04, north: 37.555, east: 127.07 },
    },
  });
  assert.deepEqual(calls.search[0], [
    { terms: ["짬뽕"], key: "짬뽕" },
    { south: 37.535, west: 127.04, north: 37.555, east: 127.07 },
    SEARCH_RESULT_LIMIT,
    { latitude: 37.5445, longitude: 127.0557 },
  ]);
});

test("검색: 현 지도에서 검색(here)은 지명 단어만 빼고 지금 지도에서 찾는다", async () => {
  const { index, calls } = fakeIndex({
    findRegion: async () => ({ term: "성수동", region: seongsuDong }),
  });
  const { deps } = apiDeps(index);
  const response = await handlePlaceSearch(
    new Request(
      `http://localhost/api/places/search?${new URLSearchParams({ q: "성수동 짬뽕", bounds: JSON.stringify(area), here: "1" })}`,
    ),
    deps,
  );
  assert.deepEqual(await response.json(), { items: [place] });
  assert.deepEqual(calls.search[0]?.slice(0, 2), [
    { terms: ["짬뽕"], key: "짬뽕" },
    area,
  ]);
});

test("검색: 지역표를 읽지 못해도 검색은 지금 지도 범위로 계속한다", async () => {
  const { index, calls } = fakeIndex({
    findRegion: async () => {
      throw new Error("db down");
    },
  });
  const { deps } = apiDeps(index);
  const response = await handlePlaceSearch(searchRequest("성수동 짬뽕"), deps);
  assert.equal(response.status, 200);
  assert.deepEqual(calls.search[0]?.slice(0, 2), [
    { terms: ["성수동", "짬뽕"], key: "성수동짬뽕" },
    area,
  ]);
});

test("검색: 적재되지 않은 지역은 공공데이터 API로 찾고, DB 오류는 503으로 알린다", async () => {
  const outside = apiDeps(fakeIndex({ covers: async () => false }).index);
  const response = await handlePlaceSearch(searchRequest("김밥"), outside.deps);
  assert.equal(response.status, 200);
  assert.deepEqual(outside.calls, { reserved: 1, fetched: 1 });

  const broken = apiDeps(
    fakeIndex({
      covers: async () => {
        throw new Error("db down");
      },
    }).index,
  );
  const failed = await handlePlaceSearch(searchRequest("김밥"), broken.deps);
  assert.equal(failed.status, 503);
  assert.deepEqual(broken.calls, { reserved: 0, fetched: 0 });
});

test("같은 건물: DB에 있으면 DB 결과를, 없거나 DB 오류면 공공데이터 API를 쓴다", async () => {
  const buildingId = "1120011400100010000000001";
  const request = new Request("http://x");
  const local = apiDeps(fakeIndex().index);
  const found = await handleBuildingStores(request, buildingId, local.deps);
  assert.deepEqual(await found.json(), [place]);
  assert.equal(local.calls.fetched, 0);

  const empty = apiDeps(fakeIndex({ inBuilding: async () => [] }).index);
  await handleBuildingStores(request, buildingId, empty.deps);
  assert.equal(empty.calls.fetched, 1);

  const broken = apiDeps(
    fakeIndex({
      inBuilding: async () => {
        throw new Error("db down");
      },
    }).index,
  );
  const fallback = await handleBuildingStores(request, buildingId, broken.deps);
  assert.equal(fallback.status, 200);
  assert.equal(broken.calls.fetched, 1);
});

test("저장한 가게가 최신 적재에서 빠졌으면 storeMissing으로 알리고 저장한 정보는 그대로 둔다", () => {
  const row = {
    id: "r1",
    googlePlaceId: null,
    storeId: "S1",
    name: "김밥천국",
    address: "주소",
    latitude: 37.5,
    longitude: 127,
    category: null,
    buildingId: null,
    buildingName: null,
    floor: null,
    updatedAt: new Date("2026-12-01T00:00:00Z"),
    categories: [],
  } as unknown as Parameters<typeof flattenRestaurant>[0];
  const present = flattenRestaurant(row, new Map([["S2", { missing: true }]]));
  assert.equal("storeMissing" in present, false);
  const missing = flattenRestaurant(row, new Map([["S1", { missing: true }]]));
  assert.equal(missing.storeMissing, true);
  assert.equal(missing.place?.name, "김밥천국");
  assert.equal("storeMissing" in flattenRestaurant(row), false);
});
