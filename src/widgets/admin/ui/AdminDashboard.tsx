"use client";
import { notifySessionChanged } from "@/shared/lib/session-change";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminPasskeyList } from "@/features/admin-passkeys";
type Usage = {
  mode: "mock" | "live";
  personalUsage: { api: string; count: number; mode: string }[];
  month: string;
  day: string;
  status: string;
  budget: null | { used: number; limit: number; dailyLimit: number };
  userLimits: null | { day: number; month: number };
  warnRatio: number | null;
  configErrors: { name: string; message: string }[];
  failures: { api: string; count: number }[];
  daily: { day: string; used: number }[];
  dailyUsed: number;
  monthlyRemaining: number;
  dailyRemaining: number;
  browserMapEnabled: boolean;
  fetchedAt: string;
  stores: {
    coverage: {
      sidoCode: string;
      sidoName: string;
      storeCount: number;
      sourceMonth: string;
      importedAt: string;
    }[];
    inactive: number;
  };
};

/** 202609 → 2026.09 */
const monthLabel = (month: string) => `${month.slice(0, 4)}.${month.slice(4)}`;
export function AdminDashboard() {
  const [data, setData] = useState<Usage | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  async function load() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/admin/usage", { cache: "no-store" });
      // 세션이 끝났거나 권한이 없어졌으면 404 화면, 기기 확인이 만료됐으면(403) 확인 화면으로 서버가 보낸다.
      if (r.status === 401 || r.status === 403 || r.status === 404) {
        router.refresh();
        return;
      }
      const body = await r.json();
      if (!r.ok) throw new Error(body.message);
      setData(body);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "사용량을 불러오지 못했습니다.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    fetch("/api/admin/usage", { cache: "no-store" })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.message);
        if (active) setData(body);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  const limit = data?.budget?.limit ?? 0,
    used = data?.budget?.used ?? 0;
  const percent = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const states: Record<string, string> = {
    LIMITS_DISABLED: "개발 중 · 검색 한도 해제",
    ACTIVE:
      data?.mode === "mock" ? "모의 조회 한도 보호 중" : "검색 한도 보호 중",
    WARNING: "한도 경고 · 사용량이 많아요",
    BLOCKED: "검색 한도 도달 · 차단 중",
    UNCONFIGURED: "한도 설정 확인 필요 · 차단 중",
    DISABLED: "검색 비활성",
  };
  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a href="/map" className="admin-brand">
          맛집지도 <small>Admin</small>
        </a>
        <nav aria-label="관리자 메뉴">
          <a href="/admin/api-usage" aria-current="page">
            API 사용량
          </a>
          <a href="/saved">맛집 관리</a>
          <a href="/categories">카테고리 관리</a>
        </nav>
        <a href="/map">서비스로 이동 ↗</a>
      </aside>
      <main className="admin-main">
        {" "}
        {data && (
          <section style={{ padding: 16 }}>
            <strong>
              {data.mode === "mock"
                ? "모의 API · 유료 호출 없음"
                : "실제 API · 한도 보호"}
            </strong>
            {data.personalUsage?.map((row) => (
              <p key={row.api}>
                {row.api}: {row.count}회 ({row.mode})
              </p>
            ))}
          </section>
        )}
        <header className="admin-heading">
          <div>
            <p className="eyebrow">비용 관리</p>
            <h1>API 사용량</h1>
            <p>검색 비용을 안전하게 관리해요.</p>
          </div>
          <div className="admin-actions">
            <button
              className="button button-primary"
              onClick={() => void load()}
              disabled={busy}
            >
              새로고침
            </button>
            <button
              className="button button-secondary"
              onClick={async () => {
                const r = await fetch("/api/auth/logout", { method: "POST" });
                if (!r.ok) {
                  setError("로그아웃하지 못했어요.");
                  return;
                }
                notifySessionChanged();
                window.location.replace("/login");
              }}
            >
              로그아웃
            </button>
          </div>
        </header>
        {error && (
          <p className="feedback feedback-error" role="alert">
            {error}
          </p>
        )}
        {!data && !error && <p role="status">사용량을 불러오고 있어요.</p>}
        {data && (
          <>
            <p className="admin-period">
              {data.month} · 한국 시간 · 조회{" "}
              {new Date(data.fetchedAt).toLocaleString("ko-KR")}
              {error ? " · 마지막 성공 조회값" : ""}
            </p>
            <section
              className={`admin-protection ${data.status !== "ACTIVE" && data.status !== "WARNING" ? "is-blocked" : ""}`}
            >
              <h2>{states[data.status] ?? "상태 확인 필요"}</h2>
              <p>
                {data.status === "LIMITS_DISABLED"
                  ? "개발용 한도 차단은 해제되어 있어요. 외부 호출 수는 계속 집계합니다."
                  : "서버에서 허용한 요청만 공공데이터포털로 보내요. 실패한 요청도 보수적으로 사용량에 포함해요."}
              </p>
              {data.status === "WARNING" && data.warnRatio !== null && (
                <p>
                  오늘 또는 이번 달 사용량이 한도의{" "}
                  {Math.round(data.warnRatio * 100)}%를 넘었어요.
                </p>
              )}
              {data.configErrors.map((issue) => (
                <p key={issue.name}>{issue.message}</p>
              ))}
              {data.userLimits && (
                <p>
                  계정별 한도: 하루 {data.userLimits.day.toLocaleString()}회 ·
                  한 달 {data.userLimits.month.toLocaleString()}회
                </p>
              )}
              {data.failures.length > 0 && (
                <p>
                  이번 달 외부 API 실패:{" "}
                  {data.failures
                    .map((f) => `${f.api} ${f.count}회`)
                    .join(" · ")}
                </p>
              )}
            </section>
            <div className="admin-stats">
              <section>
                <h2>이번 달 사용</h2>
                <strong>{data.budget ? used.toLocaleString() : "—"}</strong>
                <span> / {limit.toLocaleString()}회</span>
              </section>
              <section>
                <h2>남은 월 허용 요청</h2>
                <strong>
                  {data.status === "LIMITS_DISABLED"
                    ? "제한 해제"
                    : data.budget
                      ? data.monthlyRemaining.toLocaleString()
                      : "—"}
                </strong>
                <span>회</span>
              </section>
              <section>
                <h2>오늘 사용</h2>
                <strong>{data.dailyUsed}</strong>
                <span> / {data.budget?.dailyLimit ?? "—"}회</span>
                <p>오늘 남은 요청 {data.dailyRemaining}회</p>
              </section>
            </div>
            <div className="admin-columns">
              <div>
                <section className="admin-card">
                  <h2>이번 달 사용량</h2>
                  <progress
                    aria-label="월 검색 한도 사용량"
                    max={100}
                    value={percent}
                  />
                  <p>
                    {data.budget
                      ? `${percent.toFixed(1)}% 사용 중`
                      : "사용량 설정 전에는 검색이 차단됩니다."}
                  </p>
                </section>
                <section className="admin-card">
                  <h2>일별 허용 요청 수</h2>
                  <p>요청 수(회) · 날짜(한국 시간)</p>
                  {data.daily.length ? (
                    <div
                      className="admin-chart"
                      role="img"
                      aria-label={data.daily
                        .map((d) => `${d.day}: ${d.used}회`)
                        .join(", ")}
                    >
                      {data.daily.map((d) => (
                        <div className="admin-bar-column" key={d.day}>
                          <span>{d.used}</span>
                          <div
                            style={{
                              height: `${Math.max(2, (d.used / Math.max(1, ...data.daily.map((x) => x.used))) * 120)}px`,
                            }}
                          />
                          <small>{d.day.slice(5)}</small>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p>아직 서버에서 허용한 검색 요청이 없어요.</p>
                  )}
                  <p className="field-help">
                    출처: 서버 요청 예약 기록. 초기 등록한 과거 사용량은 일별
                    차트에 포함되지 않아요.
                  </p>
                </section>
              </div>
              <section className="admin-card admin-policy">
                <h2>보호 설정</h2>
                <dl>
                  <dt>월 한도</dt>
                  <dd>{limit.toLocaleString()}회</dd>
                  <dt>일 한도</dt>
                  <dd>{data.budget?.dailyLimit ?? "—"}회</dd>
                  <dt>웹 지도 자동 로드</dt>
                  <dd>
                    {data.browserMapEnabled
                      ? "활성 · 네이버 지도 이용량은 별도"
                      : "비활성"}
                  </dd>
                </dl>
                <p>
                  {data.status === "LIMITS_DISABLED"
                    ? "개발 설정: 한도 초과 차단 해제"
                    : "✓ 한도 초과 시 검색 차단"}
                </p>
                <p>✓ DB 확인 실패 시 검색 차단</p>
              </section>
            </div>
            <section className="admin-card">
              <h2>가게 데이터</h2>
              {data.stores.coverage.length ? (
                <>
                  <p>
                    {data.stores.coverage.length}개 시도 · 음식점{" "}
                    {data.stores.coverage
                      .reduce((sum, c) => sum + c.storeCount, 0)
                      .toLocaleString()}
                    곳 · 최신 적재에 없던 가게{" "}
                    {data.stores.inactive.toLocaleString()}곳
                  </p>
                  <div className="admin-provider-rows">
                    {data.stores.coverage.map((c) => (
                      <div key={c.sidoCode}>
                        <span>
                          {c.sidoName} · {monthLabel(c.sourceMonth)} 기준 ·{" "}
                          {new Date(c.importedAt).toLocaleDateString("ko-KR")}{" "}
                          적재
                        </span>
                        <strong>{c.storeCount.toLocaleString()}곳</strong>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p>
                  적재된 지역이 없어요. 모든 검색이 공공데이터 API를 사용합니다.
                </p>
              )}
              <p className="field-help">
                적재된 지역의 검색은 외부 호출 없이 DB에서 처리해요. 분기마다
                CSV로 다시 적재합니다(npm run stores:import).
              </p>
            </section>
            <AdminPasskeyList />
          </>
        )}
        <footer>조회 전용 · 한도 변경은 서버 설정에서 관리</footer>
      </main>
    </div>
  );
}
