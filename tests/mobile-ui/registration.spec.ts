import { test, expect } from "@playwright/test";
test("Expo UI authenticates and saves through real personal API", async ({
  page,
  context,
}, info) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (/googleapis|gstatic|map\.naver|pstatic\.net/.test(r.url()))
      external.push(r.url());
  });
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 35.1796, longitude: 129.0756 });
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "아이디", exact: true })
    .fill("testa");
  await page
    .getByLabel("비밀번호", { exact: true })
    .fill("Test-password-12345");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(
    page.getByText("맛집 등록", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page
      .frameLocator("iframe")
      .getByRole("region", { name: "현재 위치 지도", exact: true }),
  ).toHaveAttribute("data-latitude", "35.1796");
  await page
    .frameLocator("iframe")
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "대표 메뉴로 찾기", exact: true })
    .fill("돈카츠");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await page.getByRole("button", { name: /모의 돈카츠 성수점/ }).click();
  const name = `메뉴${Date.now()}`;
  await page.getByRole("button", { name: "대표 메뉴 직접 추가" }).click();
  await page
    .getByRole("textbox", { name: "새 대표 메뉴", exact: true })
    .fill(name);
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await page
    .getByRole("button", { name: "맛집으로 저장", exact: true })
    .click();
  await expect(
    page.getByText("✓ 맛집으로 저장했어요", { exact: true }),
  ).toBeVisible();
  expect(external).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/personal-expo-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "아이디", exact: true }),
  ).toBeVisible();
});

test("Expo account security issues a recovery key and recovery screen finds username", async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 35.1796, longitude: 129.0756 });
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "아이디", exact: true })
    .fill("testa");
  await page
    .getByLabel("비밀번호", { exact: true })
    .fill("Test-password-12345");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await page
    .getByRole("button", { name: "계정 보안·비밀번호 변경", exact: true })
    .click();
  await page
    .getByLabel("현재 비밀번호", { exact: true })
    .fill("Test-password-12345");
  await page.getByRole("button", { name: "복구 키 발급·재발급" }).click();
  const key = await page.getByText(/^FM-[A-F0-9]{64}$/).innerText();
  await page.getByRole("button", { name: "보관했어요" }).click();
  await expect(page.getByText(key, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "돌아가기", exact: true }).click();
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await page
    .getByRole("button", { name: "아이디·비밀번호 찾기", exact: true })
    .click();
  await page.getByLabel("복구 키", { exact: true }).fill(key);
  await page.getByRole("button", { name: "아이디 확인", exact: true }).click();
  await expect(
    page.getByText("아이디는 testa예요.", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `docs/screenshots/account-security-expo-${info.project.name}.png`,
    fullPage: true,
  });
});

test("Expo viewport search keeps map mounted and links list highlight to markers", async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 37.5455, longitude: 127.0543 });
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "아이디", exact: true })
    .fill("testa");
  await page
    .getByLabel("비밀번호", { exact: true })
    .fill("Test-password-12345");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  const frame = page.frameLocator("iframe");
  await expect(
    frame.getByRole("region", { name: "현재 위치 지도", exact: true }),
  ).toHaveAttribute("data-latitude", "37.5455");
  let navigations = 0;
  page.on("framenavigated", (f) => {
    if (f !== page.mainFrame()) navigations++;
  });
  await frame
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "대표 메뉴로 찾기", exact: true })
    .fill("맛집");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  const pin = frame.getByRole("button", {
    name: "모의 돈카츠 성수점 핀",
    exact: true,
  });
  await expect(pin).toBeVisible();
  await expect(frame.getByTestId("current-location-marker")).toBeVisible();
  await expect(
    frame.getByRole("button", { name: "모의 파스타 성수점 핀", exact: true }),
  ).toBeVisible();
  const row = page.getByRole("button", { name: /^모의 돈카츠 성수점,/ });
  await row.hover();
  await expect(pin).toHaveAttribute("data-highlighted", "true");
  await page
    .getByRole("textbox", { name: "대표 메뉴로 찾기", exact: true })
    .hover();
  await expect(pin).toHaveAttribute("data-highlighted", "false");
  await frame
    .getByRole("button", { name: "모의 지도 강남으로 이동", exact: true })
    .click();
  await page
    .getByRole("button", { name: "현 지도에서 검색", exact: true })
    .click();
  await expect(
    frame.getByRole("button", { name: "모의 평양냉면 강남점 핀", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^모의 평양냉면 강남점,/ }),
  ).toBeVisible();
  await expect(frame.getByTestId("current-location-marker")).toHaveCount(0);
  await page
    .getByRole("button", { name: "현재 위치 표시", exact: true })
    .click();
  await expect(frame.getByTestId("current-location-marker")).toBeVisible();
  expect(navigations).toBe(0);
  expect(
    await page.evaluate(() => ({
      vertical: document.documentElement.scrollHeight <= innerHeight + 1,
      horizontal: document.documentElement.scrollWidth <= innerWidth + 1,
    })),
  ).toEqual({ vertical: true, horizontal: true });
  await page.screenshot({
    path: `docs/screenshots/viewport-search-expo-${info.project.name}.png`,
    fullPage: true,
  });
});
