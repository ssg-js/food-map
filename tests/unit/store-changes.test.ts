import { test } from "node:test";
import assert from "node:assert/strict";
import {
  distanceMeters,
  snapshotDiffers,
} from "../../src/shared/lib/store-changes";

const place = {
  placeId: "S1",
  name: "성수돈까스",
  address: "서울특별시 성동구 성수이로 1",
  location: { latitude: 37.545, longitude: 127.055 },
};

test("두 좌표 거리: 위도 0.001도는 약 111m", () => {
  const d = distanceMeters(
    { latitude: 37.545, longitude: 127.055 },
    { latitude: 37.546, longitude: 127.055 },
  );
  assert.ok(Math.abs(d - 111.3) < 1, String(d));
});

test("저장한 정보와 최신 정보 비교: 상호·주소·위치(30m 넘게)가 다를 때만 바뀐 것으로 본다", () => {
  assert.equal(snapshotDiffers(place, { ...place }), false);
  // 공백 차이와 측량 오차 수준의 좌표 차이는 무시
  assert.equal(
    snapshotDiffers(place, {
      ...place,
      address: " 서울특별시  성동구 성수이로 1 ",
      location: { latitude: 37.5451, longitude: 127.055 },
    }),
    false,
  );
  assert.equal(snapshotDiffers(place, { ...place, name: "성수돈가스" }), true);
  assert.equal(
    snapshotDiffers(place, { ...place, address: "서울특별시 성동구 새주소 2" }),
    true,
  );
  assert.equal(
    snapshotDiffers(place, {
      ...place,
      location: { latitude: 37.546, longitude: 127.055 },
    }),
    true,
  );
});
