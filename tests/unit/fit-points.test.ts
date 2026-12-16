import { test } from "node:test";
import assert from "node:assert/strict";
import { inViewport, viewportFromCenter } from "@food-map/registration";
import { fitCamera } from "../../src/shared/ui/map/fit-points";

const seongsu = { id: "a", latitude: 37.5445, longitude: 127.0557 };
const gangnam = { id: "b", latitude: 37.4979, longitude: 127.0276 };

test("핀이 없으면 카메라를 바꾸지 않는다", () => {
  assert.equal(fitCamera([], 800, 600), null);
});

test("핀 하나는 그 위치를 가까이 보여준다", () => {
  assert.deepEqual(fitCamera([seongsu], 800, 600), {
    latitude: seongsu.latitude,
    longitude: seongsu.longitude,
    zoom: 16,
  });
});

test("떨어진 핀들은 모두 화면 안에 들어오도록 축소한다", () => {
  const camera = fitCamera([seongsu, gangnam], 800, 600);
  assert.ok(camera);
  assert.ok(camera.zoom < 16);
  const bounds = viewportFromCenter(camera, camera.zoom, 800, 600);
  assert.ok([seongsu, gangnam].every((p) => inViewport(p, bounds)));
});
