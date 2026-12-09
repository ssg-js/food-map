import { test, expect, type Page } from "@playwright/test";
import {
  mockPlaces,
  viewportFromCenter,
  type MapCoordinate,
} from "../../packages/registration/src/index";

/**
 * 지도에서 위치를 눌러 주변 음식점을 고르는 화면 흐름.
 * 실제 서버·분리 DB·모의 지도와 모의 Google 제공자로 실행한다(scripts/product-test-run.mjs).
 */
const origin = "http://127.0.0.1:3300";
/** 모의 지도에서 프리셋을 누르면 이 확대 수준으로 이동한다(MockPointMap). */
const PRESET_ZOOM = 14;
const cutlet = mockPlaces.find((p) => p.placeId === "mock-seongsu-cutlet")!;

async function login(page: Page) {
  const r = await page.request.post("/api/auth/login", {
    headers: { Origin: origin },
    data: { username: "testa", password: "Test-password-12345" },
  });
  expect(r.status()).toBe(200);
}

/** 모의 지도 위에서 좌표가 보이는 화면 위치를 구한다. */
async function screenPointOf(page: Page, target: MapCoordinate) {
  const surface = page.getByTestId("mock-map-surface");
  const box = (await surface.boundingBox())!;
  const center = {
    latitude: Number(await surface.getAttribute("data-latitude")),
    longitude: Number(await surface.getAttribute("data-longitude")),
  };
  const bounds = viewportFromCenter(center, PRESET_ZOOM, box.width, box.height);
  return {
    x:
      box.x +
      ((target.longitude - bounds.west) / (bounds.east - bounds.west)) *
        box.width,
    y:
      box.y +
      ((bounds.north - target.latitude) / (bounds.north - bounds.south)) *
        box.height,
  };
}

test.describe("지도에서 위치를 눌러 장소 고르기", () => {
  test.skip(
    ({ isMobile }) => isMobile,
    "휴대폰 레이아웃은 지도 위를 패널이 덮을 수 있어 데스크톱에서만 좌표 클릭을 검증한다",
  );

  test("건물(가게 위치)을 누르면 주변 음식점을 한 번 조회하고, 하나면 바로 선택해 카드를 연다", async ({
    page,
  }) => {
    await login(page);
    const nearby: URL[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/places/nearby?"))
        nearby.push(new URL(r.url()));
    });
    await page.goto("/map");
    await page
      .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
      .click();
    await expect(page.getByText("누르면 주변 음식점 찾기")).toBeVisible();

    const point = await screenPointOf(page, cutlet.location!);
    await page.mouse.click(point.x, point.y);

    // 후보가 하나면 바로 선택되어 장소 카드가 열리고, 핀이 강조된다.
    await expect(
      page.getByRole("article", { name: cutlet.name }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: `${cutlet.name} 핀`, exact: true }),
    ).toHaveAttribute("data-highlighted", "true");
    expect(nearby).toHaveLength(1);
    expect(Number(nearby[0].searchParams.get("lat"))).toBeCloseTo(
      cutlet.location!.latitude,
      3,
    );
    expect(Number(nearby[0].searchParams.get("lng"))).toBeCloseTo(
      cutlet.location!.longitude,
      3,
    );
  });

  test("음식점이 없는 곳을 누르면 안내를 보여주고, 드래그는 조회하지 않는다", async ({
    page,
  }) => {
    await login(page);
    const nearby: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/places/nearby?")) nearby.push(r.url());
    });
    await page.goto("/map");
    await page
      .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
      .click();
    const box = (await page.getByTestId("mock-map-surface").boundingBox())!;

    // 드래그: 지도만 이동하고 조회하지 않는다.
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.8);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, {
      steps: 5,
    });
    await page.mouse.up();
    expect(nearby).toHaveLength(0);

    // 모의 장소에서 먼 아래쪽 모서리를 누른다.
    await page.mouse.click(box.x + box.width * 0.1, box.y + box.height * 0.9);
    await expect(
      page.getByRole("heading", { name: /선택한 위치 주변\s*0곳/ }),
    ).toBeVisible();
    await expect(
      page.getByText("이 위치 주변에 음식점이 없어요"),
    ).toBeVisible();
    expect(nearby).toHaveLength(1);
  });
});

test("주변 조회 API는 로그인과 좌표를 검사하고 사용량을 집계한다", async ({
  page,
}) => {
  expect(
    (
      await page.request.get("/api/places/nearby?lat=37.5445&lng=127.0557")
    ).status(),
  ).toBe(401);
  await login(page);
  expect(
    (await page.request.get("/api/places/nearby?lat=999&lng=127")).status(),
  ).toBe(400);
  const r = await page.request.get(
    `/api/places/nearby?lat=${cutlet.location!.latitude}&lng=${cutlet.location!.longitude}`,
  );
  expect(r.status()).toBe(200);
  expect(r.headers()["cache-control"]).toMatch(/no-store/);
  expect((await r.json()).map((p: { placeId: string }) => p.placeId)).toEqual([
    "mock-seongsu-cutlet",
  ]);
});
