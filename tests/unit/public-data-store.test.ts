import { test } from "node:test";
import assert from "node:assert/strict";
import { mockPlaces, type Place } from "../../packages/registration/src/index";
import {
  PublicDataError,
  parseStoreResponse,
  storeUrl,
  toPlace,
  type PublicStore,
} from "../../src/shared/lib/public-data/store-api";
import {
  handleBuildingStores,
  handlePlaceDetails,
  handlePlaceSearch,
  MAX_SEARCH_PAGES,
  SEARCH_RESULT_LIMIT,
  type StoreDependencies,
} from "../../src/shared/lib/public-data/store-handlers";
import { mockStoreFetch } from "../../src/shared/lib/public-data/provider";
import { SearchBlockedError } from "../../src/shared/lib/api-usage/blocked-error";

const area = { south: 37.54, west: 127.04, north: 37.55, east: 127.06 };
const store = (over: Partial<PublicStore> = {}): PublicStore => ({
  bizesId: "1001",
  bizesNm: "성수돈카츠",
  brchNm: "",
  indsLclsCd: "I2",
  indsMclsNm: "일식",
  indsSclsNm: "돈가스 전문점",
  adongNm: "성수1가1동",
  rdnmAdr: "서울특별시 성동구 성수이로 1",
  lnoAdr: "서울특별시 성동구 성수동1가 1",
  bldMngNo: "1120011400100010000000001",
  bldNm: "성수빌딩",
  flrNo: "1",
  lon: "127.05",
  lat: "37.545",
  ...over,
});
const json = (items: PublicStore[], totalCount = items.length) =>
  Response.json({
    header: { resultCode: "00", resultMsg: "NORMAL SERVICE" },
    body: { items, totalCount, pageNo: 1, numOfRows: items.length },
  });
const xmlError = (code: string) =>
  new Response(
    `<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnReasonCode>${code}</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>`,
  );
const searchRequest = (q: string, bounds: unknown = area) =>
  new Request(
    `http://localhost/api/places/search?${new URLSearchParams({ q, bounds: JSON.stringify(bounds) })}`,
  );
function deps(fetcher: typeof fetch, over: Partial<StoreDependencies> = {}) {
  const calls = { reserved: 0, failures: 0, urls: [] as URL[] };
  const value: StoreDependencies = {
    enabled: true,
    serviceKey: "test-key",
    reserve: async () => {
      calls.reserved++;
    },
    fetcher: async (input, init) => {
      calls.urls.push(new URL(String(input)));
      return fetcher(input, init);
    },
    onFailure: async () => {
      calls.failures++;
    },
    ...over,
  };
  return { deps: value, calls };
}

test("요청 URL은 sdsc2 경로, JSON 형식, 서비스 키를 한 번만 인코딩한다", () => {
  const raw = storeUrl("storeOne", { key: "1001" }, "abc+/=");
  assert.ok(
    raw.startsWith("https://apis.data.go.kr/B553077/api/open/sdsc2/storeOne?"),
  );
  assert.match(raw, /serviceKey=abc%2B%2F%3D&/);
  assert.match(raw, /type=json/);
  assert.match(raw, /key=1001/);
  // 포털의 Encoding 키(이미 %가 들어 있음)는 다시 인코딩하지 않는다.
  assert.match(
    storeUrl("storeOne", { key: "1" }, "abc%2B"),
    /serviceKey=abc%2B&/,
  );
});

test("응답 해석: 정상, 결과 없음(03), 포털 XML 오류, 깨진 응답", async () => {
  assert.deepEqual(
    parseStoreResponse(await json([store()]).text()).items.length,
    1,
  );
  assert.deepEqual(
    parseStoreResponse(JSON.stringify({ header: { resultCode: "03" } })),
    { items: [], totalCount: 0 },
  );
  // items가 { item: [...] } 모양이어도 받는다.
  assert.equal(
    parseStoreResponse(
      JSON.stringify({
        header: { resultCode: "00" },
        body: { items: { item: [store()] }, totalCount: 1 },
      }),
    ).items.length,
    1,
  );
  for (const [code, kind] of [
    ["30", "KEY_INVALID"],
    ["22", "QUOTA_EXCEEDED"],
    ["10", "BAD_REQUEST"],
    ["99", "UPSTREAM"],
  ] as const)
    assert.throws(
      () =>
        parseStoreResponse(
          `<OpenAPI_ServiceResponse><returnReasonCode>${code}</returnReasonCode></OpenAPI_ServiceResponse>`,
        ),
      (e: unknown) => e instanceof PublicDataError && e.code === kind,
    );
  assert.throws(() => parseStoreResponse("not json"), PublicDataError);
});

test("가게 항목을 Place로 바꾸고 좌표가 없는 항목은 버린다", () => {
  assert.deepEqual(toPlace(store({ brchNm: "본점" })), {
    placeId: "1001",
    name: "성수돈카츠 본점",
    address: "서울특별시 성동구 성수이로 1",
    location: { latitude: 37.545, longitude: 127.05 },
    category: "돈가스 전문점",
    buildingId: "1120011400100010000000001",
    buildingName: "성수빌딩",
    floor: "1",
  });
  assert.equal(
    toPlace(store({ rdnmAdr: "" }))?.address,
    "서울특별시 성동구 성수동1가 1",
  );
  assert.equal(toPlace(store({ lat: "" })), null);
  assert.equal(toPlace(store({ lon: "200" })), null);
});

test("검색: 잘못된 검색어·범위는 호출 없이 거절하고, 키가 없으면 비활성으로 응답한다", async () => {
  for (const request of [
    searchRequest("a"),
    searchRequest("a".repeat(201)),
    searchRequest("돈카츠", { ...area, north: 0 }),
    searchRequest("돈카츠", { ...area, west: 127.07 }),
    new Request("http://localhost/api/places/search?q=돈카츠"),
  ]) {
    const { deps: d, calls } = deps(async () => json([]));
    assert.equal((await handlePlaceSearch(request, d)).status, 400);
    assert.equal(calls.reserved + calls.urls.length, 0);
  }
  const { deps: off, calls } = deps(async () => json([]), {
    enabled: false,
    serviceKey: undefined,
  });
  const r = await handlePlaceSearch(searchRequest("돈카츠"), off);
  assert.equal(r.status, 503);
  assert.equal((await r.json()).code, "SEARCH_DISABLED");
  assert.equal(calls.reserved, 0);
});

test("검색: 지도 사각형의 음식점을 받아 검색어를 모두 포함하는 가게만 가까운 순서로 돌려준다", async () => {
  const { deps: d, calls } = deps(async () =>
    json([
      store({ bizesId: "far", lat: "37.5401", lon: "127.0401" }),
      store({ bizesId: "near", lat: "37.545", lon: "127.05" }),
      store({
        bizesId: "other",
        bizesNm: "성수국수",
        indsMclsNm: "한식",
        indsSclsNm: "국수 전문점",
      }),
      store({ bizesId: "outside", lat: "37.6" }),
      store({ bizesId: "no-coordinate", lat: "" }),
    ]),
  );
  const response = await handlePlaceSearch(searchRequest("성수 돈카츠"), d);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control")!, /no-store/);
  assert.deepEqual(
    (await response.json()).items.map((p: Place) => p.placeId),
    ["near", "far"],
  );
  assert.equal(calls.reserved, 1);
  const url = calls.urls[0];
  assert.equal(url.pathname, "/B553077/api/open/sdsc2/storeListInRectangle");
  for (const [name, value] of [
    ["minx", String(area.west)],
    ["maxx", String(area.east)],
    ["miny", String(area.south)],
    ["maxy", String(area.north)],
    ["indsLclsCd", "I2"],
    ["numOfRows", "1000"],
    ["pageNo", "1"],
    ["type", "json"],
  ])
    assert.equal(url.searchParams.get(name), value, name);
});

test("검색: 여러 페이지를 받고 결과 수를 제한하며, 범위가 너무 넓으면 확대를 안내한다", async () => {
  const pageOf = (pageNo: number) =>
    Array.from({ length: pageNo < 2 ? 1000 : 500 }, (_, i) =>
      store({ bizesId: `p${pageNo}-${i}`, lat: "37.545", lon: "127.05" }),
    );
  const { deps: paged, calls } = deps(async (input) => {
    const pageNo = Number(new URL(String(input)).searchParams.get("pageNo"));
    return json(pageOf(pageNo), 1500);
  });
  const result = await (
    await handlePlaceSearch(searchRequest("돈카츠"), paged)
  ).json();
  assert.equal(calls.urls.length, 2);
  assert.equal(calls.reserved, 2, "외부 호출마다 사용량을 예약한다");
  assert.equal(result.items.length, SEARCH_RESULT_LIMIT);

  const { deps: wide, calls: wideCalls } = deps(async () =>
    json([store()], MAX_SEARCH_PAGES * 1000 + 1),
  );
  const tooLarge = await handlePlaceSearch(searchRequest("돈카츠"), wide);
  assert.equal(tooLarge.status, 400);
  assert.equal((await tooLarge.json()).code, "AREA_TOO_LARGE");
  assert.equal(wideCalls.urls.length, 1);
});

test("검색: 한도 차단은 호출하지 않고, 포털 오류·실패는 실패로 기록한다", async () => {
  for (const code of [
    "SEARCH_LIMIT_REACHED",
    "SEARCH_BUDGET_UNCONFIGURED",
    "SEARCH_BUDGET_UNAVAILABLE",
  ] as const) {
    const { deps: d, calls } = deps(async () => json([]), {
      reserve: async () => {
        throw new SearchBlockedError(code, "차단");
      },
    });
    const r = await handlePlaceSearch(searchRequest("돈카츠"), d);
    assert.equal(r.status, code === "SEARCH_LIMIT_REACHED" ? 429 : 503);
    assert.equal((await r.json()).code, code);
    assert.equal(calls.urls.length + calls.failures, 0);
  }
  for (const [name, fetcher, status, code] of [
    ["quota", async () => xmlError("22"), 429, "SEARCH_PROVIDER_LIMIT"],
    ["bad key", async () => xmlError("30"), 503, "SEARCH_DISABLED"],
    [
      "http 500",
      async () => new Response("oops", { status: 500 }),
      502,
      undefined,
    ],
    [
      "network",
      async () => {
        throw new TypeError("fetch failed");
      },
      502,
      undefined,
    ],
  ] as const) {
    const { deps: d, calls } = deps(fetcher as typeof fetch);
    const r = await handlePlaceSearch(searchRequest("돈카츠"), d);
    assert.equal(r.status, status, name);
    assert.equal((await r.json()).code, code, name);
    assert.equal(calls.failures, 1, name);
  }
  const { deps: ok, calls } = deps(async () => json([store()]));
  await handlePlaceSearch(searchRequest("돈카츠"), ok);
  assert.equal(calls.failures, 0);
});

test("상세: 가게 번호 형식을 검사하고, 없는 가게는 404로 응답한다", async () => {
  const { deps: bad, calls } = deps(async () => json([]));
  assert.equal(
    (await handlePlaceDetails(new Request("http://x"), "../x", bad)).status,
    400,
  );
  assert.equal(calls.reserved, 0);
  const { deps: d, calls: c2 } = deps(async () => json([store()]));
  const r = await handlePlaceDetails(new Request("http://x"), "1001", d);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).placeId, "1001");
  assert.equal(c2.urls[0].pathname.endsWith("/storeOne"), true);
  assert.equal(c2.urls[0].searchParams.get("key"), "1001");
  const { deps: none } = deps(async () =>
    Response.json({ header: { resultCode: "03" } }),
  );
  assert.equal(
    (await handlePlaceDetails(new Request("http://x"), "1001", none)).status,
    404,
  );
});

test("같은 건물: 건물관리번호로 음식점만 조회한다", async () => {
  const { deps: bad, calls } = deps(async () => json([]));
  assert.equal(
    (await handleBuildingStores(new Request("http://x"), "abc", bad)).status,
    400,
  );
  assert.equal(calls.reserved, 0);
  const { deps: d, calls: c2 } = deps(async () =>
    json([store({ bizesId: "a" }), store({ bizesId: "b", lat: "" })]),
  );
  const r = await handleBuildingStores(
    new Request("http://x"),
    "1120011400100010000000001",
    d,
  );
  assert.deepEqual(
    (await r.json()).map((p: Place) => p.placeId),
    ["a"],
  );
  const url = c2.urls[0];
  assert.equal(url.pathname.endsWith("/storeListInBuilding"), true);
  assert.equal(url.searchParams.get("key"), "1120011400100010000000001");
  assert.equal(url.searchParams.get("indsLclsCd"), "I2");
});

test("모의 제공자는 공공데이터 응답 모양으로 모의 가게를 돌려주고 외부로 나가지 않는다", async () => {
  const { deps: d } = deps(mockStoreFetch);
  const search = await handlePlaceSearch(searchRequest("맛집"), d);
  assert.deepEqual(
    (await search.json()).items.map((p: Place) => p.placeId).sort(),
    ["mock-seongsu-cutlet", "mock-seongsu-pasta"],
  );
  const cutlet = mockPlaces.find((p) => p.placeId === "mock-seongsu-cutlet")!;
  const details = await handlePlaceDetails(
    new Request("http://x"),
    cutlet.placeId,
    d,
  );
  assert.deepEqual(await details.json(), cutlet);
  const building = await handleBuildingStores(
    new Request("http://x"),
    cutlet.buildingId!,
    d,
  );
  assert.deepEqual(
    (await building.json()).map((p: Place) => p.placeId),
    [cutlet.placeId],
  );
  await assert.rejects(
    mockStoreFetch("https://example.com"),
    /forbids external network/,
  );
});
