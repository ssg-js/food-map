import "dotenv/config";
import { spawnSync } from "node:child_process";

// 통합 테스트는 로컬 PostgreSQL의 분리된 스키마에서만 실행한다. 개발 데이터(public 스키마)는 건드리지 않는다.
let base = new URL(process.env.DATABASE_URL);
if (base.protocol === "prisma+postgres:")
  base = new URL(
    JSON.parse(
      Buffer.from(base.searchParams.get("api_key"), "base64url").toString(),
    ).databaseUrl,
  );
if (!["localhost", "127.0.0.1"].includes(base.hostname))
  throw new Error("Integration tests require local database");

function schemaUrl(prefix) {
  const url = new URL(base);
  url.searchParams.set("schema", `${prefix}_${Date.now()}`);
  return url;
}
function run(args, env) {
  const r = spawnSync(process.execPath, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  return r.status ?? 1;
}
function pooled(url) {
  const copy = new URL(url);
  copy.searchParams.set("pgbouncer", "true");
  copy.searchParams.set("connection_limit", "1");
  return copy.toString();
}

let failed = 0;

// 1. 마이그레이션 이력과 기존 월 예산(GoogleSearchBudget) 경로. 테스트가 스키마를 직접 만들고 지운다.
failed ||= run(
  ["--import", "tsx", "--test", "tests/integration/search-budget.test.ts"],
  { TEST_DATABASE_URL: pooled(schemaUrl("quota_test")) },
);

// 2. 외부 API 사용량 정책. 최신 마이그레이션을 적용한 새 스키마에서 실행하고, 테스트가 끝나면 스키마를 지운다.
const usage = schemaUrl("usage_test");
const migrated = run(
  ["node_modules/prisma/build/index.js", "migrate", "deploy"],
  { DATABASE_URL: usage.toString() },
);
failed ||= migrated;
if (migrated === 0)
  failed ||= run(
    ["--import", "tsx", "--test", "tests/integration/api-usage.test.ts"],
    { USAGE_TEST_DATABASE_URL: pooled(usage) },
  );

process.exitCode = failed;
