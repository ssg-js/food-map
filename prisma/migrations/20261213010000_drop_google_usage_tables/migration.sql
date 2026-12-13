-- Google Places 시절의 월 예산·일별 사용량·Monitoring 스냅샷 테이블을 지운다.
-- 사용량 한도는 ApiUsage가 맡고(docs/features/api-usage-limits.md), 외부 API는 공공데이터로 바뀌었다.
DROP TABLE IF EXISTS "GoogleSearchBudget";
DROP TABLE IF EXISTS "GoogleSearchDailyUsage";
DROP TABLE IF EXISTS "GoogleMonitoringSnapshot";
