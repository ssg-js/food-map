import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  communityQueryKeys,
  nicknameError,
  nicknameKey,
  personalQueryKeys,
} from "@food-map/registration";

test("닉네임: 한글·영문·숫자·밑줄 2~12자만 받고, 운영자 사칭과 로그인 아이디를 막는다", () => {
  assert.equal(nicknameError("돈가스탐험가"), null);
  assert.equal(nicknameError("  Mat_zip1 "), null);
  assert.match(nicknameError("한")!, /2~12자/);
  assert.match(nicknameError("가".repeat(13))!, /2~12자/);
  for (const bad of ["맛 집", "a/b", "<b>x", "😀😀", "ㅋㅋ"])
    assert.match(nicknameError(bad)!, /2~12자/, bad);
  assert.match(nicknameError("관리자1")!, /운영자/);
  assert.match(nicknameError("Admin_kr")!, /운영자/);
  assert.match(nicknameError("MyLogin", "mylogin")!, /로그인 아이디/);
  // 대소문자와 자모 분리 표기가 달라도 같은 닉네임이다.
  assert.equal(nicknameKey("MatZip"), nicknameKey("matzip"));
  assert.equal(nicknameKey("돈가스".normalize("NFD")), nicknameKey("돈가스"));
});

test("키워드·저장 수는 저장 목록이 바뀔 때 함께 새로 불러오는 query key를 쓴다", () => {
  const catalog = personalQueryKeys.catalog("me");
  const social = communityQueryKeys.social("me", ["a"]);
  assert.deepEqual(social.slice(0, catalog.length), [...catalog]);
});

test("버전을 올리면 README의 업데이트 사항에도 같은 버전이 맨 위에 있다", () => {
  const read = (path: string) =>
    readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const { version } = JSON.parse(read("package.json"));
  const latest = read("README.md")
    .split("## 업데이트 사항")[1]
    ?.match(/^### (\d+\.\d+\.\d+)/m)?.[1];
  assert.equal(latest, version);
  assert.equal(JSON.parse(read("package-lock.json")).version, version);
});
