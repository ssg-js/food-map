import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { test, expect } from "@playwright/test";
import { storeSearchKeys } from "../../src/shared/lib/public-data/store-search";

/**
 * 저장한 맛집 목록에서 가게 변경(이전 후보·정보 변경)을 보고 골라 반영한다. docs/features/store-changes.md
 * 가게 인덱스(Store)와 저장 행을 직접 넣고, 끝나면 지운다. 다른 테스트와 섞이지 않게 testb와 이 테스트만의 번호를 쓴다.
 */
const origin = "http://127.0.0.1:3300";
const center = { latitude: 37.5447, longitude: 127.0559 };
const ids = ["chg-closed", "chg-moved", "chg-renamed"];

test("폐업한 가게는 근처 같은 상호로 저장을 옮기고, 바뀐 정보는 최신 정보로 바꾼다", async ({
  page,
}) => {
  const env = JSON.parse(
    await readFile("/private/tmp/food-map-product-test-env.json", "utf8"),
  );
  const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  const store = (
    id: string,
    name: string,
    north: number,
    active: boolean,
    address: string,
  ) => ({
    id,
    name,
    sidoCode: "11",
    address,
    category: "돈가스 전문점",
    latitude: center.latitude + north / 111_320,
    longitude: center.longitude,
    active,
    sourceMonth: "202612",
    importedAt: new Date(),
    ...storeSearchKeys({ name, category: "돈가스 전문점" }),
  });
  try {
    await db.restaurant.deleteMany({
      where: { ownerId: "testb", storeId: { in: ids } },
    });
    await db.store.deleteMany({ where: { id: { in: ids } } });
    await db.store.createMany({
      data: [
        store("chg-closed", "변경테스트돈까스", 0, false, "서울 성동구 옛길 1"),
        store("chg-moved", "변경테스트돈까스", 300, true, "서울 성동구 새길 2"),
        store("chg-renamed", "변경테스트국수", 0, true, "서울 성동구 바뀐길 3"),
      ],
    });
    const purpose = await db.category.create({
      data: {
        ownerId: "testb",
        name: `변경목적-${Date.now()}`,
        kind: "PURPOSE",
      },
    });
    for (const [id, storeId, name, address] of [
      ["chg-r1", "chg-closed", "변경테스트돈까스", "서울 성동구 옛길 1"],
      ["chg-r2", "chg-renamed", "변경테스트국수", "서울 성동구 이전길 9"],
    ]) {
      await db.restaurant.create({
        data: {
          id,
          ownerId: "testb",
          storeId,
          name,
          address,
          latitude: center.latitude,
          longitude: center.longitude,
          snapshotAt: new Date(),
        },
      });
      await db.restaurantCategory.create({
        data: { ownerId: "testb", restaurantId: id, categoryId: purpose.id },
      });
    }

    expect(
      (
        await page.request.post("/api/auth/login", {
          headers: { Origin: origin },
          data: { username: "testb", password: "Test-password-12345" },
        })
      ).status(),
    ).toBe(200);
    await page.goto("/saved");
    await page.getByLabel("가게·카테고리 이름으로 찾기").fill("변경테스트");
    await page.getByRole("button", { name: "찾기", exact: true }).click();

    const closed = page
      .locator("article.saved-card")
      .filter({ hasText: "옛길 1" });
    await expect(
      closed.getByText(/근처에 같은 이름의 가게가 있어요/),
    ).toBeVisible();
    await expect(closed.getByText("서울 성동구 새길 2")).toBeVisible();
    await closed.getByRole("button", { name: "이 가게로 저장 옮기기" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "카테고리는 그대로예요" }),
    ).toBeVisible();
    const moved = page
      .locator("article.saved-card")
      .filter({ hasText: "새길 2" });
    await expect(moved).toBeVisible();
    await expect(moved.getByText(purpose.name)).toBeVisible();
    await expect(
      moved.getByRole("group", { name: "가게 정보 변경" }),
    ).toHaveCount(0);

    const renamed = page
      .locator("article.saved-card")
      .filter({ hasText: "변경테스트국수" });
    await expect(renamed.getByText("가게 정보가 바뀌었어요.")).toBeVisible();
    await renamed.getByRole("button", { name: "최신 정보로 바꾸기" }).click();
    await expect(renamed.getByText(/바뀐길 3/)).toBeVisible();
    await expect(
      renamed.getByRole("group", { name: "가게 정보 변경" }),
    ).toHaveCount(0);
    expect(
      (await db.restaurant.findUniqueOrThrow({ where: { id: "chg-r1" } }))
        .storeId,
    ).toBe("chg-moved");
  } finally {
    await db.restaurant.deleteMany({
      where: { id: { in: ["chg-r1", "chg-r2"] } },
    });
    await db.category.deleteMany({
      where: { ownerId: "testb", name: { startsWith: "변경목적-" } },
    });
    await db.store.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
});
