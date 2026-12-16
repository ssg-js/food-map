import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_VERIFY_TTL_MS,
  AdminPasskeyError,
  CHALLENGE_TTL_MS,
  DEFAULT_PASSKEY_NAME,
  challengeValid,
  isAdminVerified,
  passkeyName,
  registrationRule,
  relyingParty,
} from "../../src/shared/lib/admin-passkey-policy";

const now = Date.parse("2026-12-16T12:00:00Z");

test("어드민 확인은 10분 동안만 유효하고 미래 시각은 받지 않는다", () => {
  assert.equal(isAdminVerified(null, now), false);
  assert.equal(isAdminVerified(new Date(now - 1000), now), true);
  assert.equal(
    isAdminVerified(new Date(now - ADMIN_VERIFY_TTL_MS), now),
    false,
  );
  assert.equal(isAdminVerified(new Date(now + 60_000), now), false);
  assert.equal(challengeValid(new Date(now - CHALLENGE_TTL_MS + 1), now), true);
  assert.equal(challengeValid(new Date(now - CHALLENGE_TTL_MS), now), false);
});

test("첫 기기는 복구 키가 있어야 하고, 이후 기기는 등록된 기기 확인이 있어야 한다", () => {
  assert.deepEqual(
    registrationRule({
      passkeyCount: 0,
      verified: false,
      recoveryKeyMatched: false,
    }),
    { allowed: false, reason: "RECOVERY_KEY_REQUIRED" },
  );
  // 첫 기기는 세션이 확인돼 있어도(있을 수 없지만) 복구 키 없이는 안 된다.
  assert.equal(
    registrationRule({
      passkeyCount: 0,
      verified: true,
      recoveryKeyMatched: false,
    }).allowed,
    false,
  );
  assert.deepEqual(
    registrationRule({
      passkeyCount: 0,
      verified: false,
      recoveryKeyMatched: true,
    }),
    { allowed: true },
  );
  assert.deepEqual(
    registrationRule({
      passkeyCount: 1,
      verified: false,
      recoveryKeyMatched: true,
    }),
    { allowed: false, reason: "VERIFY_REQUIRED" },
  );
  assert.deepEqual(
    registrationRule({
      passkeyCount: 2,
      verified: true,
      recoveryKeyMatched: false,
    }),
    { allowed: true },
  );
});

test("기기 이름은 공백을 정리하고 비면 기본 이름, 너무 길면 거절한다", () => {
  assert.equal(passkeyName("  내   맥북 "), "내 맥북");
  assert.equal(passkeyName(""), DEFAULT_PASSKEY_NAME);
  assert.equal(passkeyName(undefined), DEFAULT_PASSKEY_NAME);
  assert.throws(() => passkeyName("가".repeat(31)), AdminPasskeyError);
});

test("패스키 사이트는 신뢰하는 출처에서만 정하고 IP 주소는 받지 않는다", () => {
  const trusted = [
    "http://localhost:3000",
    "https://food.example.com",
    "http://127.0.0.1:3000",
  ];
  assert.deepEqual(relyingParty("http://localhost:3000", trusted), {
    rpID: "localhost",
    origin: "http://localhost:3000",
  });
  assert.equal(
    relyingParty("https://food.example.com", trusted).rpID,
    "food.example.com",
  );
  for (const origin of [null, "https://evil.example.com"])
    assert.throws(
      () => relyingParty(origin, trusted),
      (e: unknown) => e instanceof AdminPasskeyError && e.status === 403,
    );
  assert.throws(
    () => relyingParty("http://127.0.0.1:3000", trusted),
    (e: unknown) =>
      e instanceof AdminPasskeyError && e.code === "PASSKEY_IP_ORIGIN",
  );
});
