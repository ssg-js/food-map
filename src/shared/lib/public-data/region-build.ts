import type { PrismaClient } from "@prisma/client";
import {
  regionsFromGroups,
  type RegionGroup,
  type RegionRow,
} from "./search-region";

/**
 * 지역표(SearchRegion)를 채운다. scripts/build-search-regions.ts와 통합 테스트가 쓴다.
 * docs/features/place-name-search.md
 */

/** 한 번에 넣는 행 수. 13열 × 1000행 = 13,000개 파라미터(PostgreSQL 한도 65,535 이하) */
const BATCH_SIZE = 1000;
/** 지역표를 통째로 바꾸는 트랜잭션 시간 한도. 전국 약 2만 행 기준 */
const REPLACE_TIMEOUT_MS = 120_000;
/**
 * 범위를 잴 때 양 끝 2%를 버린다. 주소와 좌표가 어긋난 가게 몇 곳 때문에 동 범위가 옆 구까지 넓어지지 않게 한다.
 */
const EDGE_TRIM = 0.02;

/**
 * 적재된 가게(Store)로 구·동·도로 묶음을 만든다.
 * - 동: 행정동 이름(역삼1동 등)을 시군구별로 묶는다. 이름 정리(역삼1동→역삼동)와 합치기는 regionsFromGroups가 한다.
 * - 구: 도로명 주소 두 번째 낱말(강남구·수원시)과, 시 아래 구(팔달구)
 * - 도로: 도로명 주소의 'OO로'. 'OO길'은 너무 많고 짧아서 넣지 않는다.
 */
export async function storeRegionGroups(
  db: PrismaClient,
): Promise<RegionGroup[]> {
  const low = EDGE_TRIM;
  const high = 1 - EDGE_TRIM;
  return db.$queryRaw<RegionGroup[]>`
    WITH s AS (
      SELECT "latitude", "longitude", "dongName", "sidoCode",
        COALESCE("sigunguCode", '-') AS "sigungu",
        split_part("address", ' ', 2) AS t2,
        split_part("address", ' ', 3) AS t3,
        split_part("address", ' ', 4) AS t4
      FROM "Store" WHERE "active" = true
    ), g AS (
      SELECT 'DONG' AS kind, "dongName" AS raw, "sigungu" AS scope, "latitude", "longitude"
        FROM s WHERE COALESCE("dongName", '') <> ''
      UNION ALL
      SELECT 'SIGUNGU', t2, "sidoCode", "latitude", "longitude"
        FROM s WHERE t2 ~ '^[가-힣]+[시군구]$'
      UNION ALL
      SELECT 'SIGUNGU', t3, "sigungu", "latitude", "longitude"
        FROM s WHERE t2 ~ '시$' AND t3 ~ '^[가-힣]+구$'
      UNION ALL
      SELECT 'ROAD', CASE WHEN t3 ~ '^[가-힣]+로$' THEN t3 ELSE t4 END, "sigungu", "latitude", "longitude"
        FROM s WHERE t3 ~ '^[가-힣]+로$' OR (t3 ~ '[구군]$' AND t4 ~ '^[가-힣]+로$')
    )
    SELECT kind, raw AS "rawName", scope, count(*)::int AS count,
      percentile_cont(${low}) WITHIN GROUP (ORDER BY "latitude") AS south,
      percentile_cont(${high}) WITHIN GROUP (ORDER BY "latitude") AS north,
      percentile_cont(${low}) WITHIN GROUP (ORDER BY "longitude") AS west,
      percentile_cont(${high}) WITHIN GROUP (ORDER BY "longitude") AS east,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY "latitude") AS latitude,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY "longitude") AS longitude
    FROM g GROUP BY kind, raw, scope`;
}

/** 지정한 종류의 지역표 행을 한 트랜잭션에서 통째로 바꾼다. 도중에 실패하면 이전 지역표가 그대로 남는다. */
export async function replaceRegions(
  db: PrismaClient,
  kinds: RegionRow["kind"][],
  rows: readonly RegionRow[],
): Promise<void> {
  await db.$transaction(
    async (tx) => {
      await tx.searchRegion.deleteMany({ where: { kind: { in: kinds } } });
      for (let i = 0; i < rows.length; i += BATCH_SIZE)
        await tx.searchRegion.createMany({
          data: rows.slice(i, i + BATCH_SIZE),
          skipDuplicates: true,
        });
    },
    { timeout: REPLACE_TIMEOUT_MS },
  );
}

/** 적재된 가게로 구·동·도로 지역을 다시 만든다. 역(STATION)은 건드리지 않는다. */
export async function rebuildStoreRegions(db: PrismaClient) {
  const rows = regionsFromGroups(await storeRegionGroups(db));
  await replaceRegions(db, ["SIGUNGU", "DONG", "ROAD"], rows);
  const count = (kind: RegionRow["kind"]) =>
    rows.filter((r) => r.kind === kind).length;
  return {
    sigungu: count("SIGUNGU"),
    dong: count("DONG"),
    road: count("ROAD"),
  };
}
