import { test } from "node:test";
import assert from "node:assert/strict";
import { signupInputError } from "@food-map/registration";
import {
  SIGNUP_DEFAULT_MAX_USERS,
  clientAddress,
  signupSettings,
} from "../../src/shared/lib/signup-policy";

const ok = {
  username: "new_user1",
  password: "long-enough-pass",
  passwordConfirmation: "long-enough-pass",
  acceptTerms: true,
};

test("회원가입 입력: 아이디·비밀번호 길이·확인·동의를 순서대로 검사한다", () => {
  assert.equal(signupInputError(ok), null);
  assert.match(signupInputError({ ...ok, username: "ab" })!, /아이디/);
  assert.match(signupInputError({ ...ok, username: "한글아이디" })!, /아이디/);
  assert.match(
    signupInputError({ ...ok, password: "short", passwordConfirmation: "short" })!,
    /12~128자/,
  );
  assert.match(
    signupInputError({ ...ok, passwordConfirmation: "different-pass" })!,
    /일치하지/,
  );
  assert.match(signupInputError({ ...ok, acceptTerms: false })!, /동의/);
  // 앞뒤 공백은 서버도 지우고 저장한다.
  assert.equal(signupInputError({ ...ok, username: "  new_user1 " }), null);
});

test("가입 스위치: 기본은 열림, SIGNUP_ENABLED=false일 때만 닫힌다", () => {
  assert.equal(signupSettings({}).enabled, true);
  assert.equal(signupSettings({ SIGNUP_ENABLED: "true" }).enabled, true);
  assert.equal(signupSettings({ SIGNUP_ENABLED: "false" }).enabled, false);
  assert.equal(signupSettings({ SIGNUP_ENABLED: " FALSE " }).enabled, false);
});

test("가입 인원 상한: 양의 정수만 받고 아니면 기본값", () => {
  assert.equal(signupSettings({}).maxUsers, SIGNUP_DEFAULT_MAX_USERS);
  assert.equal(signupSettings({ SIGNUP_MAX_USERS: "5" }).maxUsers, 5);
  for (const bad of ["0", "-1", "2.5", "many", ""])
    assert.equal(
      signupSettings({ SIGNUP_MAX_USERS: bad }).maxUsers,
      SIGNUP_DEFAULT_MAX_USERS,
    );
});

test("시도 제한 주소: x-real-ip → x-forwarded-for 첫 값 → unknown", () => {
  assert.equal(clientAddress(new Headers({ "x-real-ip": "1.2.3.4" })), "1.2.3.4");
  assert.equal(
    clientAddress(new Headers({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" })),
    "5.6.7.8",
  );
  assert.equal(clientAddress(new Headers()), "unknown");
});
