import { test, expect } from "@playwright/test";
async function login(page: import("@playwright/test").Page) {
  const r = await page.request.post("/api/auth/login", {
    headers: { Origin: "http://127.0.0.1:3300" },
    data: { username: "testa", password: "Test-password-12345" },
  });
  expect(r.ok()).toBe(true);
}
test("map automatically centers on granted user location", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({
    latitude: 35.1796,
    longitude: 129.0756,
    accuracy: 20,
  });
  await login(page);
  await page.goto("/map");
  const map = page.getByRole("region", { name: "현재 위치 지도", exact: true });
  await expect(map).toHaveAttribute("data-latitude", "35.1796");
  await expect(map).toHaveAttribute("data-longitude", "129.0756");
  await expect(page.getByTestId("current-location-marker")).toBeVisible();
  await expect(
    page.getByText("현재 위치를 표시했어요. 오차 약 20m"),
  ).toBeVisible();
  // 위치 안내는 지도가 멈추면 잠깐 뒤 흐려지며 사라진다.
  await expect(page.locator(".map-toast")).toHaveClass(/is-hidden/, {
    timeout: 6000,
  });
  // 화면 전체 확대·축소는 막고, 지도만 자체 제스처로 확대한다.
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content",
    /maximum-scale=1.*user-scalable=no/,
  );
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).touchAction,
    ),
  ).toBe("pan-x pan-y");
});
test("permission denial keeps fallback map and retry available", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_ok, fail) => {
      fail?.({
        code: 1,
        message: "denied",
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      });
    };
  });
  await login(page);
  await page.goto("/map");
  await expect(
    page.getByRole("region", {
      name: "기본 지도 · 서울시청 지도",
      exact: true,
    }),
  ).toHaveAttribute("data-latitude", "37.5665");
  await expect(page.getByTestId("current-location-marker")).toHaveCount(0);
  await expect(
    page.getByText(/위치 권한이 꺼져 있어 기본 지도를 표시해요/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "현재 위치 표시", exact: true }),
  ).toBeEnabled();
});
test("blocked location shows how to allow it, and finds the location as soon as the browser grants it", async ({
  page,
}) => {
  // 브라우저 권한 상태와 위치 응답을 테스트가 바꿀 수 있게 한다(Permissions API의 change 이벤트 포함).
  await page.addInitScript(() => {
    const status = new EventTarget() as EventTarget & { state: string };
    status.state = "denied";
    const control = { status, allowed: false };
    (window as unknown as { __location: typeof control }).__location = control;
    Object.defineProperty(navigator, "permissions", {
      value: { query: async () => status },
    });
    navigator.geolocation.getCurrentPosition = (ok, fail) => {
      if (control.allowed)
        ok({
          coords: { latitude: 35.1796, longitude: 129.0756, accuracy: 15 },
          timestamp: Date.now(),
        } as GeolocationPosition);
      else
        fail?.({
          code: 1,
          message: "denied",
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        });
    };
  });
  await login(page);
  await page.goto("/map");
  const help = page.getByRole("group", { name: "위치 권한 안내" });
  // 자동 요청이 막히면 지도를 가리지 않고 한 줄 안내와 "허용 방법"만 보여준다
  await expect(help).toHaveCount(0);
  await page.getByRole("button", { name: "허용 방법", exact: true }).click();
  await expect(help).toBeVisible();
  await expect(help.getByText(/사이트 정보\(자물쇠\) 아이콘/)).toBeVisible();
  // 다시 시도해도 막혀 있으면 안내가 그대로다
  await help.getByRole("button", { name: "다시 시도" }).click();
  await expect(help).toBeVisible();
  await expect(page.getByTestId("current-location-marker")).toHaveCount(0);

  // 사용자가 브라우저 설정에서 허용하면 버튼을 누르지 않아도 현재 위치를 찾는다
  await page.evaluate(() => {
    const control = (
      window as unknown as {
        __location: {
          status: EventTarget & { state: string };
          allowed: boolean;
        };
      }
    ).__location;
    control.allowed = true;
    control.status.state = "granted";
    control.status.dispatchEvent(new Event("change"));
  });
  await expect(help).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "현재 위치 지도", exact: true }),
  ).toHaveAttribute("data-latitude", "35.1796");
  await expect(page.getByTestId("current-location-marker")).toBeVisible();
});
test("late automatic location response cannot replace selected restaurant", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (ok) => {
      Object.assign(window, {
        deliverLocation: () =>
          ok({
            coords: {
              latitude: 35.1796,
              longitude: 129.0756,
              accuracy: 10,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              speed: null,
              toJSON: () => ({}),
            },
            timestamp: Date.now(),
            toJSON: () => ({}),
          }),
      });
    };
  });
  await login(page);
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  // 지도 위 검색창을 누르면 검색 페이지가 열린다.
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("돈카츠");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await page
    .locator(".candidate-row")
    .filter({ hasText: "모의 돈카츠 성수점" })
    .click();
  await expect(
    page.getByRole("region", { name: "모의 돈카츠 성수점 지도", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as { deliverLocation: () => void }).deliverLocation();
  });
  await expect(
    page.getByRole("button", { name: "모의 돈카츠 성수점 핀", exact: true }),
  ).toHaveAttribute("data-latitude", "37.5445");
});

test("current location stays distinct after search, hover and selection", async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 37.5455, longitude: 127.0543 });
  await login(page);
  await page.goto("/map");
  const dot = page.getByTestId("current-location-marker");
  await expect(dot).toBeVisible();
  // 지도 위 검색창을 누르면 검색 페이지가 열린다.
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("맛집");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await expect(page.locator(".search-map-pin")).toHaveCount(2);
  const row = page
    .locator(".candidate-row")
    .filter({ hasText: "모의 돈카츠 성수점" });
  await row.hover();
  await expect(dot).toBeVisible();
  await expect(dot).toHaveCSS("width", "18px");
  await row.click();
  await expect(dot).toHaveAttribute("data-latitude", "37.5455");
  await expect(dot).toHaveAttribute("data-longitude", "127.0543");
  await expect(dot).toBeVisible();
  await page.screenshot({
    path: `docs/screenshots/current-location-${info.project.name}.png`,
  });
  await page
    .getByRole("button", { name: "모의 지도 강남으로 이동", exact: true })
    .click();
  await expect(dot).toHaveCount(0);
  await page
    .getByRole("button", { name: "현재 위치 표시", exact: true })
    .click();
  await expect(dot).toBeVisible();
  await expect(page.locator(".search-map-pin")).toHaveCount(2);
});
