import { test, expect, type Page } from "@playwright/test";

/**
 * 지도에 표시된 장소 아이콘을 눌러 그 장소 하나를 고르는 화면 흐름.
 * 모의 지도는 실제 지도의 장소 아이콘(POI)을 흉내 낸 아이콘을 보여준다.
 * 건물·빈 곳 클릭과 드래그는 장소를 조회하지 않는다.
 */
const origin = "http://127.0.0.1:3300";
const CUTLET = "모의 돈카츠 성수점";

async function login(page: Page) {
  const r = await page.request.post("/api/auth/login", {
    headers: { Origin: origin },
    data: { username: "testa", password: "Test-password-12345" },
  });
  expect(r.status()).toBe(200);
}

function trackPlaceRequests(page: Page) {
  const urls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/places/")) urls.push(new URL(r.url()).pathname);
  });
  return urls;
}

test("장소 아이콘을 누르면 그 장소 하나만 조회해 카드를 열고 핀으로 강조한다", async ({
  page,
}) => {
  await login(page);
  const requests = trackPlaceRequests(page);
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  await expect(page.getByText("장소 아이콘을 눌러 선택")).toBeVisible();

  await page
    .getByRole("button", { name: `${CUTLET} 장소 아이콘`, exact: true })
    .click();

  await expect(page.getByRole("article", { name: CUTLET })).toBeVisible();
  await expect(
    page.getByRole("button", { name: `${CUTLET} 핀`, exact: true }),
  ).toHaveAttribute("data-highlighted", "true");
  // 핀으로 바뀐 장소는 아이콘을 따로 그리지 않는다.
  await expect(
    page.getByRole("button", { name: `${CUTLET} 장소 아이콘`, exact: true }),
  ).toHaveCount(0);
  expect(requests).toEqual(["/api/places/mock-seongsu-cutlet"]);
});

test("건물·빈 곳 클릭과 드래그는 장소를 조회하지 않는다", async ({ page }) => {
  await login(page);
  const requests = trackPlaceRequests(page);
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  const box = (await page.getByTestId("mock-map-surface").boundingBox())!;

  await page.mouse.click(box.x + box.width * 0.1, box.y + box.height * 0.9);
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.8);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, {
    steps: 5,
  });
  await page.mouse.up();

  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(page.getByRole("tablist", { name: "패널 보기" })).toBeVisible();
  expect(requests).toEqual([]);
});

test("주변 검색 API는 제거되었다", async ({ page }) => {
  await login(page);
  expect(
    (
      await page.request.get("/api/places/nearby?lat=37.5445&lng=127.0557")
    ).status(),
  ).not.toBe(200);
});
