import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACCOUNT_ROLES,
  ADMIN_ENTRY_PATH,
  isActiveAccountRole,
  isOperatorRole,
} from "@food-map/registration";

test("서비스에 로그인할 수 있는 권한은 USER와 OPERATOR뿐이다", () => {
  assert.equal(isActiveAccountRole("USER"), true);
  assert.equal(isActiveAccountRole("OPERATOR"), true);
  assert.equal(isActiveAccountRole("PENDING"), false);
  assert.equal(isActiveAccountRole("QUARANTINED"), false);
  assert.equal(isActiveAccountRole(undefined), false);
  assert.equal(isActiveAccountRole(""), false);
});

test("관리자 표시와 어드민 진입은 OPERATOR에게만 보인다", () => {
  assert.equal(isOperatorRole("OPERATOR"), true);
  for (const role of ["USER", "PENDING", "QUARANTINED", "operator", null])
    assert.equal(isOperatorRole(role), false);
  assert.equal(ADMIN_ENTRY_PATH, "/admin");
});

test("공용 권한 목록과 DB enum Role의 값이 같다", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  const body = /enum Role \{([^}]*)\}/.exec(schema)?.[1] ?? "";
  const values = body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("//"));
  assert.deepEqual(values, [...ACCOUNT_ROLES]);
});
