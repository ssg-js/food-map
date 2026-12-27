import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PIN_OVERLAP_PX,
  groupPins,
  toWorldPixel,
  visibleLabels,
  worldWidth,
} from "../../src/shared/lib/map/pin-groups";
import { foodIcon, pinHtml, pinLabel } from "../../src/shared/lib/map/pin-view";

const world = worldWidth(127, 127.01, 1000);
const at = (id: string, eastPx: number, title = id) => ({
  id,
  title,
  latitude: 37.5,
  longitude: 127 + (eastPx * 360) / world,
});

test("핀이 화면에서 겹치면 앞의 가게에 묶고, 떨어져 있으면 따로 둔다", () => {
  const points = [
    at("a", 0),
    at("same", 0),
    at("near", PIN_OVERLAP_PX - 1),
    at("far", PIN_OVERLAP_PX + 1),
  ];
  const groups = groupPins(points, world);
  assert.deepEqual(
    groups.map((g) => g.members.map((m) => m.id)),
    [["a", "same", "near"], ["far"]],
  );
  assert.deepEqual([groups[0].id, groups[0].longitude], ["a", 127]);
  // 확대하면 좌표가 다른 가게는 풀리고, 같은 건물 좌표는 계속 묶인다.
  assert.deepEqual(
    groupPins(points, world * 32).map((g) => g.members.length),
    [2, 1, 1],
  );
  assert.deepEqual(groupPins([], world), []);
});

test("좌표를 지도 픽셀로 바꾼다", () => {
  assert.deepEqual(toWorldPixel({ latitude: 0, longitude: 0 }, 256), {
    x: 128,
    y: 128,
  });
  assert.ok(toWorldPixel({ latitude: 37, longitude: 127 }, 256).y < 128);
});

test("이름표는 앞의 핀부터 보이고, 다른 이름표나 핀을 가리면 숨긴다", () => {
  const groups = groupPins(
    [
      at("a", 0, "가나다라마"),
      at("b", 40, "가나다라마"),
      at("c", 300, "가나다라마"),
    ],
    world,
  );
  const shown = visibleLabels(groups, world, (g) => g.members[0].title);
  assert.deepEqual([...shown], ["a", "c"]);
});

test("핀에는 음식 아이콘, 겹친 수, 이름과 별점이 들어가고 가게 이름은 HTML로 해석되지 않는다", () => {
  assert.equal(foodIcon("카페"), "☕");
  assert.equal(foodIcon("일식 회/초밥"), "🍣");
  assert.equal(foodIcon("돼지고기 구이/찜"), "🥩");
  assert.equal(foodIcon("닭/오리고기 구이/찜"), "🍗");
  assert.equal(foodIcon("국/탕/찌개류"), "🍲");
  assert.equal(foodIcon("처음 보는 업종"), foodIcon());
  const html = pinHtml({
    name: '<img src=x onerror="a">',
    rating: 4.5,
    more: 3,
    labelVisible: true,
  });
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /\+3</);
  assert.match(html, /★4\.5/);
  const single = pinHtml({ name: "정희", more: 0, labelVisible: false });
  assert.doesNotMatch(single, /map-pin-more|★/);
  assert.equal(pinLabel({ name: "정희", rating: 4 }), "정희 ★4.0");
});
