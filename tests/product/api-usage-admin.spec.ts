import { test, expect, type APIRequestContext } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";

/**
 * 외부 API 사용량 모니터링이 관리자 API와 화면에 보이는지 확인한다.
 * 제품 테스트 환경은 mock 모드, API_DAILY_LIMIT=80, 경고 비율 기본값 0.8이다(scripts/product-test-prepare.mjs).
 */
const origin = "http://127.0.0.1:3300";
const DAILY_LIMIT = 80;
const WARNING_COUNT = 64; // 64 / 80 = 0.8

async function login(api: APIRequestContext, username = "testa") {
  const r = await api.post("/api/auth/login", {
    data: { username, password: "Test-password-12345" },
    headers: { Origin: origin },
  });
  expect(r.status(), await r.text()).toBe(200);
}

test("사용량이 경고 비율을 넘으면 관리자 API와 화면에 경고·실패 횟수가 보인다", async ({
  page,
}) => {
  const env = JSON.parse(
    await readFile("/private/tmp/food-map-product-test-env.json", "utf8"),
  );
  const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  const [clock] = await db.$queryRaw<{ day: string; month: string }[]>`
    SELECT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Seoul','YYYY-MM-DD') AS day,
      to_char(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Seoul','YYYY-MM') AS month`;
  const dailyId = `mock:ALL:global:${clock.day}`;
  const failedId = `mock:SEARCH_FAILED:global:${clock.month}`;
  const before = await db.apiUsage.findMany({
    where: { id: { in: [dailyId, failedId] } },
  });
  try {
    await db.apiUsage.upsert({
      where: { id: dailyId },
      create: {
        id: dailyId,
        mode: "mock",
        api: "ALL",
        scope: "global",
        period: clock.day,
        count: WARNING_COUNT,
      },
      update: { count: WARNING_COUNT },
    });
    await db.apiUsage.upsert({
      where: { id: failedId },
      create: {
        id: failedId,
        mode: "mock",
        api: "SEARCH_FAILED",
        scope: "global",
        period: clock.month,
        count: 2,
      },
      update: { count: 2 },
    });

    await login(page.request);
    // 기기 확인 전에는 운영자도 사용량을 볼 수 없다.
    expect((await page.request.get("/api/admin/usage")).status()).toBe(403);
    // 패스키 흐름은 admin-passkey.spec.ts에서 확인한다. 여기서는 세션을 확인된 상태로 둔다.
    await db.session.updateMany({
      where: { userId: "testa" },
      data: { adminVerifiedAt: new Date() },
    });
    const usage = await (await page.request.get("/api/admin/usage")).json();
    expect(usage.status).toBe("WARNING");
    expect(usage.dailyUsed).toBe(WARNING_COUNT);
    expect(usage.budget.dailyLimit).toBe(DAILY_LIMIT);
    expect(usage.userLimits).toEqual({ day: DAILY_LIMIT, month: 1000 });
    expect(usage.failures).toEqual([{ api: "SEARCH", count: 2 }]);
    expect(usage.configErrors).toEqual([]);

    await page.goto("/admin/api-usage");
    await expect(
      page.getByRole("heading", { name: /한도 경고/ }),
    ).toBeVisible();
    await expect(
      page.getByText("이번 달 외부 API 실패: SEARCH 2회"),
    ).toBeVisible();
    await expect(page.getByText(/계정별 한도: 하루 80회/)).toBeVisible();

    // 일반 사용자와 로그인하지 않은 사용자에게는 어드민이 없는 것처럼 404로 답한다.
    await login(page.request, "testb");
    expect((await page.request.get("/api/admin/usage")).status()).toBe(404);
    expect((await page.goto("/admin/api-usage"))?.status()).toBe(404);
    expect((await page.goto("/admin"))?.status()).toBe(404);
    await page.request.post("/api/auth/logout", {
      headers: { Origin: origin },
    });
    expect((await page.request.get("/api/admin/usage")).status()).toBe(404);
    expect((await page.goto("/admin/api-usage"))?.status()).toBe(404);
    // 로그인하지 않은 사용자는 없는 주소와 똑같이 404 뒤 로그인 화면으로 간다(SessionGuard).
    await expect(page).toHaveURL(/\/login$/);
    expect((await page.goto("/no-such-page"))?.status()).toBe(404);
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    // 다른 제품 테스트가 쓰는 사용량을 원래대로 돌려 놓는다.
    await db.apiUsage.deleteMany({
      where: { id: { in: [dailyId, failedId] } },
    });
    for (const row of before) await db.apiUsage.create({ data: row });
    await db.$disconnect();
  }
});
