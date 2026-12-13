import { test } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { SearchBlockedError } from "../../src/shared/lib/google-places/search-budget";
import {
  recordExternalFailure,
  reservePersonalRequest,
} from "../../src/shared/lib/google-places/personal-budget";

/**
 * 실제 PostgreSQL에서 사용량 예약·차단·동시성·실패 기록을 확인한다.
 * scripts/integration-test-run.mjs가 분리된 스키마에 마이그레이션을 적용한 뒤 USAGE_TEST_DATABASE_URL로 실행한다.
 */
const url = process.env.USAGE_TEST_DATABASE_URL;

const isBlocked = (code: SearchBlockedError["code"]) => (e: unknown) =>
  e instanceof SearchBlockedError && e.code === code;

test(
  "외부 API 사용량: 전체·계정 한도, 동시 요청, 롤백, 실패 기록",
  { skip: !url },
  async () => {
    const target = new URL(url!);
    const schema = target.searchParams.get("schema") ?? "";
    assert.ok(["localhost", "127.0.0.1"].includes(target.hostname));
    assert.match(schema, /^usage_test_[a-z0-9_]+$/);
    const db = new PrismaClient({ datasourceUrl: url });
    const originalMode = process.env.EXTERNAL_API_MODE;
    try {
      process.env.EXTERNAL_API_MODE = "live";
      for (const id of ["alice", "bob"])
        await db.user.create({
          data: { id, name: id, email: `${id}@local.invalid` },
        });
      const [clock] = await db.$queryRaw<{ day: string; month: string }[]>`
        SELECT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles','YYYY-MM-DD') AS day,
          to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles','YYYY-MM') AS month`;
      const count = async (id: string) =>
        (await db.apiUsage.findUnique({ where: { id } }))?.count ?? 0;

      await test("월 예산 행을 따로 만들지 않아도 live 검색이 예약된다", async () => {
        await reservePersonalRequest("alice", "SEARCH", db, {});
        assert.equal(await count(`live:ALL:global:${clock.day}`), 1);
        assert.equal(await count(`live:ALL:global:${clock.month}`), 1);
        assert.equal(await count(`live:SEARCH:user:alice:${clock.day}`), 1);
        assert.equal(await db.googleSearchBudget.count(), 0);
      });

      await test("계정 한도는 그 계정만 막는다", async () => {
        await db.apiUsage.deleteMany();
        const env = { API_DAILY_LIMIT: "10", API_USER_DAILY_LIMIT: "2" };
        await reservePersonalRequest("alice", "SEARCH", db, env);
        await reservePersonalRequest("alice", "SEARCH", db, env);
        await assert.rejects(
          reservePersonalRequest("alice", "DETAILS", db, env),
          isBlocked("SEARCH_LIMIT_REACHED"),
        );
        await reservePersonalRequest("bob", "SEARCH", db, env);
        assert.equal(await count(`live:ALL:user:alice:${clock.day}`), 2);
        assert.equal(await count(`live:ALL:global:${clock.day}`), 3);
        assert.equal(await count(`live:DETAILS:user:alice:${clock.day}`), 0);
      });

      await test("차단된 요청은 어떤 집계도 남기지 않는다", async () => {
        const before = await db.apiUsage.findMany({ orderBy: { id: "asc" } });
        await assert.rejects(
          reservePersonalRequest("alice", "SEARCH", db, {
            API_DAILY_LIMIT: "10",
            API_USER_DAILY_LIMIT: "2",
          }),
        );
        assert.deepEqual(
          await db.apiUsage.findMany({ orderBy: { id: "asc" } }),
          before,
        );
      });

      await test("동시 요청이 몰려도 전체 한도를 넘지 않는다", async () => {
        await db.apiUsage.deleteMany();
        const env = { API_DAILY_LIMIT: "3" };
        const results = await Promise.allSettled(
          Array.from({ length: 10 }, (_, i) =>
            reservePersonalRequest(i % 2 ? "alice" : "bob", "SEARCH", db, env),
          ),
        );
        assert.equal(results.filter((r) => r.status === "fulfilled").length, 3);
        assert.equal(await count(`live:ALL:global:${clock.day}`), 3);
      });

      await test("잘못된 설정과 깨진 집계는 외부 호출 전에 막는다", async () => {
        await assert.rejects(
          reservePersonalRequest("alice", "SEARCH", db, {
            API_DAILY_LIMIT: "0",
          }),
          isBlocked("SEARCH_BUDGET_UNCONFIGURED"),
        );
        await assert.rejects(
          reservePersonalRequest("alice", "SEARCH", db, {
            API_MONTHLY_LIMIT: "9000",
          }),
          isBlocked("SEARCH_BUDGET_UNCONFIGURED"),
        );
        await db.apiUsage.update({
          where: { id: `live:ALL:global:${clock.day}` },
          data: { count: -1 },
        });
        await assert.rejects(
          reservePersonalRequest("alice", "SEARCH", db, {}),
          isBlocked("SEARCH_BUDGET_UNCONFIGURED"),
        );
      });

      await test("외부 호출 실패는 일·월 실패 횟수로 기록된다", async () => {
        await db.apiUsage.deleteMany();
        await recordExternalFailure("DETAILS", db);
        await recordExternalFailure("DETAILS", db);
        assert.equal(await count(`live:DETAILS_FAILED:global:${clock.day}`), 2);
        assert.equal(
          await count(`live:DETAILS_FAILED:global:${clock.month}`),
          2,
        );
      });
    } finally {
      if (originalMode === undefined) delete process.env.EXTERNAL_API_MODE;
      else process.env.EXTERNAL_API_MODE = originalMode;
      await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await db.$disconnect();
    }
  },
);
