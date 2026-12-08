import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateUsage,
  readUsageLimits,
  usageId,
  usageStatus,
  type UsageLimits,
} from "../../src/shared/lib/google-places/usage-policy";
import { handlePlaceSearch } from "../../src/shared/lib/google-places/search-handler";
import { SearchBlockedError } from "../../src/shared/lib/google-places/search-budget";
import { inspectDeployment } from "../../src/shared/config/deployment";

const limits: UsageLimits = {
  global: { day: 10, month: 100 },
  user: { day: 5, month: 50 },
  warnRatio: 0.8,
};
const zero = { global: { day: 0, month: 0 }, user: { day: 0, month: 0 } };

test("한도 설정이 없으면 기본값을 쓰고 계정별 한도는 전체 한도를 따른다", () => {
  const result = readUsageLimits({}, "mock");
  assert.deepEqual(result, {
    ok: true,
    limits: {
      global: { day: 100, month: 1000 },
      user: { day: 100, month: 1000 },
      warnRatio: 0.8,
    },
  });
  const custom = readUsageLimits(
    {
      API_DAILY_LIMIT: "300",
      API_MONTHLY_LIMIT: "3000",
      API_USER_DAILY_LIMIT: "30",
      API_USER_MONTHLY_LIMIT: "300",
      API_USAGE_WARN_RATIO: "0.5",
    },
    "live",
  );
  assert.ok(custom.ok);
  assert.deepEqual(custom.limits, {
    global: { day: 300, month: 3000 },
    user: { day: 30, month: 300 },
    warnRatio: 0.5,
  });
});

test("live 모드에서도 일 한도는 100회로 고정되지 않는다", () => {
  const result = readUsageLimits({ API_DAILY_LIMIT: "500" }, "live");
  assert.ok(result.ok);
  assert.equal(result.limits.global.day, 500);
});

test("잘못된 한도 설정은 이름과 함께 오류로 돌려준다", () => {
  for (const [name, value] of [
    ["API_DAILY_LIMIT", "0"],
    ["API_MONTHLY_LIMIT", "-1"],
    ["API_USER_DAILY_LIMIT", "1.5"],
    ["API_USER_MONTHLY_LIMIT", "many"],
    ["API_USAGE_WARN_RATIO", "1.2"],
    ["API_USAGE_WARN_RATIO", "0"],
  ]) {
    const result = readUsageLimits({ [name]: value }, "mock");
    assert.equal(result.ok, false, `${name}=${value}`);
    if (!result.ok) assert.deepEqual(result.errors.map((e) => e.name), [name]);
  }
});

test("live 월 한도가 4500회를 넘으면 유료 사용을 명시해야 한다", () => {
  assert.equal(readUsageLimits({ API_MONTHLY_LIMIT: "10000" }, "mock").ok, true);
  assert.equal(readUsageLimits({ API_MONTHLY_LIMIT: "10000" }, "live").ok, false);
  assert.equal(
    readUsageLimits(
      { API_MONTHLY_LIMIT: "10000", API_ALLOW_PAID_USAGE: "true" },
      "live",
    ).ok,
    true,
  );
});

test("모든 한도 아래면 허용하고, 경고 비율을 넘는 한도를 알려준다", () => {
  assert.deepEqual(evaluateUsage(zero, limits), { allowed: true, warnings: [] });
  const decision = evaluateUsage(
    { global: { day: 7, month: 10 }, user: { day: 3, month: 10 } },
    limits,
  );
  assert.deepEqual(decision, {
    allowed: true,
    warnings: [
      { scope: "user", window: "day", used: 4, limit: 5 },
      { scope: "global", window: "day", used: 8, limit: 10 },
    ],
  });
});

test("한도에 도달하면 막고, 계정 한도를 전체 한도보다 먼저 알려준다", () => {
  assert.deepEqual(
    evaluateUsage({ global: { day: 10, month: 10 }, user: { day: 5, month: 5 } }, limits),
    {
      allowed: false,
      exceeded: { scope: "user", window: "day", used: 5, limit: 5 },
    },
  );
  assert.deepEqual(
    evaluateUsage({ global: { day: 1, month: 100 }, user: { day: 1, month: 1 } }, limits),
    {
      allowed: false,
      exceeded: { scope: "global", window: "month", used: 100, limit: 100 },
    },
  );
});

test("관리자 상태는 비활성·설정 오류·차단·경고·정상을 구분한다", () => {
  const config = { ok: true as const, limits };
  assert.equal(usageStatus({ day: 0, month: 0 }, config, false), "DISABLED");
  assert.equal(
    usageStatus({ day: 0, month: 0 }, { ok: false, errors: [] }, true),
    "UNCONFIGURED",
  );
  assert.equal(usageStatus({ day: 10, month: 10 }, config, true), "BLOCKED");
  assert.equal(usageStatus({ day: 8, month: 10 }, config, true), "WARNING");
  assert.equal(usageStatus({ day: 1, month: 79 }, config, true), "ACTIVE");
});

test("집계 ID는 mode·API·범위·기간 순서다", () => {
  assert.equal(usageId("live", "ALL", "user:u1", "2026-12-08"), "live:ALL:user:u1:2026-12-08");
});

test("배포 설정 검사와 사용량 정책이 같은 한도 설정을 같은 결과로 판단한다", () => {
  const base = {
    DEPLOYMENT_ENV: "local",
    EXTERNAL_API_MODE: "live",
    GOOGLE_PLACES_ENABLED: "true",
    GOOGLE_PLACES_API_KEY: "fixture-server-key",
    GOOGLE_MAPS_BROWSER_ENABLED: "true",
    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: "fixture-browser-key",
  };
  const samples: Record<string, string>[] = [
    {},
    { API_DAILY_LIMIT: "500" },
    { API_DAILY_LIMIT: "0" },
    { API_USER_MONTHLY_LIMIT: "abc" },
    { API_USAGE_WARN_RATIO: "2" },
    { API_MONTHLY_LIMIT: "9000" },
    { API_MONTHLY_LIMIT: "9000", API_ALLOW_PAID_USAGE: "true" },
  ];
  const usageNames = new Set([
    "API_DAILY_LIMIT",
    "API_MONTHLY_LIMIT",
    "API_USER_DAILY_LIMIT",
    "API_USER_MONTHLY_LIMIT",
    "API_USAGE_WARN_RATIO",
  ]);
  for (const sample of samples) {
    const env = { ...base, ...sample };
    const policy = readUsageLimits(env, "live");
    const deployment = inspectDeployment(env, true)
      .filter((issue) => issue.severity === "error" && usageNames.has(issue.id))
      .map((issue) => issue.id)
      .sort();
    assert.deepEqual(
      deployment,
      policy.ok ? [] : policy.errors.map((e) => e.name).sort(),
      JSON.stringify(sample),
    );
  }
});

const bounds = { south: 37, west: 126, north: 38, east: 128 };
const searchRequest = () =>
  new Request(
    `http://localhost/api/places/search?${new URLSearchParams({ q: "성수", bounds: JSON.stringify(bounds) })}`,
  );

test("외부 검색이 실패하면 실패 횟수를 한 번 기록하고, 성공·차단은 기록하지 않는다", async () => {
  const cases: {
    name: string;
    reserve: () => Promise<void>;
    fetcher: typeof fetch;
    failures: number;
  }[] = [
    {
      name: "provider 500",
      reserve: async () => {},
      fetcher: async () => new Response("", { status: 500 }),
      failures: 1,
    },
    {
      name: "provider 429",
      reserve: async () => {},
      fetcher: async () => new Response("", { status: 429 }),
      failures: 1,
    },
    {
      name: "network error",
      reserve: async () => {},
      fetcher: async () => {
        throw new TypeError("fetch failed");
      },
      failures: 1,
    },
    {
      name: "blocked by limit",
      reserve: async () => {
        throw new SearchBlockedError("SEARCH_LIMIT_REACHED", "차단");
      },
      fetcher: async () => Response.json({ places: [] }),
      failures: 0,
    },
    {
      name: "success",
      reserve: async () => {},
      fetcher: async () => Response.json({ places: [] }),
      failures: 0,
    },
  ];
  for (const c of cases) {
    let failures = 0;
    await handlePlaceSearch(searchRequest(), {
      enabled: true,
      apiKey: "test",
      reserve: c.reserve,
      fetcher: c.fetcher,
      onFailure: async () => {
        failures++;
      },
    });
    assert.equal(failures, c.failures, c.name);
  }
});
