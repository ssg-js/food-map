import { test, expect, type Page } from "@playwright/test";

/**
 * 관리자 계정은 서비스 화면에서 "관리자 · 테스트 계정" 표시와 어드민 진입 버튼을 본다.
 * 일반 사용자에게는 보이지 않고, 주소로 직접 들어가도 404다. docs/features/admin-entry.md
 * 테스트 계정: testa=OPERATOR, testb=USER(scripts/product-test-prepare.mjs).
 */
const origin = "http://127.0.0.1:3300";

async function login(page: Page, username: string) {
  const r = await page.request.post("/api/auth/login", {
    data: { username, password: "Test-password-12345" },
    headers: { Origin: origin },
  });
  expect(r.status(), await r.text()).toBe(200);
}

test("관리자 계정은 관리자 표시를 보고, 버튼으로 어드민 기기 확인 화면에 간다", async ({
  page,
}) => {
  await login(page, "testa");
  await page.goto("/map");
  await expect(page.getByText("관리자 · 테스트 계정")).toBeVisible();
  await page.getByRole("link", { name: "관리자 페이지" }).click();
  // 패스키로 확인하기 전이므로 기기 확인 화면으로 보낸다.
  await expect(page).toHaveURL(/\/admin\/verify/);
});

test("일반 사용자에게는 관리자 표시와 버튼이 없고, 어드민 주소는 404다", async ({
  page,
}) => {
  await login(page, "testb");
  await page.goto("/map");
  // 좁은 화면은 계정 안내 문구를 숨기므로, 계정 메뉴가 그려졌는지는 로그아웃 버튼으로 확인한다.
  await expect(page.getByRole("button", { name: "로그아웃" })).toBeVisible();
  await expect(page.getByText("관리자 · 테스트 계정")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "관리자 페이지" })).toHaveCount(0);
  const r = await page.goto("/admin");
  expect(r?.status()).toBe(404);
});
