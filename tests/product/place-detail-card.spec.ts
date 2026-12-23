import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

/**
 * 장소 카드(기본 정보·저장 상태·바로 저장·수정), 지도 위 카테고리 칩(내 맛집), 검색 페이지·최근 검색어의 화면 흐름.
 * 다른 제품 테스트와 데이터가 섞이지 않도록 일반 사용자 testb와 이 테스트만의 카테고리를 쓴다.
 */
const origin = "http://127.0.0.1:3300";
const PLACE_ID = "mock-seongsu-cutlet";
const PLACE_NAME = "모의 돈카츠 성수점";

async function login(api: APIRequestContext, username = "testb") {
  const r = await api.post("/api/auth/login", {
    data: { username, password: "Test-password-12345" },
    headers: { Origin: origin },
  });
  expect(r.status(), await r.text()).toBe(200);
}

async function createCategory(
  api: APIRequestContext,
  name: string,
  kind: string,
) {
  const r = await api.post("/api/categories", {
    headers: { Origin: origin },
    data: { name, kind },
  });
  expect(r.status()).toBe(201);
}

async function searchCutlet(page: Page) {
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  // 지도 위 검색창을 누르면 검색 페이지가 열린다.
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("돈카츠");
  await page.getByRole("button", { name: "검색", exact: true }).click();
}

test.beforeEach(async () => {
  // 이전 실행에서 저장한 같은 장소를 지워 "저장하지 않은 곳"에서 시작한다.
  const env = JSON.parse(
    await readFile("/private/tmp/food-map-product-test-env.json", "utf8"),
  );
  const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  try {
    await db.restaurant.deleteMany({
      where: { ownerId: "testb", storeId: PLACE_ID },
    });
  } finally {
    await db.$disconnect();
  }
});

test("장소를 고르면 정보 카드가 열리고, 카드에서 바로 카테고리를 골라 저장·수정한다", async ({
  page,
}) => {
  await login(page.request);
  const dish = `카드메뉴-${Date.now()}`;
  await createCategory(page.request, dish, "DISH");
  await searchCutlet(page);
  await page.locator(".candidate-row").filter({ hasText: PLACE_NAME }).click();

  const card = page.getByRole("article", { name: PLACE_NAME });
  await expect(card).toBeVisible();
  await expect(card.getByText("아직 저장하지 않은 곳")).toBeVisible();
  // 카드가 열려 있는 동안 탭과 후보 목록은 숨긴다.
  await expect(page.getByRole("tablist", { name: "패널 보기" })).toHaveCount(0);
  await expect(page.locator(".candidate-row")).toHaveCount(0);
  // 선택한 장소는 지도 핀으로 강조된다.
  await expect(
    page.getByRole("button", { name: `${PLACE_NAME} 핀`, exact: true }),
  ).toHaveAttribute("data-highlighted", "true");

  // 저장 전에는 카테고리 고르기가 접혀 있다.
  await expect(card.getByRole("region", { name: "카테고리 선택" })).toHaveCount(
    0,
  );
  await card.getByRole("button", { name: "카테고리 골라 저장" }).click();
  const editor = card.getByRole("region", { name: "카테고리 선택" });
  await editor.getByRole("button", { name: dish, exact: true }).click();
  await editor
    .getByRole("button", { name: "맛집으로 저장", exact: true })
    .click();

  await expect(card.getByText("맛집으로 저장했어요")).toBeVisible();
  await expect(card.getByText("저장한 맛집")).toBeVisible();
  const status = card.getByRole("region", { name: "저장 상태" });
  await expect(status.getByText(dish, { exact: true })).toBeVisible();

  // 수정을 열면 저장된 카테고리가 선택되어 있고, 취소하면 그대로 돌아온다.
  await status.getByRole("button", { name: "카테고리 수정" }).click();
  await expect(
    card
      .getByRole("region", { name: "카테고리 선택" })
      .getByRole("button", { name: dish, exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await card.getByRole("button", { name: "취소", exact: true }).click();
  await expect(status.getByText(dish, { exact: true })).toBeVisible();

  // 목록으로 돌아가면 검색 결과가 남아 있다.
  await card.getByRole("button", { name: "← 목록으로" }).click();
  await expect(
    page.locator(".candidate-row").filter({ hasText: PLACE_NAME }),
  ).toBeVisible();

  // 다시 고르면 저장 상태를 서버에서 확인해 보여준다.
  await page.locator(".candidate-row").filter({ hasText: PLACE_NAME }).click();
  await expect(card.getByText("저장한 맛집")).toBeVisible();
  await expect(
    card
      .getByRole("region", { name: "저장 상태" })
      .getByText(dish, { exact: true }),
  ).toBeVisible();
});

test("카테고리 칩을 고르면 맨 앞으로 오고, 이 지도 안의 저장 맛집이 목록과 지도 핀에 나오며, 누르면 카드가 열린다", async ({
  page,
}) => {
  await login(page.request);
  const purpose = `필터목적-${Date.now()}`;
  await createCategory(page.request, purpose, "PURPOSE");
  const { items: categories }: { items: { id: string; name: string }[] } =
    await (await page.request.get("/api/categories")).json();
  const categoryId = categories.find((c) => c.name === purpose)!.id;
  const saved = await page.request.post("/api/restaurants", {
    headers: { Origin: origin },
    data: { placeId: PLACE_ID, categoryIds: [categoryId] },
  });
  expect(saved.status()).toBe(200);

  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  const chips = page.getByRole("group", { name: "내 카테고리" });
  const chip = chips.getByRole("button", { name: purpose, exact: true });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  // 고른 칩은 맨 앞(선택 해제 버튼 바로 뒤)으로 온다.
  await expect(chips.locator(".map-chip[aria-pressed]").first()).toHaveText(
    purpose,
  );
  await expect(
    page.getByRole("heading", { name: /내 맛집\s*1곳/ }),
  ).toBeVisible();
  const row = page.locator(".saved-row").filter({ hasText: PLACE_NAME });
  await expect(row).toBeVisible();
  await expect(row.getByText(purpose, { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: `${PLACE_NAME} 핀`, exact: true }),
  ).toBeVisible();
  // 내 맛집 보기에서는 지도 범위 재검색 버튼을 보여주지 않는다.
  await expect(
    page.getByRole("button", { name: "현 지도에서 검색", exact: true }),
  ).toHaveCount(0);

  await row.click();
  const card = page.getByRole("article", { name: PLACE_NAME });
  await expect(card.getByText("저장한 맛집")).toBeVisible();
  await expect(
    card
      .getByRole("region", { name: "저장 상태" })
      .getByText(purpose, { exact: true }),
  ).toBeVisible();
  await card.getByRole("button", { name: "← 목록으로" }).click();
  await expect(
    page.getByRole("heading", { name: /내 맛집\s*1곳/ }),
  ).toBeVisible();

  // 지도를 다른 곳으로 옮기면 그 범위 안의 맛집만 보여주고, 범위 밖 전체 수를 알려준다.
  await page
    .getByRole("button", { name: "모의 지도 강남으로 이동", exact: true })
    .click();
  await expect(page.getByText("이 지도 안에는 없어요")).toBeVisible();
  await expect(page.getByText(/전체 1곳/)).toBeVisible();

  await page.getByRole("button", { name: "카테고리 1개 선택 해제" }).click();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".saved-row")).toHaveCount(0);
});

test("검색하면 고른 칩이 풀리고, 최근 검색어를 눌러 다시 찾거나 지울 수 있다", async ({
  page,
}) => {
  await login(page.request);
  const purpose = `최근검색-${Date.now()}`;
  await createCategory(page.request, purpose, "PURPOSE");
  await page.goto("/map");
  await page.evaluate(() =>
    localStorage.removeItem("food-map:recent-searches"),
  );
  await page.reload();
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  const chip = page
    .getByRole("group", { name: "내 카테고리" })
    .getByRole("button", { name: purpose, exact: true });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: /검색 열기$/ }).click();
  const dialog = page.getByRole("dialog", { name: "검색 페이지" });
  await expect(dialog.getByText("최근 검색어가 없어요.")).toBeVisible();
  await dialog.getByLabel("장소 검색", { exact: true }).fill("돈카츠");
  await dialog.getByRole("button", { name: "검색", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: /^검색 결과 \d+곳$/ }),
  ).toBeVisible();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("button", { name: "검색어 돈카츠 · 검색 열기" }),
  ).toBeVisible();

  // 검색어를 지우고 다시 열면 최근 검색어에 남아 있고, 누르면 바로 찾는다.
  await page.getByRole("button", { name: "검색 결과 지우기" }).first().click();
  await expect(page.locator(".candidate-row")).toHaveCount(0);
  await page.getByRole("button", { name: "장소 검색 열기" }).click();
  await dialog.getByRole("button", { name: "돈카츠", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.locator(".candidate-row").filter({ hasText: PLACE_NAME }),
  ).toBeVisible();

  // 뒤로 가기는 지도 화면을 떠나지 않고 검색 페이지만 닫는다.
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await expect(dialog).toBeVisible();
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/map$/);

  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await dialog.getByRole("button", { name: "최근 검색어 돈카츠 삭제" }).click();
  await expect(dialog.getByText("최근 검색어가 없어요.")).toBeVisible();
});
