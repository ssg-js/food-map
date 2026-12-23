import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { test, expect, type Page } from "@playwright/test";

/**
 * 지명 검색: 다른 곳을 보다가 '성수동 맛집'을 검색하면 성수동에서 찾고 지도를 그곳으로 옮긴다.
 * 지역표(SearchRegion)에 성수동 한 행을 넣고, 끝나면 지운다. docs/features/place-name-search.md
 */
const origin = "http://127.0.0.1:3300";
async function login(page: Page) {
  const r = await page.request.post("/api/auth/login", {
    headers: { Origin: origin },
    data: { username: "testa", password: "Test-password-12345" },
  });
  expect(r.status()).toBe(200);
}

test("지명이 들어간 검색은 그 지역에서 찾고 지도를 옮기며, 현 지도에서 검색은 지금 지도에서 찾는다", async ({
  page,
}, info) => {
  const env = JSON.parse(
    await readFile("/private/tmp/food-map-product-test-env.json", "utf8"),
  );
  const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  const region = {
    nameKey: "성수동",
    name: "성수동",
    kind: "DONG" as const,
    scope: "product-test",
  };
  try {
    await db.searchRegion.deleteMany({ where: { scope: region.scope } });
    await db.searchRegion.create({
      data: {
        ...region,
        latitude: 37.5452,
        longitude: 127.0537,
        south: 37.538,
        west: 127.043,
        north: 37.552,
        east: 127.064,
        storeCount: 100,
      },
    });
    await login(page);
    await page.goto("/map");
    await page
      .getByRole("button", { name: "모의 지도 강남으로 이동", exact: true })
      .click();
    // 지도 위 검색창을 누르면 검색 페이지가 열린다.
    await page.getByRole("button", { name: /검색 열기$/ }).click();
    await page.getByLabel("장소 검색", { exact: true }).fill("성수동 맛집");
    await page.getByRole("button", { name: "검색", exact: true }).click();

    // 강남을 보고 있었지만 성수동 가게가 나오고, 찾은 지역 이름을 함께 보여준다.
    await expect(
      page.getByRole("heading", { name: "성수동 주변 검색 결과 2곳" }),
    ).toBeVisible();
    await expect(
      page.locator(".candidate-row").filter({ hasText: "모의 돈카츠 성수점" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "모의 돈카츠 성수점 핀", exact: true }),
    ).toBeVisible();
    // 지도가 결과에 맞춰 옮겨 가도 '현 지도에서 검색'은 뜨지 않는다.
    await page.waitForTimeout(1500);
    await expect(
      page.getByRole("button", { name: "현 지도에서 검색", exact: true }),
    ).toHaveCount(0);
    await page.screenshot({
      path: `docs/screenshots/place-name-search-${info.project.name}.png`,
      fullPage: true,
    });

    // 강남으로 옮긴 뒤 현 지도에서 검색하면 지명 단어는 빼고 강남에서 찾는다.
    await page
      .getByRole("button", { name: "모의 지도 강남으로 이동", exact: true })
      .click();
    const here = page.getByRole("button", {
      name: "현 지도에서 검색",
      exact: true,
    });
    await expect(here).toBeVisible();
    const searched = page.waitForRequest((r) =>
      r.url().includes("/api/places/search?"),
    );
    await here.click();
    expect(new URL((await searched).url()).searchParams.get("here")).toBe("1");
    await expect(
      page.getByRole("heading", { name: "검색 결과 1곳" }),
    ).toBeVisible();
    await expect(
      page
        .locator(".candidate-row")
        .filter({ hasText: "모의 평양냉면 강남점" }),
    ).toBeVisible();
  } finally {
    await db.searchRegion.deleteMany({ where: { scope: region.scope } });
    await db.$disconnect();
  }
});
