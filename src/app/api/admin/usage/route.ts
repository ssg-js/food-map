import { prisma } from "@/shared/lib/prisma";
import { isAdmin, privateHeaders } from "@/shared/lib/admin-access";
import { externalMode } from "@/shared/lib/google-places/provider";
import {
  readUsageLimits,
  usageStatus,
} from "@/shared/lib/google-places/usage-policy";

const TOTAL = "ALL";
const FAILED_SUFFIX = "_FAILED";

export async function GET() {
  if (!(await isAdmin()))
    return Response.json(
      { message: "관리자 로그인이 필요해요." },
      { status: 401, headers: privateHeaders },
    );
  try {
    const [clock] = await prisma.$queryRaw<
      { month: string; day: string }[]
    >`SELECT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles','YYYY-MM') AS month,to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles','YYYY-MM-DD') AS day`;
    const mode = externalMode();
    const [usage, snapshot] = await Promise.all([
      prisma.apiUsage.findMany({
        where: { mode, scope: "global", period: { startsWith: clock.month } },
      }),
      prisma.googleMonitoringSnapshot.findUnique({
        where: { id: "google-maps" },
      }),
    ]);
    const config = readUsageLimits(process.env, mode);
    const limits = config.ok ? config.limits : null;
    const count = (api: string, period: string) =>
      usage.find((r) => r.api === api && r.period === period)?.count ?? 0;
    const used = count(TOTAL, clock.month),
      dailyUsed = count(TOTAL, clock.day);
    const limit = limits?.global.month ?? 0,
      dailyLimit = limits?.global.day ?? 0;
    const enabled =
      mode === "mock" ||
      (process.env.GOOGLE_PLACES_ENABLED === "true" &&
        !!process.env.GOOGLE_PLACES_API_KEY);
    const projectId = process.env.GOOGLE_CLOUD_PROJECT;
    return Response.json(
      {
        mode,
        month: clock.month,
        day: clock.day,
        budget: limits ? { used, limit, dailyLimit } : null,
        userLimits: limits?.user ?? null,
        warnRatio: limits?.warnRatio ?? null,
        configErrors: config.ok ? [] : config.errors,
        daily: usage
          .filter((r) => r.api === TOTAL && r.period.length === 10)
          .map((r) => ({ day: r.period, used: r.count }))
          .sort((a, b) => a.day.localeCompare(b.day)),
        dailyUsed,
        monthlyRemaining: Math.max(0, limit - used),
        dailyRemaining: Math.max(0, dailyLimit - dailyUsed),
        personalUsage: usage.filter(
          (r) => r.period === clock.month && !r.api.endsWith(FAILED_SUFFIX),
        ),
        failures: usage
          .filter((r) => r.period === clock.month && r.api.endsWith(FAILED_SUFFIX))
          .map((r) => ({
            api: r.api.slice(0, -FAILED_SUFFIX.length),
            count: r.count,
          })),
        status: usageStatus(
          { day: dailyUsed, month: used },
          config,
          enabled,
        ),
        monitoringConfigured:
          mode === "live" &&
          !!projectId &&
          process.env.GOOGLE_MONITORING_ENABLED === "true",
        snapshot:
          snapshot?.projectId === projectId && snapshot?.month === clock.month
            ? snapshot
            : null,
        browserMapEnabled:
          mode === "live" && process.env.GOOGLE_MAPS_BROWSER_ENABLED === "true",
        fetchedAt: new Date().toISOString(),
      },
      { headers: privateHeaders },
    );
  } catch {
    return Response.json(
      { message: "사용량을 확인할 수 없어 조회를 중단했어요." },
      { status: 503, headers: privateHeaders },
    );
  }
}
