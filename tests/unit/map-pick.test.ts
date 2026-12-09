import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRegistrationApi,
  distanceMeters,
  loadPickCandidates,
  mockPlaces,
  pickPreferred,
  readMapEvent,
  validPickTarget,
  PICK_RADIUS_METERS,
  type Place,
} from "../../packages/registration/src/index";
import {
  handlePlaceNearby,
  NEARBY_ENDPOINT,
  NEARBY_FIELD_MASK,
} from "../../src/shared/lib/google-places/nearby-handler";
import { mockGoogleFetch } from "../../src/shared/lib/google-places/provider";
import { SearchBlockedError } from "../../src/shared/lib/google-places/search-budget";
import {
  coordinateAtPoint,
  isTap,
  TAP_TOLERANCE_PX,
} from "../../src/shared/ui/map/mock-map-geometry";

const cutlet = mockPlaces.find((p) => p.placeId === "mock-seongsu-cutlet")!;
const place = (placeId: string): Place => ({
  placeId,
  name: placeId,
  address: "서울",
  location: { latitude: 37.5, longitude: 127 },
});
const nearbyRequest = (query: string) =>
  new Request(`http://localhost/api/places/nearby?${query}`);
const okDeps = (fetcher: typeof fetch) => ({
  enabled: true,
  apiKey: "test-key",
  reserve: async () => {},
  fetcher,
});

test("지도 선택 위치는 좌표가 유효해야 하고 Place ID는 선택 사항이다", () => {
  assert.ok(validPickTarget({ coordinate: { latitude: 37.5, longitude: 127 } }));
  assert.ok(
    validPickTarget({ coordinate: { latitude: 37.5, longitude: 127 }, placeId: "ChIJ" }),
  );
  for (const invalid of [
    null,
    {},
    { coordinate: { latitude: 91, longitude: 0 } },
    { coordinate: { latitude: Number.NaN, longitude: 0 } },
    { coordinate: { latitude: 0, longitude: 0 }, placeId: "" },
    { coordinate: { latitude: 0, longitude: 0 }, placeId: "x".repeat(513) },
  ])
    assert.equal(validPickTarget(invalid), false, JSON.stringify(invalid));
});

test("지도 프레임의 pick 이벤트는 검증하고 필요한 필드만 남긴다", () => {
  assert.deepEqual(
    readMapEvent({
      type: "pick",
      target: { coordinate: { latitude: 37.5, longitude: 127 }, placeId: "p", extra: 1 },
    }),
    { type: "pick", target: { coordinate: { latitude: 37.5, longitude: 127 }, placeId: "p" } },
  );
  assert.deepEqual(
    readMapEvent({ type: "pick", target: { coordinate: { latitude: 37.5, longitude: 127 } } }),
    { type: "pick", target: { coordinate: { latitude: 37.5, longitude: 127 } } },
  );
  assert.equal(readMapEvent({ type: "pick", target: { coordinate: { latitude: "37" } } }), null);
});

test("누른 가게가 후보에 있으면 그 가게, 후보가 하나면 그 장소, 아니면 선택하지 않는다", () => {
  const coordinate = { latitude: 37.5, longitude: 127 };
  const a = place("a"),
    b = place("b");
  assert.equal(pickPreferred([a, b], { coordinate, placeId: "b" }), b);
  assert.equal(pickPreferred([a], { coordinate, placeId: "other" }), a);
  assert.equal(pickPreferred([a], { coordinate }), a);
  assert.equal(pickPreferred([a, b], { coordinate }), null);
  assert.equal(pickPreferred([], { coordinate, placeId: "a" }), null);
});

test("두 좌표 사이 거리를 미터로 계산한다", () => {
  const seoul = { latitude: 37.5665, longitude: 126.978 };
  assert.equal(distanceMeters(seoul, seoul), 0);
  const oneDegreeNorth = distanceMeters(
    { latitude: 0, longitude: 0 },
    { latitude: 1, longitude: 0 },
  );
  assert.ok(Math.abs(oneDegreeNorth - 111_195) < 10, String(oneDegreeNorth));
});

test("모의 지도의 화면 좌표를 위경도로 바꾸고, 짧은 이동만 누른 것으로 본다", () => {
  const bounds = { south: 37, west: 127, north: 38, east: 128 };
  const size = { width: 200, height: 100 };
  assert.deepEqual(coordinateAtPoint(bounds, size, { x: 0, y: 0 }), {
    latitude: 38,
    longitude: 127,
  });
  assert.deepEqual(coordinateAtPoint(bounds, size, { x: 100, y: 50 }), {
    latitude: 37.5,
    longitude: 127.5,
  });
  // 날짜변경선을 넘는 범위
  const crossing = coordinateAtPoint(
    { south: 0, west: 170, north: 10, east: -170 },
    size,
    { x: 150, y: 0 },
  );
  assert.equal(crossing.longitude, -175);
  assert.ok(isTap({ x: 0, y: 0 }, { x: TAP_TOLERANCE_PX, y: 0 }));
  assert.equal(isTap({ x: 0, y: 0 }, { x: TAP_TOLERANCE_PX + 1, y: 0 }), false);
});

test("주변 검색은 잘못된 좌표를 외부 호출 없이 거절한다", async () => {
  for (const query of ["", "lat=37.5", "lat=abc&lng=127", "lat=95&lng=127", `lat=${"1".repeat(40)}&lng=127`]) {
    let reserved = 0,
      fetched = 0;
    const response = await handlePlaceNearby(nearbyRequest(query), {
      enabled: true,
      apiKey: "k",
      reserve: async () => {
        reserved++;
      },
      fetcher: async () => {
        fetched++;
        return Response.json({});
      },
    });
    assert.equal(response.status, 400, query);
    assert.equal(reserved + fetched, 0, query);
  }
});

test("주변 검색은 예약 후 반경 50m 음식점을 거리순으로 한 번만 요청한다", async () => {
  const events: string[] = [];
  let sent: { url: string; init?: RequestInit } | null = null;
  const response = await handlePlaceNearby(nearbyRequest("lat=37.5445&lng=127.0557"), {
    enabled: true,
    apiKey: "test-key",
    reserve: async () => {
      events.push("reserve");
    },
    fetcher: async (url, init) => {
      events.push("fetch");
      sent = { url: String(url), init };
      return Response.json({
        places: [
          {
            id: "p1",
            displayName: { text: "가게" },
            formattedAddress: "서울",
            location: { latitude: 37.5445, longitude: 127.0557 },
            rating: 4.5,
          },
          { id: "broken" },
        ],
      });
    },
  });
  assert.deepEqual(events, ["reserve", "fetch"]);
  assert.equal(sent!.url, NEARBY_ENDPOINT);
  assert.equal(sent!.init?.method, "POST");
  assert.equal(sent!.init?.cache, "no-store");
  const headers = new Headers(sent!.init?.headers);
  assert.equal(headers.get("X-Goog-FieldMask"), NEARBY_FIELD_MASK);
  assert.equal(headers.get("X-Goog-Api-Key"), "test-key");
  assert.deepEqual(JSON.parse(String(sent!.init?.body)), {
    includedTypes: ["restaurant"],
    maxResultCount: 10,
    rankPreference: "DISTANCE",
    languageCode: "ko",
    locationRestriction: {
      circle: {
        center: { latitude: 37.5445, longitude: 127.0557 },
        radius: PICK_RADIUS_METERS,
      },
    },
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control")!, /no-store/);
  assert.deepEqual(await response.json(), [
    {
      placeId: "p1",
      name: "가게",
      address: "서울",
      location: { latitude: 37.5445, longitude: 127.0557 },
      attributions: [],
    },
  ]);
});

test("주변에 결과가 없으면 빈 목록을 돌려준다", async () => {
  const response = await handlePlaceNearby(
    nearbyRequest("lat=37.5&lng=127"),
    okDeps(async () => Response.json({})),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), []);
});

test("주변 검색: 비활성·한도 차단은 외부 호출하지 않고, 제공자 실패는 실패로 기록한다", async () => {
  const disabled = await handlePlaceNearby(nearbyRequest("lat=37.5&lng=127"), {
    ...okDeps(async () => Response.json({})),
    enabled: false,
  });
  assert.equal(disabled.status, 503);
  assert.equal((await disabled.json()).code, "SEARCH_DISABLED");

  let fetched = 0;
  const blocked = await handlePlaceNearby(nearbyRequest("lat=37.5&lng=127"), {
    ...okDeps(async () => {
      fetched++;
      return Response.json({});
    }),
    reserve: async () => {
      throw new SearchBlockedError(
        "SEARCH_LIMIT_REACHED",
        "차단",
        new Date(Date.now() + 60_000).toISOString(),
      );
    },
  });
  assert.equal(blocked.status, 429);
  assert.equal(fetched, 0);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);

  for (const [name, fetcher, status] of [
    ["provider 500", async () => new Response("", { status: 500 }), 502],
    ["provider 429", async () => new Response("", { status: 429 }), 429],
    [
      "network error",
      async () => {
        throw new TypeError("fetch failed");
      },
      502,
    ],
  ] as const) {
    let failures = 0;
    const response = await handlePlaceNearby(nearbyRequest("lat=37.5&lng=127"), {
      ...okDeps(fetcher as typeof fetch),
      onFailure: async () => {
        failures++;
      },
    });
    assert.equal(response.status, status, name);
    assert.equal(failures, 1, name);
  }
});

test("모의 제공자는 반경 안의 모의 장소를 가까운 순서로 돌려준다", async () => {
  const response = await handlePlaceNearby(
    nearbyRequest(`lat=${cutlet.location!.latitude}&lng=${cutlet.location!.longitude}`),
    okDeps(mockGoogleFetch),
  );
  assert.deepEqual(
    (await response.json()).map((p: Place) => p.placeId),
    ["mock-seongsu-cutlet"],
  );
  const far = await handlePlaceNearby(
    nearbyRequest("lat=33.4996&lng=126.5312"),
    okDeps(mockGoogleFetch),
  );
  assert.deepEqual(await far.json(), []);
});

test("앱·웹 공용 API는 위치를 쿼리로 보내고 응답 형식을 검증한다", async () => {
  const urls: string[] = [];
  const api = createRegistrationApi("https://api.example.test", async (url) => {
    urls.push(String(url));
    return Response.json([cutlet]);
  });
  assert.deepEqual(
    await api.nearby({ coordinate: { latitude: 37.5445, longitude: 127.0557 } }),
    [cutlet],
  );
  assert.equal(urls[0], "https://api.example.test/api/places/nearby?lat=37.5445&lng=127.0557");
  await assert.rejects(
    api.nearby({ coordinate: { latitude: 100, longitude: 0 } }),
    /위치를 확인하지 못했어요/,
  );
  assert.equal(urls.length, 1);
  const broken = createRegistrationApi("", async () => Response.json([{ id: 1 }]));
  await assert.rejects(
    broken.nearby({ coordinate: { latitude: 37.5, longitude: 127 } }),
    /응답을 확인하지 못했어요/,
  );
});

test("가게 아이콘을 누르면 그 장소 하나만, 건물을 누르면 주변 음식점을 불러온다", async () => {
  const calls: string[] = [];
  const pickApi = {
    async place(placeId: string) {
      calls.push(`place:${placeId}`);
      return place(placeId);
    },
    async nearby() {
      calls.push("nearby");
      return [place("a"), place("b")];
    },
  };
  const coordinate = { latitude: 37.5, longitude: 127 };
  const icon = await loadPickCandidates(pickApi, { coordinate, placeId: "cafe-1" });
  assert.deepEqual(icon.map((p) => p.placeId), ["cafe-1"]);
  assert.equal(pickPreferred(icon, { coordinate, placeId: "cafe-1" })?.placeId, "cafe-1");
  const building = await loadPickCandidates(pickApi, { coordinate });
  assert.deepEqual(building.map((p) => p.placeId), ["a", "b"]);
  assert.deepEqual(calls, ["place:cafe-1", "nearby"]);
});

test("공용 API는 Place ID로 장소 하나를 조회하고 응답을 검증한다", async () => {
  const urls: string[] = [];
  const api = createRegistrationApi("", async (url) => {
    urls.push(String(url));
    return Response.json(cutlet);
  });
  assert.deepEqual(await api.place("places/abc 1"), cutlet);
  assert.equal(urls[0], "/api/places/places%2Fabc%201");
  const broken = createRegistrationApi("", async () => Response.json({ placeId: 1 }));
  await assert.rejects(broken.place("x"), /장소 응답을 확인하지 못했어요/);
});
