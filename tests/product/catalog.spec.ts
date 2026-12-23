import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { test, expect, type APIRequestContext } from "@playwright/test";
const origin = "http://127.0.0.1:3300";
async function login(api: APIRequestContext, username = "testa") {
  const r = await api.post("/api/auth/login", {
    data: { username, password: "Test-password-12345" },
    headers: { Origin: origin },
  });
  expect(r.status(), await r.text()).toBe(200);
}
async function category(api: APIRequestContext, kind = "DISH") {
  const r = await api.post("/api/categories", {
    headers: { Origin: origin },
    data: { name: `test-${Date.now()}`, kind },
  });
  expect(r.status()).toBe(201);
  return r.json();
}
test("anonymous data and search denied; public signup and legacy admin key disabled", async ({
  request,
}) => {
  for (const path of [
    "/api/categories",
    "/api/restaurants?page=1",
    "/api/places/search?q=돈카츠&bounds=%7B%22south%22%3A37%2C%22west%22%3A126%2C%22north%22%3A38%2C%22east%22%3A128%7D",
    "/api/places/mock-seongsu-cutlet",
  ]) {
    expect((await request.get(path)).status()).toBe(401);
  }
  expect(
    (await request.post("/api/auth/sign-up/email", { data: {} })).status(),
  ).toBe(404);
  expect(
    (
      await request.post("/api/admin/session", {
        data: { key: "legacy-admin-key-is-no-longer-accepted" },
      })
    ).status(),
  ).toBe(410);
});
test("real password login, CSRF rejection, session revocation and no email field", async ({
  page,
}) => {
  await page.goto("/login");
  expect(await page.getByLabel("아이디", { exact: true }).count()).toBe(1);
  expect(await page.locator("input[type=email]").count()).toBe(0);
  expect(
    (
      await page.request.post("/api/auth/login", {
        headers: { Origin: origin },
        data: { username: "testa", password: "bad" },
      })
    ).status(),
  ).toBe(401);
  await login(page.request);
  const s = await (await page.request.get("/api/auth/session")).json();
  expect(s.user.username).toBe("testa");
  expect(s.user.email).toBeUndefined();
  expect(
    (
      await page.request.post("/api/categories", {
        headers: { Origin: "https://evil.example" },
        data: { name: "x", kind: "DISH" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.post("/api/auth/logout", {
        headers: { Origin: origin },
      })
    ).status(),
  ).toBe(200);
  expect((await page.request.get("/api/restaurants?page=1")).status()).toBe(
    401,
  );
});
test("native bearer login and role enforcement", async ({ playwright }) => {
  const ctx = await playwright.request.newContext({ baseURL: origin });
  const r = await ctx.post("/api/auth/login", {
    headers: { "x-food-map-client": "native" },
    data: { username: "testb", password: "Test-password-12345" },
  });
  expect(r.status(), await r.text()).toBe(200);
  const { token } = await r.json();
  expect(token).toBeTruthy();
  const native = await playwright.request.newContext({
    baseURL: origin,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
  expect((await native.get("/api/categories")).status()).toBe(200);
  expect((await native.get("/api/admin/usage")).status()).toBe(404);
  expect((await native.post("/api/auth/logout")).status()).toBe(200);
  expect((await native.get("/api/categories")).status()).toBe(401);
  await native.dispose();
  await ctx.dispose();
});
test("owner isolation, category rules, conflict and safe delete", async ({
  request,
  playwright,
}) => {
  await login(request);
  const cat = await category(request),
    food = await category(request, "FOOD");
  const other = await playwright.request.newContext({ baseURL: origin });
  await login(other, "testb");
  // 저장은 서버가 공공데이터(모의)에서 가게를 확인하므로 모의 가게를 쓴다. 이전 실행의 저장은 먼저 지운다.
  const placeId = "mock-gangnam-noodle";
  const previous = await (
    await request.get(`/api/restaurants?placeId=${placeId}`)
  ).json();
  if (previous)
    expect(
      (
        await request.delete(
          `/api/restaurants/${previous.id}?version=${previous.updatedAt}`,
          { headers: { Origin: origin } },
        )
      ).status(),
    ).toBe(204);
  expect(
    (
      await request.post("/api/restaurants", {
        headers: { Origin: origin },
        data: { placeId: placeId, categoryIds: [] },
      })
    ).status(),
  ).toBe(400);
  const saved = await request.post("/api/restaurants", {
    headers: { Origin: origin },
    data: { placeId: placeId, categoryIds: [cat.id] },
  });
  expect(saved.status(), await saved.text()).toBe(200);
  const item = await saved.json();
  expect(
    await (await other.get(`/api/restaurants?placeId=${placeId}`)).json(),
  ).toBeNull();
  expect(
    (await (await other.get("/api/categories")).json()).items.some(
      (c: { id: string }) => c.id === cat.id,
    ),
  ).toBe(false);
  expect(
    (
      await other.patch(`/api/restaurants/${item.id}`, {
        headers: { Origin: origin },
        data: { categoryIds: [cat.id], expectedUpdatedAt: item.updatedAt },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await other.patch(`/api/categories/${cat.id}`, {
        headers: { Origin: origin },
        data: {
          name: "stolen",
          kind: "DISH",
          expectedUpdatedAt: cat.updatedAt,
        },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await other.post("/api/restaurants", {
        headers: { Origin: origin },
        data: { placeId: placeId, categoryIds: [cat.id] },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.delete(
        `/api/categories/${cat.id}?version=${cat.updatedAt}`,
        { headers: { Origin: origin } },
      )
    ).status(),
  ).toBe(409);
  const changed = await request.patch(`/api/restaurants/${item.id}`, {
    headers: { Origin: origin },
    data: { categoryIds: [cat.id, food.id], expectedUpdatedAt: item.updatedAt },
  });
  expect(changed.status()).toBe(200);
  expect(
    (
      await request.patch(`/api/restaurants/${item.id}`, {
        headers: { Origin: origin },
        data: { categoryIds: [food.id], expectedUpdatedAt: item.updatedAt },
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await request.delete(
        `/api/categories/${cat.id}?version=${cat.updatedAt}`,
        { headers: { Origin: origin } },
      )
    ).status(),
  ).toBe(204);
  const own = await (
    await request.get(`/api/restaurants?placeId=${placeId}`)
  ).json();
  expect(own.categories.map((c: { id: string }) => c.id)).toEqual([food.id]);
  expect(
    (
      await other.delete(
        `/api/restaurants/${item.id}?version=${own.updatedAt}`,
        { headers: { Origin: origin } },
      )
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.delete(
        `/api/restaurants/${item.id}?version=${own.updatedAt}`,
        { headers: { Origin: origin } },
      )
    ).status(),
  ).toBe(204);
  await other.dispose();
});
test("mock store search, three-group filter, map and responsive UI", async ({
  page,
}, info) => {
  await login(page.request);
  const food = await category(page.request, "FOOD"),
    dish = await category(page.request, "DISH"),
    purpose = await category(page.request, "PURPOSE");
  const pasta = "mock-seongsu-pasta";
  const previousPasta = await (
    await page.request.get(`/api/restaurants?placeId=${pasta}`)
  ).json();
  expect(
    (
      await page.request.post("/api/restaurants", {
        headers: { Origin: origin },
        data: {
          placeId: pasta,
          categoryIds: [food.id, purpose.id],
          expectedUpdatedAt: previousPasta?.updatedAt,
        },
      })
    ).status(),
  ).toBe(200);
  const id = "mock-seongsu-cutlet";
  const old = await (
    await page.request.get(`/api/restaurants?placeId=${id}`)
  ).json();
  expect(
    (
      await page.request.post("/api/restaurants", {
        headers: { Origin: origin },
        data: {
          placeId: id,
          categoryIds: [food.id, dish.id, purpose.id],
          expectedUpdatedAt: old?.updatedAt,
        },
      })
    ).status(),
  ).toBe(200);
  const query = await page.request.get(
    `/api/restaurants?page=1&food=${food.id}&dish=${dish.id}&purpose=${purpose.id}&q=${encodeURIComponent(dish.name)}`,
  );
  expect((await query.json()).total).toBe(1);
  const external: string[] = [];
  page.on("request", (r) => {
    if (/googleapis|gstatic|map\.naver|pstatic\.net/.test(r.url()))
      external.push(r.url());
  });
  await page.goto("/map");
  await page
    .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
    .click();
  // 지도 위 검색창을 누르면 검색 페이지가 열린다.
  await page.getByRole("button", { name: /검색 열기$/ }).click();
  await page.getByLabel("장소 검색", { exact: true }).fill("돈카츠");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await expect(
    page.getByText("모의 돈카츠 성수점", { exact: true }).first(),
  ).toBeVisible();
  await page.goto("/saved");
  await expect(
    page.getByRole("heading", {
      name: "모의 돈카츠 성수점",
      exact: true,
      level: 2,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "모의 돈카츠 성수점 핀", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "모의 파스타 성수점 핀", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "모의 파스타 성수점 지도", exact: true }),
  ).toBeVisible();
  expect(external).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `docs/screenshots/personal-saved-${info.project.name}.png`,
    fullPage: true,
  });
  // 운영자도 기기(패스키) 확인 전에는 어드민 대신 확인 화면을 본다(docs/features/admin-passkey.md).
  await page.goto("/admin/api-usage");
  await expect(page).toHaveURL(/\/admin\/verify$/);
  await expect(
    page.getByRole("heading", { name: "어드민 기기 확인" }),
  ).toBeVisible();
});

test("atomic shared query cap includes details and returns reset time", async ({
  request,
  page,
}) => {
  await login(request);
  const env = JSON.parse(
    await readFile("/private/tmp/food-map-product-test-env.json", "utf8"),
  );
  const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  try {
    const [clock] = await db.$queryRaw<
      { day: string }[]
    >`SELECT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Seoul','YYYY-MM-DD') AS day`;
    const id = `mock:ALL:global:${clock.day}`;
    await db.apiUsage.upsert({
      where: { id },
      create: {
        id,
        mode: "mock",
        api: "ALL",
        scope: "global",
        period: clock.day,
        count: 78,
      },
      update: { count: 78 },
    });
    const rs = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        request.get(
          i % 2
            ? "/api/places/mock-seongsu-cutlet"
            : "/api/places/search?q=돈카츠&bounds=%7B%22south%22%3A37%2C%22west%22%3A126%2C%22north%22%3A38%2C%22east%22%3A128%7D",
        ),
      ),
    );
    expect(rs.filter((r) => r.status() === 200)).toHaveLength(2);
    expect(rs.filter((r) => r.status() === 429)).toHaveLength(10);
    expect((await db.apiUsage.findUniqueOrThrow({ where: { id } })).count).toBe(
      80,
    );
    const blocked = await rs.find((r) => r.status() === 429)!.json();
    expect(blocked.code).toBe("SEARCH_LIMIT_REACHED");
    expect(Date.parse(blocked.resetAt)).toBeGreaterThan(Date.now());
    await login(page.request);
    await page.goto("/map");
    await page
      .getByRole("button", { name: "모의 지도 성수로 이동", exact: true })
      .click();
    // 지도 위 검색창을 누르면 검색 페이지가 열린다.
    await page.getByRole("button", { name: /검색 열기$/ }).click();
    await page.getByLabel("장소 검색", { exact: true }).fill("돈카츠");
    await page.getByRole("button", { name: "검색", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "검색을 잠시 중단했어요" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "확인", exact: true }).click();
    // 검색 페이지를 다시 열면 입력한 검색어가 그대로 남아 있다.
    await page.getByRole("button", { name: /검색 열기$/ }).click();
    await expect(page.getByLabel("장소 검색", { exact: true })).toHaveValue(
      "돈카츠",
    );
  } finally {
    await db.apiUsage.updateMany({
      where: { mode: "mock", api: "ALL" },
      data: { count: 0 },
    });
    await db.$disconnect();
  }
});

test("one-time private account setup preserves explicitly adopted legacy data", async ({
  request,
  page,
}) => {
  const env = JSON.parse(
    await readFile("/private/tmp/food-map-product-test-env.json", "utf8"),
  );
  const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  const { hashPassword } = await import("better-auth/crypto");
  try {
    await db.user.deleteMany();
    await db.bootstrapState.update({
      where: { id: "personal" },
      data: { state: "READY" },
    });
    await db.user.create({
      data: {
        id: "__legacy_quarantine__",
        name: "Legacy",
        email: "legacy@local.invalid",
        role: "QUARANTINED",
      },
    });
    await db.category.create({
      data: {
        id: "legacy-category",
        ownerId: "__legacy_quarantine__",
        name: "분류 전",
        kind: "UNCLASSIFIED",
      },
    });
    await db.restaurant.create({
      data: {
        id: "legacy-restaurant",
        ownerId: "__legacy_quarantine__",
        googlePlaceId: "legacy-place",
      },
    });
    await db.restaurantCategory.create({
      data: {
        ownerId: "__legacy_quarantine__",
        restaurantId: "legacy-restaurant",
        categoryId: "legacy-category",
      },
    });
    const payload = {
      token: env.PERSONAL_SETUP_TOKEN,
      username: "newowner",
      password: "Owner-password-12345",
      passwordConfirmation: "Owner-password-12345",
      adoptLegacy: true,
    };
    expect(
      (
        await request.post("/api/auth/setup", {
          headers: { Origin: origin },
          data: { ...payload, token: "wrong" },
        })
      ).status(),
    ).toBe(400);
    const missingConfirmation = {
      token: payload.token,
      username: payload.username,
      password: payload.password,
      adoptLegacy: payload.adoptLegacy,
    };
    expect(
      (
        await request.post("/api/auth/setup", {
          headers: { Origin: origin },
          data: missingConfirmation,
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await request.post("/api/auth/setup", {
          headers: { Origin: origin },
          data: {
            ...payload,
            passwordConfirmation: "Different-password-12345",
          },
        })
      ).status(),
    ).toBe(400);
    expect(
      (await db.bootstrapState.findUniqueOrThrow({ where: { id: "personal" } }))
        .state,
    ).toBe("READY");
    expect(
      await db.user.count({ where: { role: { not: "QUARANTINED" } } }),
    ).toBe(0);
    let submissions = 0;
    page.on("request", (r) => {
      if (r.url().endsWith("/api/auth/setup") && r.method() === "POST")
        submissions++;
    });
    await page.goto("/setup");
    await page
      .getByLabel("최초 설정 토큰", { exact: true })
      .fill(payload.token);
    await page.getByLabel("아이디", { exact: true }).fill(payload.username);
    await page.getByLabel("비밀번호", { exact: true }).fill(payload.password);
    await page
      .getByLabel("비밀번호 확인", { exact: true })
      .fill("Different-password-12345");
    await page
      .getByRole("button", { name: "계정 만들기", exact: true })
      .click();
    await expect(page.locator("#account-form-error")).toContainText(
      "비밀번호 확인이 일치하지 않아요",
    );
    await expect(
      page.getByLabel("비밀번호 확인", { exact: true }),
    ).toBeFocused();
    expect(submissions).toBe(0);
    const results = await Promise.all(
      [1, 2].map(() =>
        request.post("/api/auth/setup", {
          headers: { Origin: origin },
          data: payload,
        }),
      ),
    );
    expect(results.map((r) => r.status()).sort()).toEqual([201, 409]);
    const owner = await db.user.findUniqueOrThrow({
      where: { username: "newowner" },
    });
    expect(owner.role).toBe("OPERATOR");
    expect(
      (
        await db.restaurant.findUniqueOrThrow({
          where: { id: "legacy-restaurant" },
        })
      ).ownerId,
    ).toBe(owner.id);
    expect((await db.restaurantCategory.findFirstOrThrow()).ownerId).toBe(
      owner.id,
    );
    expect(
      (
        await request.post("/api/auth/setup", {
          headers: { Origin: origin },
          data: payload,
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await request.post("/api/auth/login", {
          headers: { Origin: origin },
          data: { username: payload.username, password: payload.password },
        })
      ).status(),
    ).toBe(200);
    // 이전 Google 행은 상가업소번호(placeId) 조회 대상이 아니다. 목록에 읽기 전용 이력으로 남는다.
    const { items } = await (
      await request.get("/api/restaurants?page=1")
    ).json();
    const legacy = items.find(
      (item: { id: string }) => item.id === "legacy-restaurant",
    );
    expect(legacy).toMatchObject({ legacy: true });
    expect(
      (
        await request.patch("/api/restaurants/legacy-restaurant", {
          headers: { Origin: origin },
          data: {
            categoryIds: ["legacy-category"],
            expectedUpdatedAt: legacy.updatedAt,
          },
        })
      ).status(),
    ).toBe(400);
  } finally {
    await db.user.deleteMany();
    for (const [id, role] of [
      ["testa", "OPERATOR"],
      ["testb", "USER"],
    ]) {
      await db.user.create({
        data: {
          id,
          name: id,
          username: id,
          email: `${id}@local.invalid`,
          role,
        },
      });
      await db.account.create({
        data: {
          id: `account-${id}`,
          accountId: id,
          providerId: "credential",
          userId: id,
          password: await hashPassword("Test-password-12345"),
        },
      });
    }
    await db.bootstrapState.update({
      where: { id: "personal" },
      data: { state: "DONE" },
    });
    await db.$disconnect();
  }
});
