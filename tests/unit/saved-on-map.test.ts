import { test } from "node:test";
import assert from "node:assert/strict";
import type { Category } from "@food-map/registration";
import {
  chipCategories,
  filtersFromChips,
  orderCategoryChips,
  toggleChip,
} from "../../src/features/saved-restaurants/model/category-chips";
import {
  addRecentSearch,
  RECENT_SEARCH_LIMIT,
} from "../../src/features/place-registration/model/recent-searches";

const category = (id: string, kind: Category["kind"]): Category =>
  ({ id, name: id, kind }) as Category;
const togo = category("togo", "PURPOSE");
const fav = category("fav", "PURPOSE");
const chinese = category("chinese", "FOOD");
const katsu = category("katsu", "FOOD");
const jjamppong = category("jjamppong", "DISH");
const legacy = category("legacy", "UNCLASSIFIED");
const all = [togo, fav, chinese, katsu, jjamppong];

test("지도 칩에는 거를 수 있는 카테고리만 나오고 분류 전 카테고리는 빠진다", () => {
  assert.deepEqual(
    chipCategories([...all, legacy]).map((c) => c.id),
    ["togo", "fav", "chinese", "katsu", "jjamppong"],
  );
});

test("칩을 고르면 맨 앞으로 오고, 나중에 고른 칩이 더 앞에 온다", () => {
  const one = toggleChip([], "katsu");
  assert.deepEqual(one, ["katsu"]);
  const two = toggleChip(one, "fav");
  assert.deepEqual(two, ["fav", "katsu"]);
  assert.deepEqual(
    orderCategoryChips(all, two).map((c) => c.id),
    ["fav", "katsu", "togo", "chinese", "jjamppong"],
    "고르지 않은 칩은 원래 순서를 지킨다",
  );
  assert.deepEqual(toggleChip(two, "fav"), ["katsu"], "다시 누르면 해제된다");
});

test("고른 id 중 지워진 카테고리는 칩 순서와 필터에서 건너뛴다", () => {
  assert.deepEqual(
    orderCategoryChips(all, ["gone", "chinese"]).map((c) => c.id),
    ["chinese", "togo", "fav", "katsu", "jjamppong"],
  );
  assert.deepEqual(filtersFromChips(all, ["gone", "chinese"]), {
    purpose: [],
    food: ["chinese"],
    dish: [],
  });
});

test("고른 칩은 그룹별 필터로 바뀐다(같은 그룹은 OR, 그룹 사이는 AND로 서버가 거른다)", () => {
  assert.deepEqual(
    filtersFromChips(all, ["katsu", "togo", "chinese", "jjamppong"]),
    { purpose: ["togo"], food: ["katsu", "chinese"], dish: ["jjamppong"] },
  );
});

test("최근 검색어는 같은 말을 하나만 두고 맨 앞으로 올리며 최대 개수로 자른다", () => {
  assert.deepEqual(addRecentSearch(["강남역 돈카츠"], "  성수동   짬뽕 "), [
    "성수동 짬뽕",
    "강남역 돈카츠",
  ]);
  assert.deepEqual(
    addRecentSearch(["성수동 짬뽕", "강남역 돈카츠"], "강남역 돈카츠"),
    ["강남역 돈카츠", "성수동 짬뽕"],
  );
  assert.deepEqual(
    addRecentSearch(["a"], "   "),
    ["a"],
    "빈 검색어는 남기지 않는다",
  );
  const full = Array.from({ length: RECENT_SEARCH_LIMIT }, (_, i) => `q${i}`);
  const next = addRecentSearch(full, "new");
  assert.equal(next.length, RECENT_SEARCH_LIMIT);
  assert.equal(next[0], "new");
  assert.ok(
    !next.includes(`q${RECENT_SEARCH_LIMIT - 1}`),
    "가장 오래된 것이 빠진다",
  );
});
