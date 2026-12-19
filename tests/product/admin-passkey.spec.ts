import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

/**
 * 운영자 2단계 확인(어드민 기기 패스키). docs/features/admin-passkey.md
 * 브라우저는 IP 주소에서 패스키를 쓰지 않으므로 localhost로 접속하고, Chromium 가상 인증기를 쓴다.
 */
const local = "http://localhost:3300";
const password = "Test-password-12345";
const recoveryKey = "FM-PRODUCT-TEST-ADMIN-PASSKEY-RECOVERY";
const recoveryHash = (key: string) =>
  createHash("sha256").update(key.trim().toUpperCase()).digest("hex");

let db: PrismaClient, userId: string, username: string;

test.beforeEach(async ({}, info) => {
  const env = JSON.parse(
    await readFile("/private/tmp/food-map-product-test-env.json", "utf8"),
  );
  db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  const suffix = `${info.project.name}${Date.now()}`;
  userId = `passkey-${suffix}`;
  username = `pk${suffix}`.slice(0, 32);
  await db.loginAttempt.deleteMany();
  await db.user.create({
    data: {
      id: userId,
      name: username,
      username,
      email: `${userId}@local.invalid`,
      role: "OPERATOR",
    },
  });
  await db.account.create({
    data: {
      id: `credential-${userId}`,
      userId,
      accountId: userId,
      providerId: "credential",
      password: await hashPassword(password),
    },
  });
  await db.recoveryKey.create({
    data: { userId, keyHash: recoveryHash(recoveryKey) },
  });
});

test.afterEach(async () => {
  await db.user.deleteMany({ where: { id: userId } });
  await db.$disconnect();
});

async function virtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

async function login(page: Page) {
  const r = await page.request.post(`${local}/api/auth/login`, {
    headers: { Origin: local },
    data: { username, password },
  });
  expect(r.status(), await r.text()).toBe(200);
}

test("첫 기기는 복구 키로 등록하고, 확인이 만료되면 등록한 기기로 다시 확인한다", async ({
  page,
}) => {
  await virtualAuthenticator(page);
  await login(page);

  // 확인 전: 어드민 대신 확인 화면, API는 403
  await page.goto(`${local}/admin/api-usage`);
  await expect(page).toHaveURL(`${local}/admin/verify`);
  expect((await page.request.get(`${local}/api/admin/usage`)).status()).toBe(
    403,
  );

  // 틀린 복구 키로는 등록할 수 없다.
  await page.getByLabel("복구 키").fill("FM-WRONG-KEY");
  await page.getByRole("button", { name: "이 기기 등록" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "복구 키" }),
  ).toBeVisible();
  expect(await db.adminPasskey.count({ where: { userId } })).toBe(0);

  // 맞는 복구 키로 첫 기기 등록 → 바로 어드민
  await page.getByLabel("복구 키").fill(recoveryKey);
  await page.getByLabel("기기 이름").fill("테스트 기기");
  await page.getByRole("button", { name: "이 기기 등록" }).click();
  await expect(page).toHaveURL(`${local}/admin/api-usage`);
  // 기기 목록은 관리자 화면의 "어드민 기기" 탭에 있다.
  await page
    .getByRole("navigation", { name: "관리자 메뉴" })
    .getByRole("link", { name: "어드민 기기" })
    .click();
  await expect(page).toHaveURL(`${local}/admin/devices`);
  await expect(
    page.getByRole("heading", { name: "어드민 기기", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/테스트 기기/)).toBeVisible();
  const saved = await db.adminPasskey.findMany({ where: { userId } });
  expect(saved).toHaveLength(1);
  expect(saved[0].publicKey.length).toBeGreaterThan(0);

  // 확인이 만료되면 다시 확인 화면, 등록한 기기로 확인하면 돌아온다.
  await db.session.updateMany({
    where: { userId },
    data: { adminVerifiedAt: new Date(Date.now() - 11 * 60_000) },
  });
  await page.goto(`${local}/admin/api-usage`);
  await expect(page).toHaveURL(`${local}/admin/verify`);
  await page.getByRole("button", { name: "등록된 기기로 확인" }).click();
  await expect(page).toHaveURL(`${local}/admin/api-usage`);
  expect((await page.request.get(`${local}/api/admin/usage`)).status()).toBe(
    200,
  );

  // 등록된 기기가 있으면 복구 키만으로는 기기를 더 등록할 수 없다(확인 만료 상태).
  await db.session.updateMany({
    where: { userId },
    data: { adminVerifiedAt: null },
  });
  const more = await page.request.post(`${local}/api/admin/passkeys/register`, {
    headers: { Origin: local },
    data: { step: "options", recoveryKey },
  });
  expect(more.status()).toBe(403);
  expect((await more.json()).code).toBe("VERIFY_REQUIRED");
});

test("비밀번호만으로는 첫 기기를 등록할 수 없고, 기기가 없으면 확인을 시작하지 않는다", async ({
  page,
}) => {
  await login(page);
  const noKey = await page.request.post(
    `${local}/api/admin/passkeys/register`,
    {
      headers: { Origin: local },
      data: { step: "options" },
    },
  );
  expect(noKey.status()).toBe(403);
  expect((await noKey.json()).code).toBe("RECOVERY_KEY_REQUIRED");
  const verify = await page.request.post(`${local}/api/admin/verify`, {
    headers: { Origin: local },
    data: { step: "options" },
  });
  expect((await verify.json()).code).toBe("NO_PASSKEY");
});
