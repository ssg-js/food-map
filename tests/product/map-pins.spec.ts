import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

/** 지도 핀: 처음부터 보이는 맛집, 이름·별점, 겹친 핀(+N)과 오른쪽 목록. docs/features/map-pins.md */
const origin = "http://127.0.0.1:3300";
const headers = { Origin: origin };
const password = "Map-pins-12345";
const PLACE_ID = "mock-seongsu-pasta";
const seongsu = { south: 37.54, west: 127.04, north: 37.55, east: 127.06 };
const CENTER = { latitude: 37.5455, longitude: 127.0543 };
let serial = 0;
const unique = () => `${Date.now().toString(36).slice(-6)}${serial++}`;

async function newUser(api: APIRequestContext) {
  const username = `pin_${unique()}${Math.floor(Math.random() * 1000)}`;
  const octet = () => Math.floor(Math.random() * 250);
  const created = await api.post("/api/auth/signup", {
    data: {
      username,
      password,
      passwordConfirmation: password,
      acceptTerms: true,
    },
    headers: { ...headers, "x-real-ip": `10.8.${octet()}.${octet()}` },
  });
  expect(created.status(), await created.text()).toBe(201);
  const login = await api.post("/api/auth/login", {
    data: { username, password },
    headers,
  });
  expect(login.status()).toBe(200);
}
const popular = async (api: APIRequestContext, bounds: object = seongsu) =>
  api.get(
    `/api/places/popular?${new URLSearchParams({ bounds: JSON.stringify(bounds) })}`,
  );

test("지도 맛집 API: 공개 저장은 모두에게, 비공개 저장은 나에게만 나오고 범위와 로그인을 확인한다", async ({
  playwright,
}) => {
  const [a, b, guest] = await Promise.all(
    [1, 2, 3].map(() => playwright.request.newContext({ baseURL: origin })),
  );
  try {
    await newUser(a);
    await newUser(b);
    expect((await popular(guest)).status()).toBe(401);
    expect((await popular(b, { south: 1 })).status()).toBe(400);
    const saves = async (api: APIRequestContext) => {
      const { items } = await (await popular(api)).json();
      const item = items.find(
        (i: { place: { placeId: string } }) => i.place.placeId === PLACE_ID,
      );
      return item ? item.social.savedCount : null;
    };
    const before = (await saves(b)) ?? 0;
    const category = await a.post("/api/categories", {
      headers,
      data: { name: `핀${unique()}`, kind: "FOOD" },
    });
    const saved = await a.post("/api/restaurants", {
      headers,
      data: { placeId: PLACE_ID, categoryIds: [(await category.json()).id] },
    });
    expect(saved.status()).toBe(200);
    expect(await saves(b)).toBe(before + 1);
    expect(
      (await (await popular(b, { ...seongsu, south: 37.549 })).json()).items,
    ).not.toContainEqual(
      expect.objectContaining({
        place: expect.objectContaining({ placeId: PLACE_ID }),
      }),
    );
    await a.patch("/api/profile", { headers, data: { publicSaves: false } });
    expect((await saves(b)) ?? 0).toBe(before);
    // 내 비공개 저장은 나에게는 보이지만 저장 수에는 합산하지 않는다.
    expect(await saves(a)).toBe(before);
  } finally {
    await Promise.all([a, b, guest].map((c) => c.dispose()));
  }
});

/** 같은 건물 가게 12곳(한 점)과 떨어진 가게 1곳 */
async function openStackedMap(page: Page) {
  const social = (rating: number | null) => ({
    rating,
    reviewCount: rating ? 1 : 0,
    savedCount: 1,
    keywords: [],
  });
  await page.route("**/api/places/popular?*", (route) =>
    route.fulfill({
      json: {
        items: [
          ...Array.from({ length: 12 }, (_, i) => ({
            place: {
              placeId: `stack-${i}`,
              name: `같은건물 ${i + 1}호`,
              address: "서울 성동구",
              category: "카페",
              location: CENTER,
            },
            social: social(i === 0 ? 4.5 : null),
          })),
          {
            place: {
              placeId: "alone",
              name: "혼자식당",
              address: "서울 성동구",
              location: { ...CENTER, latitude: CENTER.latitude + 0.004 },
            },
            social: social(null),
          },
        ],
        capped: false,
      },
    }),
  );
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
}

test("검색하지 않아도 맛집 핀이 이름·별점과 함께 보이고, 겹친 핀은 +와 오른쪽 목록으로 고른다", async ({
  page,
}, info) => {
  await newUser(page.request);
  await openStackedMap(page);
  const stack = page.getByRole("button", {
    name: "같은건물 1호 외 11곳 핀",
    exact: true,
  });
  await expect(stack).toContainText("+11");
  await expect(stack).toContainText("★4.5");
  await expect(
    page.getByRole("button", { name: "혼자식당 핀", exact: true }),
  ).toBeVisible();

  const list = page.getByRole("group", { name: "겹친 맛집 12곳" });
  const desktop = info.project.name === "desktop";
  if (desktop) {
    // 웹: 커서를 대면 열리고, 목록으로 옮겨도 남아 있으며, 떠나면 닫힌다.
    await stack.hover();
    await expect(list).toBeVisible();
    await list.getByRole("button", { name: /같은건물 2호/ }).hover();
    await page.waitForTimeout(400);
    await expect(list).toBeVisible();
    await page.mouse.move(1200, 900);
    await expect(list).toHaveCount(0);
    await stack.hover();
  } else await stack.tap();
  await expect(list).toBeVisible();
  const [pin, box] = [
    (await stack.boundingBox())!,
    (await list.boundingBox())!,
  ];
  expect(box.x).toBeGreaterThanOrEqual(pin.x + pin.width);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(list.getByRole("listitem")).toHaveCount(12);
  await page.screenshot({
    path: `docs/screenshots/map-pins-${info.project.name}.png`,
  });

  if (!desktop) {
    // 탭으로 연 목록은 남아 있다가 닫기·지도 터치로 닫힌다.
    await page.waitForTimeout(400);
    await expect(list).toBeVisible();
    await list.getByRole("button", { name: "겹친 맛집 닫기" }).tap();
    await expect(list).toHaveCount(0);
    await stack.tap();
  }
  await list.getByRole("button", { name: /같은건물 3호/ }).click();
  await expect(list).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "같은건물 3호" }),
  ).toBeVisible();
  // 고른 가게가 묶음 안에 있으면 그 이름을 내세운다.
  await expect(
    page.getByRole("button", { name: "같은건물 3호 외 11곳 핀", exact: true }),
  ).toHaveAttribute("data-highlighted", "true");
});
