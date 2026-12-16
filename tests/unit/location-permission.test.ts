import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fromBrowserPermission,
  permissionRestored,
} from "@food-map/registration";

test("브라우저 권한 상태: denied는 다시 물을 수 없는 blocked", () => {
  assert.equal(fromBrowserPermission("denied"), "blocked");
  assert.equal(fromBrowserPermission("granted"), "granted");
  assert.equal(fromBrowserPermission("prompt"), "prompt");
});

test("막혀 있던 권한이 허용으로 바뀔 때만 위치를 다시 찾는다", () => {
  assert.equal(permissionRestored("blocked", "granted"), true);
  // 처음 확인(unknown → granted)이나 이미 허용된 상태에서는 자동 요청하지 않는다
  assert.equal(permissionRestored("unknown", "granted"), false);
  assert.equal(permissionRestored("granted", "granted"), false);
  assert.equal(permissionRestored("prompt", "granted"), false);
  assert.equal(permissionRestored("blocked", "prompt"), false);
});
