import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRegistrationApi,
  mockPlaces,
  readMapEvent,
  validPickTarget,
} from "../../packages/registration/src/index";

const cutlet = mockPlaces.find((p) => p.placeId === "mock-seongsu-cutlet")!;
const coordinate = { latitude: 37.5, longitude: 127 };

test("지도 선택은 장소 아이콘의 Place ID가 있어야만 유효하다", () => {
  assert.ok(validPickTarget({ placeId: "ChIJ", coordinate }));
  for (const invalid of [
    null,
    {},
    { coordinate }, // 건물·빈 곳 클릭: 장소 선택이 아니다
    { placeId: "", coordinate },
    { placeId: "x".repeat(513), coordinate },
    { placeId: "p", coordinate: { latitude: 91, longitude: 0 } },
    { placeId: "p", coordinate: { latitude: Number.NaN, longitude: 0 } },
  ])
    assert.equal(validPickTarget(invalid), false, JSON.stringify(invalid));
});

test("지도 프레임의 pick 이벤트는 Place ID가 있을 때만 받고 필요한 필드만 남긴다", () => {
  assert.deepEqual(
    readMapEvent({
      type: "pick",
      target: { placeId: "p", coordinate, extra: 1 },
    }),
    { type: "pick", target: { placeId: "p", coordinate } },
  );
  assert.equal(readMapEvent({ type: "pick", target: { coordinate } }), null);
  assert.equal(
    readMapEvent({
      type: "pick",
      target: { placeId: "p", coordinate: { latitude: "37" } },
    }),
    null,
  );
});

test("공용 API는 Place ID로 장소 하나를 조회하고 응답을 검증한다", async () => {
  const urls: string[] = [];
  const api = createRegistrationApi("", async (url) => {
    urls.push(String(url));
    return Response.json(cutlet);
  });
  assert.deepEqual(await api.place("places/abc 1"), cutlet);
  assert.equal(urls[0], "/api/places/places%2Fabc%201");
  const broken = createRegistrationApi("", async () =>
    Response.json({ placeId: 1 }),
  );
  await assert.rejects(broken.place("x"), /장소 응답을 확인하지 못했어요/);
});

test("주변 검색 API는 더 이상 공용 API에 없다", () => {
  const api = createRegistrationApi("", async () => Response.json([]));
  assert.equal("nearby" in api, false);
});
