import { test, expect, type APIRequestContext } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";

/**
 * 공개 회원가입. docs/features/account-signup.md
 * 새 계정은 항상 일반 사용자(USER)이고, 관리자 표시가 없다. 테스트마다 다른 x-real-ip로 시도 제한 묶음을 나눈다.
 */
const origin = "http://127.0.0.1:3300";
const password = "Signup-password-12345";
const unique = () =>
  `su_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

async function signup(
  api: APIRequestContext,
  username: string,
  address: string,
  over: Record<string, unknown> = {},
) {
  return api.post("/api/auth/signup", {
    data: {
      username,
      password,
      passwordConfirmation: password,
      acceptTerms: true,
      ...over,
    },
    headers: { Origin: origin, "x-real-ip": address },
  });
}

async function database() {
  const env = JSON.parse(
    await readFile("/private/tmp/food-map-product-test-env.json", "utf8"),
  );
  return new PrismaClient({ datasourceUrl: env.DATABASE_URL });
}

test("화면에서 가입하면 바로 로그인되고, 관리자 표시 없이 내 지도가 열린다", async ({
  page,
}) => {
  const username = unique();
  await page.goto("/login");
  await page.getByRole("link", { name: "처음이에요 · 회원가입" }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await page.getByLabel("아이디").fill(username);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.getByLabel("비밀번호 확인", { exact: true }).fill(password);
  await page.getByRole("button", { name: "가입하기" }).click();
  await expect(page.locator("#signup-form-error")).toContainText("동의");
  await page
    .getByLabel("서비스 이용 안내와 데이터 처리 안내에 동의해요")
    .check();
  await page.getByRole("button", { name: "가입하기" }).click();
  await expect(page).toHaveURL(/\/map/);
  await page.getByRole("button", { name: /계정 메뉴/ }).click();
  await expect(page.getByRole("button", { name: "로그아웃" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "서비스와 관리자 화면 전환" }),
  ).toHaveCount(0);
  const db = await database();
  try {
    const user = await db.user.findUnique({ where: { username } });
    expect(user?.role).toBe("USER");
  } finally {
    await db.$disconnect();
  }
});

test("비밀번호 칸: 처음 누르면 조건이 보이고, 확인은 다 입력하면 바로 일치 여부가 보이며, 보기 버튼으로 글자를 확인한다", async ({
  page,
}) => {
  await page.goto("/signup");
  const input = page.getByLabel("비밀번호", { exact: true });
  const confirm = page.getByLabel("비밀번호 확인", { exact: true });
  // 누르기 전에는 안내가 없고, 누르자마자 길이 조건이 보인다.
  await expect(page.getByText("12자 이상 입력해주세요")).toHaveCount(0);
  await input.focus();
  await expect(
    page.getByText("12자 이상 입력해주세요", { exact: true }),
  ).toBeVisible();
  await input.fill("short");
  await expect(
    page.getByText("12자 이상 입력해주세요 · 지금 5자"),
  ).toBeVisible();
  await input.fill(password);
  await expect(page.getByText(/사용할 수 있는 길이예요/)).toBeVisible();
  // 확인 칸: 다 입력하기 전에는 조용하고, 길이가 차면 바로 알려 준다.
  await confirm.fill(password.slice(0, 6));
  await expect(page.getByText(/비밀번호가 일치/)).toHaveCount(0);
  await confirm.fill(`${password.slice(0, -1)}X`);
  await expect(page.getByText("비밀번호가 일치하지 않아요")).toBeVisible();
  await expect(confirm).toHaveAttribute("aria-invalid", "true");
  await confirm.fill(password);
  await expect(page.getByText("비밀번호가 일치해요")).toBeVisible();
  await expect(confirm).not.toHaveAttribute("aria-invalid", "true");
  // 보기 버튼: 글자가 보이고, 다시 누르면 숨긴다. 칸의 포커스는 그대로다.
  await input.focus();
  await expect(input).toHaveAttribute("type", "password");
  await page
    .getByRole("button", { name: "비밀번호 보기", exact: true })
    .click();
  await expect(input).toHaveAttribute("type", "text");
  await expect(input).toBeFocused();
  await expect(confirm).toHaveAttribute("type", "password");
  await page
    .getByRole("button", { name: "비밀번호 숨기기", exact: true })
    .click();
  await expect(input).toHaveAttribute("type", "password");
});

test("가입 API: 다른 출처·중복 아이디·잘못된 입력을 막고, 관리자를 만들 수 없다", async ({
  request,
}) => {
  const username = unique();
  const address = `10.1.0.${Math.floor(Math.random() * 200) + 1}`;
  expect(
    (
      await request.post("/api/auth/signup", {
        data: {
          username,
          password,
          passwordConfirmation: password,
          acceptTerms: true,
        },
        headers: { Origin: "https://evil.example", "x-real-ip": address },
      })
    ).status(),
  ).toBe(403);
  expect(
    (await signup(request, username, address, { acceptTerms: false })).status(),
  ).toBe(400);
  // 요청 본문의 role은 무시된다.
  const created = await signup(request, username, address, {
    role: "OPERATOR",
  });
  expect(created.status(), await created.text()).toBe(201);
  expect(
    (await signup(request, username.toUpperCase(), address)).status(),
  ).toBe(409);
  // 관리자가 이미 있으므로 최초 설정은 닫혀 있다.
  expect((await request.get("/setup")).status()).toBe(404);
  const db = await database();
  try {
    expect((await db.user.findUnique({ where: { username } }))?.role).toBe(
      "USER",
    );
  } finally {
    await db.$disconnect();
  }
});

test("같은 주소에서 15분에 5번을 넘게 가입하면 429", async ({ request }) => {
  const address = `10.2.0.${Math.floor(Math.random() * 200) + 1}`;
  const statuses: number[] = [];
  for (let i = 0; i < 6; i++)
    statuses.push((await signup(request, unique(), address)).status());
  expect(statuses.slice(0, 5)).toEqual([201, 201, 201, 201, 201]);
  expect(statuses[5]).toBe(429);
});
