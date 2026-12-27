import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

/**
 * 공공지도: 닉네임, 리뷰·별점, 키워드 집계, 공개 스위치, 팔로우. docs/features/public-map.md
 * 다른 테스트와 섞이지 않게 테스트마다 새로 가입한 일반 사용자 두 명을 쓴다.
 */
const origin = "http://127.0.0.1:3300";
const password = "Public-map-12345";
const PLACE_ID = "mock-seongsu-pasta";
const seongsu = { south: 37.54, west: 127.04, north: 37.55, east: 127.06 };
const headers = { Origin: origin };
let serial = 0;
const unique = () =>
  `${Date.now().toString(36).slice(-6)}${(serial++).toString(36)}${Math.floor(Math.random() * 36).toString(36)}`;

async function newUser(api: APIRequestContext, prefix: string) {
  const username = `pm_${prefix}_${unique()}`;
  const address = `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const created = await api.post("/api/auth/signup", {
    data: {
      username,
      password,
      passwordConfirmation: password,
      acceptTerms: true,
    },
    headers: { ...headers, "x-real-ip": address },
  });
  expect(created.status(), await created.text()).toBe(201);
  const login = await api.post("/api/auth/login", {
    data: { username, password },
    headers,
  });
  expect(login.status()).toBe(200);
  return username;
}
async function savePlace(
  api: APIRequestContext,
  categories: [string, string][],
) {
  const categoryIds: string[] = [];
  for (const [name, kind] of categories) {
    const r = await api.post("/api/categories", {
      headers,
      data: { name, kind },
    });
    expect(r.status()).toBe(201);
    categoryIds.push((await r.json()).id);
  }
  const saved = await api.post("/api/restaurants", {
    headers,
    data: { placeId: PLACE_ID, categoryIds },
  });
  expect(saved.status(), await saved.text()).toBe(200);
}
const setProfile = (api: APIRequestContext, data: object) =>
  api.patch("/api/profile", { headers, data });
const social = async (api: APIRequestContext) =>
  (await (await api.get(`/api/places/social?ids=${PLACE_ID}`)).json())[
    PLACE_ID
  ];
const followed = async (api: APIRequestContext) =>
  (
    await (
      await api.get(
        `/api/following/restaurants?${new URLSearchParams({ bounds: JSON.stringify(seongsu) })}`,
      )
    ).json()
  ).items;

async function openPlace(page: Page) {
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  await page.getByRole("button", { name: "주변 음식점", exact: true }).click();
  await page.locator(".candidate-row").filter({ hasText: "파스타" }).click();
  return page.getByRole("region", { name: "리뷰와 키워드" });
}

test("공개 API: 로그인·닉네임·입력을 확인하고, 아이디를 드러내지 않으며, 공개를 끄면 목록·키워드에서 바로 빠진다", async ({
  playwright,
}) => {
  const [a, b, guest] = await Promise.all(
    [1, 2, 3].map(() => playwright.request.newContext({ baseURL: origin })),
  );
  try {
    const username = await newUser(a, "a");
    await newUser(b, "b");
    const nick = `맛_${unique()}`.slice(0, 12);
    for (const path of [
      `/api/places/${PLACE_ID}/reviews`,
      `/api/places/social?ids=${PLACE_ID}`,
      "/api/profile",
      `/api/users/${encodeURIComponent(nick)}`,
    ])
      expect((await guest.get(path)).status(), path).toBe(401);

    const review = (api: APIRequestContext, data: object, id = PLACE_ID) =>
      api.put(`/api/places/${id}/reviews`, { headers, data });
    // 닉네임이 없으면 리뷰를 쓸 수 없다.
    expect((await review(a, { rating: 5, text: "" })).status()).toBe(409);
    expect((await setProfile(a, { nickname: username })).status()).toBe(400);
    expect((await setProfile(a, { nickname: nick })).status()).toBe(200);
    expect((await setProfile(b, { nickname: nick })).status()).toBe(409);
    expect(
      (
        await a.patch("/api/profile", {
          headers: { Origin: "https://evil.example" },
          data: { publicSaves: false },
        })
      ).status(),
    ).toBe(403);
    for (const rating of [0, 6, 3.5])
      expect((await review(a, { rating, text: "" })).status()).toBe(400);
    expect(
      (await review(a, { rating: 5, text: "x" }, "no-such-store")).status(),
    ).toBeGreaterThanOrEqual(400);

    // 한 사람이 다시 쓰면 새로 생기지 않고 고쳐진다.
    const before = (await social(b)).reviewCount;
    expect((await review(a, { rating: 2, text: "처음" })).status()).toBe(200);
    const mine = await (await review(a, { rating: 4, text: "다시" })).json();
    expect((await social(b)).reviewCount).toBe(before + 1);
    const listed = await b.get(`/api/places/${PLACE_ID}/reviews`);
    expect(await listed.text()).not.toContain(username);
    // 남의 리뷰는 지울 수 없다.
    expect(
      (await b.delete(`/api/reviews/${mine.id}`, { headers })).status(),
    ).toBe(404);

    // 저장은 기본 공개: 방문 목적까지 키워드로 집계되고, 분류 이름만 보인다.
    const food = `종류${unique()}`,
      purpose = `목적${unique()}`;
    await savePlace(a, [
      [food, "FOOD"],
      [purpose, "PURPOSE"],
    ]);
    const names = async () =>
      (await social(b)).keywords.map((k: { name: string }) => k.name);
    expect(await names()).toEqual(expect.arrayContaining([food, purpose]));
    const user = `/api/users/${encodeURIComponent(nick)}`;
    expect(await followed(b)).toHaveLength(0);
    expect((await b.put(`${user}/follow`, { headers })).status()).toBe(200);
    const again = await (await b.put(`${user}/follow`, { headers })).json();
    expect(again).toMatchObject({ followers: 1, isFollowing: true });
    expect((await a.put(`${user}/follow`, { headers })).status()).toBe(400);
    expect(await followed(b)).toMatchObject([
      { place: { placeId: PLACE_ID }, nicknames: [nick] },
    ]);
    const list = await b.get(`${user}/restaurants`);
    expect((await list.json()).total).toBe(1);
    expect(await list.text()).not.toContain(username);

    // 공개를 끄면 프로필·팔로잉 지도·키워드에서 모두 빠진다.
    expect((await setProfile(a, { publicSaves: false })).status()).toBe(200);
    expect(await followed(b)).toHaveLength(0);
    expect((await (await b.get(`${user}/restaurants`)).json()).total).toBe(0);
    expect(await names()).not.toContain(purpose);
    expect(await (await b.get(user)).json()).toMatchObject({
      publicSaves: false,
      savedCount: 0,
    });

    const off = await (await b.delete(`${user}/follow`, { headers })).json();
    expect(off).toMatchObject({ followers: 0, isFollowing: false });
    expect(
      (await a.delete(`/api/reviews/${mine.id}`, { headers })).status(),
    ).toBe(200);
    expect((await social(b)).reviewCount).toBe(before);
  } finally {
    await Promise.all([a, b, guest].map((c) => c.dispose()));
  }
});

test("관리자 계정의 저장은 공공지도에 나오지 않고, 기기 확인 전에는 남의 리뷰를 내릴 수 없다", async ({
  playwright,
}) => {
  const [author, operator] = await Promise.all(
    [1, 2].map(() => playwright.request.newContext({ baseURL: origin })),
  );
  try {
    await newUser(author, "r");
    const nick = `글_${unique()}`.slice(0, 12);
    await setProfile(author, { nickname: nick });
    const review = await (
      await author.put(`/api/places/${PLACE_ID}/reviews`, {
        headers,
        data: { rating: 3, text: "" },
      })
    ).json();
    expect(
      (
        await operator.post("/api/auth/login", {
          headers,
          data: { username: "testa", password: "Test-password-12345" },
        })
      ).status(),
    ).toBe(200);
    const denied = await operator.delete(`/api/reviews/${review.id}`, {
      headers,
    });
    expect(denied.status()).toBe(403);
    expect((await denied.json()).code).toBe("ADMIN_VERIFY_REQUIRED");
    const env = JSON.parse(
      await readFile("/private/tmp/food-map-product-test-env.json", "utf8"),
    );
    const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
    const storeId = `operator-only-${unique()}`;
    try {
      await db.restaurant.create({
        data: { ownerId: "testa", storeId, name: "관리자 테스트" },
      });
      const r = await author.get(`/api/places/social?ids=${storeId}`);
      expect((await r.json())[storeId].savedCount).toBe(0);
    } finally {
      await db.restaurant.deleteMany({ where: { storeId } });
      await db.$disconnect();
    }
  } finally {
    await Promise.all([author, operator].map((c) => c.dispose()));
  }
});

test("화면: 닉네임을 만들고 별점·리뷰를 남기면, 다른 사람이 닉네임을 눌러 팔로우하고 지도에서 그 사람의 맛집을 본다", async ({
  page,
}, info) => {
  await newUser(page.request, "ui");
  const nick = `화면_${unique()}`.slice(0, 12);
  const keyword = `종류${unique()}`;
  await savePlace(page.request, [[keyword, "FOOD"]]);

  // 닉네임이 없으면 리뷰 대신 닉네임 만들기로 안내한다.
  let panel = await openPlace(page);
  await panel.getByRole("link", { name: "닉네임 만들고 리뷰 쓰기" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(
    page.getByRole("switch", { name: /다른 사람에게 공개/ }),
  ).toBeChecked();
  await page.getByLabel(/^닉네임/).fill("한");
  await page.getByRole("button", { name: "만들기", exact: true }).click();
  await expect(page.locator(".profile-section [role=alert]")).toContainText(
    "2~12자",
  );
  await page.getByLabel(/^닉네임/).fill(nick);
  await page.getByRole("button", { name: "만들기", exact: true }).click();
  await expect(page.getByText("팔로워 0명")).toBeVisible();

  panel = await openPlace(page);
  await panel.getByRole("button", { name: "리뷰 쓰기", exact: true }).click();
  await expect(panel.getByRole("button", { name: "리뷰 저장" })).toBeDisabled();
  await panel.getByRole("radio", { name: "4점" }).check({ force: true });
  await panel.getByLabel("리뷰(선택)").fill("크림이 진해요");
  await panel.getByRole("button", { name: "리뷰 저장" }).click();
  // 입력칸이 아니라 저장된 목록에 보여야 한다.
  const written = panel.locator(".review-list li").filter({ hasText: nick });
  await expect(written.getByText("크림이 진해요")).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "내 리뷰 고치기" }),
  ).toBeVisible();
  await expect(panel.getByText(`#${keyword} 1`)).toBeVisible();
  await page.screenshot({
    path: `docs/screenshots/public-map-review-${info.project.name}.png`,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);

  const browser = page.context().browser()!;
  const other = await browser.newContext({
    baseURL: origin,
    viewport: page.viewportSize(),
  });
  try {
    await newUser(other.request, "fan");
    const fan = await other.newPage();
    const reviews = await openPlace(fan);
    await reviews.getByRole("link", { name: nick, exact: true }).click();
    await expect(
      fan.getByRole("heading", { name: `${nick}님의 맛집` }),
    ).toBeVisible();
    await expect(fan.getByText(keyword, { exact: true })).toBeVisible();
    await fan.getByRole("button", { name: "팔로우", exact: true }).click();
    await expect(
      fan.getByRole("button", { name: "팔로우 취소" }),
    ).toBeVisible();
    await expect(fan.locator(".profile-stats")).toContainText("1명");
    await fan.screenshot({
      path: `docs/screenshots/public-profile-${info.project.name}.png`,
    });

    await fan.goto("/map");
    await fan
      .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
      .click();
    const chip = fan.getByRole("button", { name: "팔로잉", exact: true });
    await chip.click();
    await expect(fan.getByText(`${nick}님이 저장`)).toBeVisible();
    // 팔로잉 보기와 주변 음식점은 한 번에 하나만 켜진다.
    await fan.getByRole("button", { name: "주변 음식점", exact: true }).click();
    await expect(chip).toHaveAttribute("aria-pressed", "false");
    await expect(fan.getByText(`${nick}님이 저장`)).toHaveCount(0);
  } finally {
    await other.close();
  }
});
