import { test, expect, type Page } from "@playwright/test";
const origin = "http://127.0.0.1:3300";
async function login(page: Page) {
  const r = await page.request.post("/api/auth/login", {
    headers: { Origin: origin },
    data: { username: "testa", password: "Test-password-12345" },
  });
  expect(r.status()).toBe(200);
}
const seongsu = { south: 37.54, west: 127.04, north: 37.55, east: 127.06 },
  gangnam = { south: 37.49, west: 127.02, north: 37.51, east: 127.04 };
test("API only returns results inside requested rectangle and rejects missing bounds", async ({
  page,
}) => {
  await login(page);
  expect((await page.request.get("/api/places/search?q=맛집")).status()).toBe(
    400,
  );
  for (const [area, ids] of [
    [seongsu, ["mock-seongsu-cutlet", "mock-seongsu-pasta"]],
    [gangnam, ["mock-gangnam-noodle"]],
  ] as const) {
    const r = await page.request.get(
      `/api/places/search?${new URLSearchParams({ q: "맛집", bounds: JSON.stringify(area) })}`,
    );
    expect(r.status()).toBe(200);
    // 순서는 일치도와 지도 중심 거리로 정해진다. 여기서는 범위 안 결과만 확인한다.
    expect(
      (await r.json()).items.map((p: { placeId: string }) => p.placeId).sort(),
    ).toEqual([...ids].sort());
  }
});
test("search pins, hover focus and explicit search-here preserve camera with no outer scroll", async ({
  page,
}, info) => {
  await login(page);
  const queries: URL[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/places/search?")) queries.push(new URL(r.url()));
  });
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  // 지도 위 검색창을 누르면 검색 페이지가 열린다.
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("돈카츠");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  const pin = page.getByRole("button", {
      name: "모의 돈카츠 성수점 핀",
      exact: true,
    }),
    row = page
      .locator(".candidate-row")
      .filter({ hasText: "모의 돈카츠 성수점" });
  await expect(pin).toBeVisible();
  expect(queries).toHaveLength(1);
  // 터치 기기에는 hover가 없다. 모바일은 아래 focus 강조로 확인한다.
  if (!info.project.use.hasTouch) {
    await row.hover();
    await expect(pin).toHaveAttribute("data-highlighted", "true");
    await expect(pin).toHaveCSS("transform", /1\.2/);
    await page.getByRole("button", { name: /검색 열기$/ }).hover();
    await expect(pin).toHaveAttribute("data-highlighted", "false");
  }
  await row.focus();
  await expect(pin).toHaveAttribute("data-highlighted", "true");
  await page.getByRole("button", { name: /검색 열기$/ }).focus();
  await expect(pin).toHaveAttribute("data-highlighted", "false");
  await page
    .getByRole("button", { name: "모의 지도 강남으로 이동", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "현 지도에서 검색", exact: true }),
  ).toBeVisible();
  expect(queries).toHaveLength(1);
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "현 지도에서 검색", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "지도 확대", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "현 지도에서 검색", exact: true }),
  ).toBeVisible();
  expect(queries).toHaveLength(1);
  await page
    .getByRole("button", { name: "모의 지도 강남으로 이동", exact: true })
    .click();
  await page
    .getByRole("button", { name: "현 지도에서 검색", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "일치하는 장소가 없어요" }),
  ).toBeVisible();
  expect(queries).toHaveLength(2);
  const area = JSON.parse(queries[1].searchParams.get("bounds")!);
  expect(area.south).toBeLessThan(37.4979);
  expect(area.north).toBeGreaterThan(37.4979);
  expect(area.north).toBeLessThan(37.54);
  // 지도 위 검색창을 누르면 검색 페이지가 열린다.
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("맛집");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "모의 평양냉면 강남점 핀", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "현 지도에서 검색", exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => ({
      vertical: document.documentElement.scrollHeight <= innerHeight + 1,
      horizontal: document.documentElement.scrollWidth <= innerWidth + 1,
    })),
  ).toEqual({ vertical: true, horizontal: true });
  await page.screenshot({
    path: `docs/screenshots/viewport-search-${info.project.name}.png`,
    fullPage: true,
  });
  await page.setViewportSize({ width: 360, height: 640 });
  await expect(page.locator(".map-pane")).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollHeight <= innerHeight + 1 &&
        document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});
test("moving during an in-flight search keeps the new-area button after response", async ({
  page,
}) => {
  await login(page);
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/places/search?*", async (route) => {
    const response = await route.fetch();
    await gate;
    await route.fulfill({ response });
  });
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  // 지도 위 검색창을 누르면 검색 페이지가 열린다.
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("돈카츠");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await page
    .getByRole("button", { name: "모의 지도 강남으로 이동", exact: true })
    .click();
  release();
  await expect(
    page.getByRole("button", { name: "현 지도에서 검색", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".candidate-row").filter({ hasText: "모의 돈카츠 성수점" }),
  ).toBeVisible();
});
test("search results that reach the limit say more may exist and how to narrow them", async ({
  page,
}) => {
  await login(page);
  // 모의 데이터는 3곳뿐이라 응답만 한도(100곳)로 바꿔 화면 안내를 확인한다. docs/features/search-result-limit.md
  const LIMIT = 100;
  await page.route("**/api/places/search?*", (route) =>
    route.fulfill({
      json: {
        items: Array.from({ length: LIMIT }, (_, i) => ({
          placeId: `limit-${i}`,
          name: `한도 테스트 식당 ${i + 1}`,
          address: "서울 성동구 성수동",
          location: { latitude: 37.545 + i * 0.0001, longitude: 127.05 },
        })),
      },
    }),
  );
  await page.goto("/map");
  // 지도 위 검색창을 누르면 검색 페이지가 열린다.
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("식당");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: `검색 결과 ${LIMIT}곳` }),
  ).toBeVisible();
  await expect(page.getByRole("note")).toHaveText(
    /가까운 순으로 100곳까지 보여줘요. 찾는 가게가 없으면 지도를 확대/,
  );

  // 목록은 30곳씩 나눠 보이고, 더 보기를 누르면 이어진다.
  const rows = page.locator(".candidate-row");
  await expect(rows).toHaveCount(30);
  const more = page.getByRole("button", { name: /^더 보기/ });
  await expect(more).toHaveText("더 보기 · 70곳 남음");
  for (const count of [60, 90, 100]) {
    await more.click();
    await expect(rows).toHaveCount(count);
  }
  await expect(more).toHaveCount(0);

  // 한도보다 적으면 안내하지 않는다
  await page.unroute("**/api/places/search?*");
  // 지도 위 검색창을 누르면 검색 페이지가 열린다.
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("돈카츠");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /^검색 결과 \d+곳$/ }),
  ).toBeVisible();
  await expect(page.getByRole("note")).toHaveCount(0);
});
test("search-here button keeps its size and place while pressed and while searching", async ({
  page,
}) => {
  // docs/troubleshooting/2026-12-23-search-here-button-jump.md
  await login(page);
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("돈카츠");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await expect(page.locator(".candidate-row").first()).toBeVisible();
  await page
    .getByRole("button", { name: "모의 지도 강남으로 이동", exact: true })
    .click();
  const button = page.getByRole("button", {
    name: "현 지도에서 검색",
    exact: true,
  });
  await expect(button).toBeVisible();
  const pane = (await page.locator(".map-pane").boundingBox())!;
  const centered = async () => {
    const box = (await button.boundingBox())!;
    expect(box.width).toBeLessThan(pane.width * 0.6);
    expect(
      Math.abs(box.x + box.width / 2 - (pane.x + pane.width / 2)),
    ).toBeLessThan(4);
    return box;
  };
  const before = await centered();

  // 응답을 잡아 두고 누른 채·기다리는 동안의 모양을 본다.
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/places/search?*", async (route) => {
    const response = await route.fetch();
    await gate;
    await route.fulfill({ response });
  });
  await page.mouse.move(
    before.x + before.width / 2,
    before.y + before.height / 2,
  );
  await page.mouse.down();
  await centered();
  await page.mouse.up();
  await expect(button).toBeDisabled();
  const waiting = await centered();
  expect(Math.abs(waiting.width - before.width)).toBeLessThan(2);
  release();
  await expect(button).toHaveCount(0);
});
test("mobile result sheet collapses and expands by dragging its handle", async ({
  page,
}, info) => {
  test.skip(
    !info.project.name.includes("mobile"),
    "모바일 화면에서만 끌어 접는다",
  );
  await login(page);
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("돈카츠");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  const sheet = page.locator(".map-sheet");
  const grip = page.locator(".map-sheet-grip");
  const row = page.locator(".candidate-row").first();
  await expect(row).toBeVisible();
  const drag = async (dy: number) => {
    const box = (await grip.boundingBox())!;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + dy / 2, { steps: 4 });
    await page.mouse.move(x, y + dy, { steps: 4 });
    // 손을 멈췄다 떼면 튕김이 아니라 끈 거리로 정해진다.
    await page.waitForTimeout(120);
    await page.mouse.up();
  };
  const viewport = page.viewportSize()!;

  // 짧게 끌면 제자리로 돌아온다.
  await drag(20);
  await expect(sheet).not.toHaveClass(/is-collapsed/);

  // 아래로 끌면 제목 줄만 남기고 내려간다.
  await drag(200);
  await expect(sheet).toHaveClass(/is-collapsed/);
  await expect(grip).toHaveAttribute("aria-expanded", "false");
  await expect
    .poll(async () => (await sheet.boundingBox())!.y)
    .toBeGreaterThan(viewport.height - 120);
  await expect(
    page.getByRole("heading", { name: /검색 결과/ }),
  ).toBeInViewport();

  // 손잡이를 탭만 해서는 바뀌지 않는다(모바일은 끌기로 접고 편다).
  await grip.click();
  await expect(sheet).toHaveClass(/is-collapsed/);

  // 위로 끌면 다시 펼쳐진다.
  await drag(-200);
  await expect(sheet).not.toHaveClass(/is-collapsed/);
  await expect(row).toBeInViewport();

  // 제목 줄을 끌어도 되고, 닫기(✕)는 그대로 누를 수 있다.
  const title = (await page.locator(".map-sheet-title").boundingBox())!;
  await page.mouse.move(title.x + 20, title.y + title.height / 2);
  await page.mouse.down();
  await page.mouse.move(title.x + 20, title.y + 220, { steps: 8 });
  await page.waitForTimeout(120);
  await page.mouse.up();
  await expect(sheet).toHaveClass(/is-collapsed/);
  await sheet.getByRole("button", { name: "검색 결과 지우기" }).click();
  await expect(sheet).toHaveCount(0);
});

test("nearby chip lists every restaurant in the current map without typing, and searches again after moving", async ({
  page,
}) => {
  await login(page);
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  const chip = page.getByRole("button", { name: "주변 음식점", exact: true });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.locator(".candidate-row").filter({ hasText: "모의 돈카츠 성수점" }),
  ).toBeVisible();
  // 직접 입력한 검색이 아니므로 검색창에는 안내 문구가 그대로 보인다.
  await expect(
    page.getByRole("button", { name: "장소 검색 열기", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "모의 지도 강남으로 이동", exact: true })
    .click();
  await page
    .getByRole("button", { name: "현 지도에서 검색", exact: true })
    .click();
  await expect(
    page.locator(".candidate-row").filter({ hasText: "모의 평양냉면 강남점" }),
  ).toBeVisible();
  await expect(
    page.locator(".candidate-row").filter({ hasText: "성수점" }),
  ).toHaveCount(0);
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".candidate-row")).toHaveCount(0);
});
