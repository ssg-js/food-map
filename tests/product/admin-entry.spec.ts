import { test, expect, type Page } from "@playwright/test";

/**
 * 관리자 계정은 서비스 화면에서 서비스/관리자 전환 토글을 보고, 관리자를 누르면 어드민(기기 확인)으로 간다.
 * 관리자 화면에서도 같은 토글로 서비스로 돌아온다. 일반 사용자에게는 토글이 없고 어드민 주소는 404다.
 * 넓은 화면은 토글이 머리글에, 좁은 화면은 계정 메뉴 안에 있다. docs/features/admin-entry.md
 * 테스트 계정: testa=OPERATOR, testb=USER(scripts/product-test-prepare.mjs).
 */
const origin = "http://127.0.0.1:3300";
const SWITCH = "서비스와 관리자 화면 전환";

async function login(page: Page, username: string) {
  const r = await page.request.post("/api/auth/login", {
    data: { username, password: "Test-password-12345" },
    headers: { Origin: origin },
  });
  expect(r.status(), await r.text()).toBe(200);
}

/** 보이는 전환 토글: 넓은 화면은 머리글, 좁은 화면은 계정 메뉴를 열어서 찾는다. */
async function visibleSwitch(page: Page) {
  const header = page.locator(".mode-switch-header");
  if (await header.isVisible()) return header;
  await page.getByRole("button", { name: /계정 메뉴/ }).click();
  return page.locator(".account-menu-mode").getByRole("navigation", {
    name: SWITCH,
  });
}

test("관리자 계정은 토글로 관리자 화면에 가고, 다시 서비스로 돌아온다", async ({
  page,
}) => {
  await login(page, "testa");
  await page.goto("/map");
  await expect(page.getByText("관리자 · 테스트 계정")).toHaveCount(0);
  let toggle = await visibleSwitch(page);
  await expect(toggle.getByRole("link", { name: "서비스" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await toggle.getByRole("link", { name: "관리자" }).click();
  // 기기 확인 전이므로 확인 화면으로 보낸다.
  await expect(page).toHaveURL(/\/admin\/verify/);
  await expect(
    page.getByRole("heading", { name: "어드민 기기 확인" }),
  ).toBeVisible();
  toggle = await visibleSwitch(page);
  await expect(toggle.getByRole("link", { name: "관리자" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await toggle.getByRole("link", { name: "서비스" }).click();
  await expect(page).toHaveURL(/\/map$/);
});

test("일반 사용자에게는 전환 토글이 없고, 어드민 주소는 404다", async ({
  page,
}) => {
  await login(page, "testb");
  await page.goto("/map");
  await page.getByRole("button", { name: /계정 메뉴/ }).click();
  await expect(page.getByRole("button", { name: "로그아웃" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: SWITCH })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "관리자" })).toHaveCount(0);
  const r = await page.goto("/admin");
  expect(r?.status()).toBe(404);
});
