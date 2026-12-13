import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../prisma";
import { externalMode } from "../public-data/provider";
import { SearchBlockedError } from "./search-budget";
import {
  evaluateUsage,
  readUsageLimits,
  usageId,
  type UsageBreach,
  type UsageCounts,
} from "./usage-policy";

/** 한도를 차지하는 외부 API 종류 */
/** 한도를 차지하는 외부 API 종류(공공데이터 상가정보: 사각형 검색, 단일 가게, 건물 단위) */
export type ExternalApi = "SEARCH" | "DETAILS" | "BUILDING";
/** 모든 외부 API가 함께 쓰는 한도 */
const TOTAL = "ALL";
const TRANSACTION_OPTIONS = { maxWait: 5000, timeout: 10000 } as const;

interface BillingClock {
  month: string;
  day: string;
  nextDay: Date;
  nextMonth: Date;
}

/** Google 청구 기준인 미국 태평양 시간으로 오늘과 이번 달, 다음 갱신 시각을 DB 시계로 구한다. */
async function readClock(tx: Prisma.TransactionClient | PrismaClient): Promise<BillingClock> {
  const [clock] = await tx.$queryRaw<BillingClock[]>`
    SELECT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles', 'YYYY-MM') AS month,
      to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles', 'YYYY-MM-DD') AS day,
      (date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles') + interval '1 day') AT TIME ZONE 'America/Los_Angeles' AS "nextDay",
      (date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles') + interval '1 month') AT TIME ZONE 'America/Los_Angeles' AS "nextMonth"`;
  if (!clock) throw new Error("No database clock");
  return clock;
}

function logUsage(event: string, detail: Record<string, unknown>) {
  // 서버 로그로 모니터링한다. 검색어·장소명·계정 정보는 남기지 않는다.
  console.warn(JSON.stringify({ event, ...detail }));
}

/**
 * 외부 API를 호출하기 전에 사용량을 예약한다.
 * 전체·사용자별 일/월 한도를 하나의 트랜잭션에서 확인하고, 하나라도 넘으면 아무것도 기록하지 않고 막는다.
 * 예약은 호출 전에 확정되며 실패한 호출도 환불하지 않는다(보수적 집계).
 */
export async function reservePersonalRequest(
  ownerId: string,
  api: ExternalApi,
  db: PrismaClient = prisma,
  env: Record<string, string | undefined> = process.env,
): Promise<void> {
  const mode = externalMode();
  const config = readUsageLimits(env, mode);
  if (!config.ok) {
    logUsage("api_usage_unconfigured", {
      mode,
      settings: config.errors.map((e) => e.name),
    });
    throw new SearchBlockedError(
      "SEARCH_BUDGET_UNCONFIGURED",
      "사용량 한도 설정을 확인해주세요.",
    );
  }
  const { limits } = config;
  let warnings: UsageBreach[] = [];
  try {
    await db.$transaction(async (tx) => {
      // 예약 트랜잭션을 모든 서버 프로세스에서 직렬화한다.
      await tx.$queryRaw`SELECT true AS locked FROM pg_advisory_xact_lock(713260092::bigint)`;
      const clock = await readClock(tx);
      const scopes = { global: "global", user: `user:${ownerId}` } as const;
      const ids = {
        globalDay: usageId(mode, TOTAL, scopes.global, clock.day),
        globalMonth: usageId(mode, TOTAL, scopes.global, clock.month),
        userDay: usageId(mode, TOTAL, scopes.user, clock.day),
        userMonth: usageId(mode, TOTAL, scopes.user, clock.month),
      };
      const rows = await tx.apiUsage.findMany({
        where: { id: { in: Object.values(ids) } },
      });
      const count = (id: string) => {
        const value = rows.find((row) => row.id === id)?.count ?? 0;
        // 음수나 비정상 값은 집계가 깨진 것이므로 요청을 막는다.
        if (!Number.isSafeInteger(value) || value < 0)
          throw new SearchBlockedError(
            "SEARCH_BUDGET_UNCONFIGURED",
            "사용량 집계를 확인해주세요.",
          );
        return value;
      };
      const counts: UsageCounts = {
        global: { day: count(ids.globalDay), month: count(ids.globalMonth) },
        user: { day: count(ids.userDay), month: count(ids.userMonth) },
      };
      const decision = evaluateUsage(counts, limits);
      if (!decision.allowed) {
        const { exceeded } = decision;
        logUsage("api_usage_blocked", { mode, api, ...exceeded });
        throw new SearchBlockedError(
          "SEARCH_LIMIT_REACHED",
          exceeded.scope === "user"
            ? "내 계정의 조회 한도에 도달했어요. 한도가 갱신된 뒤 다시 이용해주세요."
            : "서비스의 조회 한도에 도달했어요. 한도가 갱신된 뒤 다시 이용해주세요.",
          (exceeded.window === "day" ? clock.nextDay : clock.nextMonth).toISOString(),
        );
      }
      warnings = decision.warnings;
      for (const scope of Object.values(scopes))
        for (const period of [clock.day, clock.month])
          for (const name of [TOTAL, api]) {
            const id = usageId(mode, name, scope, period);
            await tx.apiUsage.upsert({
              where: { id },
              create: { id, mode, api: name, scope, period, count: 1 },
              update: { count: { increment: 1 } },
            });
          }
    }, TRANSACTION_OPTIONS);
  } catch (error) {
    if (error instanceof SearchBlockedError) throw error;
    // DB를 확인할 수 없으면 외부 호출을 막는다. 프로세스 메모리 카운터로 대신하지 않는다.
    throw new SearchBlockedError(
      "SEARCH_BUDGET_UNAVAILABLE",
      "사용량을 확인할 수 없어 조회를 중단했어요.",
    );
  }
  for (const warning of warnings) logUsage("api_usage_warning", { mode, api, ...warning });
}

/** 외부 API 호출이 실패한 횟수를 서비스 전체 기준으로 기록한다. 기록 실패는 응답에 영향을 주지 않는다. */
export async function recordExternalFailure(
  api: ExternalApi,
  db: PrismaClient = prisma,
): Promise<void> {
  const mode = externalMode();
  const name = `${api}_FAILED`;
  try {
    const clock = await readClock(db);
    for (const period of [clock.day, clock.month]) {
      const id = usageId(mode, name, "global", period);
      await db.apiUsage.upsert({
        where: { id },
        create: { id, mode, api: name, scope: "global", period, count: 1 },
        update: { count: { increment: 1 } },
      });
    }
    logUsage("api_request_failed", { mode, api });
  } catch {
    // 모니터링 기록 실패로 사용자 응답을 바꾸지 않는다.
  }
}
