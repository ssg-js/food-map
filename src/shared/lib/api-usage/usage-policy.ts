/**
 * 외부 API(공공데이터 상가정보) 사용량 정책.
 * DB나 네트워크에 의존하지 않는 순수 함수만 둔다. 예약·집계는 personal-budget.ts가 담당한다.
 */
export type ExternalApiMode = "mock" | "live";
export type UsageWindow = "day" | "month";
export type UsageScope = "global" | "user";

export interface WindowLimits {
  day: number;
  month: number;
}

export interface UsageLimits {
  /** 서비스 전체가 쓸 수 있는 요청 수 */
  global: WindowLimits;
  /** 계정 하나가 쓸 수 있는 요청 수 */
  user: WindowLimits;
  /** 이 비율 이상 사용하면 경고한다. 0보다 크고 1 이하 */
  warnRatio: number;
}

export interface UsageCounts {
  global: WindowLimits;
  user: WindowLimits;
}

export interface UsageBreach {
  scope: UsageScope;
  window: UsageWindow;
  used: number;
  limit: number;
}

export type UsageDecision =
  | { allowed: true; warnings: UsageBreach[] }
  | { allowed: false; exceeded: UsageBreach };

export interface LimitConfigError {
  name: string;
  message: string;
}

export type LimitConfigResult =
  | { ok: true; limits: UsageLimits }
  | { ok: false; errors: LimitConfigError[] };

export type UsageStatus =
  | "DISABLED"
  | "UNCONFIGURED"
  | "ACTIVE"
  | "WARNING"
  | "BLOCKED";

export const DEFAULT_GLOBAL_DAILY_LIMIT = 100;
export const DEFAULT_GLOBAL_MONTHLY_LIMIT = 1000;
export const DEFAULT_WARN_RATIO = 0.8;
type Env = Record<string, string | undefined>;

function positiveInteger(
  env: Env,
  name: string,
  fallback: number,
  errors: LimitConfigError[],
): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    errors.push({ name, message: `${name}은 1 이상의 정수여야 해요.` });
    return fallback;
  }
  return value;
}

/** 환경 변수에서 한도를 읽는다. 잘못된 설정은 요청을 막도록 오류로 돌려준다. */
export function readUsageLimits(env: Env): LimitConfigResult {
  const errors: LimitConfigError[] = [];
  const globalDay = positiveInteger(
    env,
    "API_DAILY_LIMIT",
    DEFAULT_GLOBAL_DAILY_LIMIT,
    errors,
  );
  const globalMonth = positiveInteger(
    env,
    "API_MONTHLY_LIMIT",
    DEFAULT_GLOBAL_MONTHLY_LIMIT,
    errors,
  );
  const userDay = positiveInteger(
    env,
    "API_USER_DAILY_LIMIT",
    globalDay,
    errors,
  );
  const userMonth = positiveInteger(
    env,
    "API_USER_MONTHLY_LIMIT",
    globalMonth,
    errors,
  );

  let warnRatio = DEFAULT_WARN_RATIO;
  const rawRatio = env.API_USAGE_WARN_RATIO;
  if (rawRatio !== undefined && rawRatio.trim() !== "") {
    const ratio = Number(rawRatio);
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 1)
      errors.push({
        name: "API_USAGE_WARN_RATIO",
        message: "API_USAGE_WARN_RATIO는 0보다 크고 1 이하인 숫자여야 해요.",
      });
    else warnRatio = ratio;
  }

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    limits: {
      global: { day: globalDay, month: globalMonth },
      user: { day: userDay, month: userMonth },
      warnRatio,
    },
  };
}

const CHECK_ORDER: readonly { scope: UsageScope; window: UsageWindow }[] = [
  { scope: "user", window: "day" },
  { scope: "user", window: "month" },
  { scope: "global", window: "day" },
  { scope: "global", window: "month" },
];

/**
 * 요청 하나를 더 보내도 되는지 판단한다.
 * 모든 한도에서 used < limit이면 허용하고, 허용 후 사용률이 warnRatio 이상인 한도는 경고로 돌려준다.
 */
export function evaluateUsage(
  counts: UsageCounts,
  limits: UsageLimits,
): UsageDecision {
  const warnings: UsageBreach[] = [];
  for (const { scope, window } of CHECK_ORDER) {
    const used = counts[scope][window];
    const limit = limits[scope][window];
    if (used >= limit)
      return { allowed: false, exceeded: { scope, window, used, limit } };
    if ((used + 1) / limit >= limits.warnRatio)
      warnings.push({ scope, window, used: used + 1, limit });
  }
  return { allowed: true, warnings };
}

/** 관리자 화면에 보여줄 서비스 전체 상태 */
export function usageStatus(
  global: WindowLimits,
  config: LimitConfigResult,
  enabled: boolean,
): UsageStatus {
  if (!enabled) return "DISABLED";
  if (!config.ok) return "UNCONFIGURED";
  const { limits } = config;
  if (global.day >= limits.global.day || global.month >= limits.global.month)
    return "BLOCKED";
  if (
    global.day / limits.global.day >= limits.warnRatio ||
    global.month / limits.global.month >= limits.warnRatio
  )
    return "WARNING";
  return "ACTIVE";
}

/** 사용량 집계 행의 ID. mode·API·범위·기간을 조합한다. */
export function usageId(
  mode: ExternalApiMode,
  api: string,
  scope: string,
  period: string,
): string {
  return `${mode}:${api}:${scope}:${period}`;
}
