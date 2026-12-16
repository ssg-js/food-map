import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeFilterCount,
  normalizeSavedSearch,
  SAVED_SEARCH_MAX_LENGTH,
  toggleFilter,
} from "../../src/features/saved-restaurants/hooks/useSavedOnMap";

test("내 맛집 필터는 그룹별로 카테고리를 켜고 끄며 다른 그룹은 건드리지 않는다", () => {
  const empty = { purpose: [], food: [], dish: [] };
  const one = toggleFilter(empty, "food", "korean");
  assert.deepEqual(one, { purpose: [], food: ["korean"], dish: [] });
  const two = toggleFilter(one, "dish", "noodle");
  assert.deepEqual(two, { purpose: [], food: ["korean"], dish: ["noodle"] });
  assert.equal(activeFilterCount(two), 2);
  assert.deepEqual(toggleFilter(two, "food", "korean"), {
    purpose: [],
    food: [],
    dish: ["noodle"],
  });
  assert.deepEqual(
    empty,
    { purpose: [], food: [], dish: [] },
    "원본은 바꾸지 않는다",
  );
});

test("내 맛집 검색어는 앞뒤 공백을 지우고 최대 길이로 자르며, 공백만 있으면 검색하지 않는다", () => {
  assert.equal(normalizeSavedSearch("  돈카츠 "), "돈카츠");
  assert.equal(normalizeSavedSearch("   "), "");
  assert.equal(
    normalizeSavedSearch("가".repeat(SAVED_SEARCH_MAX_LENGTH + 5)).length,
    SAVED_SEARCH_MAX_LENGTH,
  );
});
