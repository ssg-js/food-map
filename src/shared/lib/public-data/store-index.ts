import { Prisma, type PrismaClient } from "@prisma/client";
import type { MapCoordinate, MapViewport, Place } from "@food-map/registration";
import { prisma } from "../prisma";
import { pickRegion, regionKeysFor, type RegionRow } from "./search-region";
import {
  MatchRank,
  viewportCenter,
  viewportCovered,
  type CoverageArea,
  type SearchQuery,
} from "./store-search";

/**
 * 적재된 공공데이터 가게(Store 테이블) 조회. 외부 호출이 없어 사용량 한도를 쓰지 않는다.
 * docs/features/store-index.md
 */
export interface StoreIndex {
  /** 지도 범위가 적재된 지역 안인지 */
  covers(viewport: MapViewport): Promise<boolean>;
  /** 범위 안에서 검색어를 모두 포함하는 가게. 상호명 일치 → 기준점(기본은 범위 중심)과의 거리 순 */
  search(
    query: SearchQuery,
    viewport: MapViewport,
    limit: number,
    center?: MapCoordinate,
  ): Promise<Place[]>;
  /** 검색어 단어 중 처음으로 지명(지역표)에 해당하는 단어와 그 지역. 같은 이름이면 center에 가까운 곳 */
  findRegion(
    terms: readonly string[],
    center: MapCoordinate,
  ): Promise<{ term: string; region: RegionRow } | null>;
  /** 같은 건물(건물관리번호)의 가게 */
  inBuilding(buildingId: string, limit: number): Promise<Place[]>;
}

/** 적재 범위는 적재할 때만 바뀌므로 잠깐 메모리에 둔다. */
const COVERAGE_CACHE_MS = 60_000;

interface StoreRecord {
  id: string;
  name: string;
  branchName: string | null;
  category: string | null;
  categoryMiddle: string | null;
  address: string;
  buildingId: string | null;
  buildingName: string | null;
  floor: string | null;
  latitude: number;
  longitude: number;
}

const COLUMNS = Prisma.sql`"id", "name", "branchName", "category", "categoryMiddle", "address",
  "buildingId", "buildingName", "floor", "latitude", "longitude"`;

/** 공공데이터 API 경로의 toPlace와 같은 모양으로 바꾼다. */
export function recordToPlace(r: StoreRecord): Place {
  const place: Place = {
    placeId: r.id,
    name: r.branchName ? `${r.name} ${r.branchName}` : r.name,
    address: r.address,
    location: { latitude: r.latitude, longitude: r.longitude },
  };
  const category = r.category ?? r.categoryMiddle;
  if (category) place.category = category;
  if (r.buildingId) place.buildingId = r.buildingId;
  if (r.buildingName) place.buildingName = r.buildingName;
  if (r.floor) place.floor = r.floor;
  return place;
}

/** LIKE 패턴의 특수문자(\ % _)를 글자 그대로 찾도록 바꾼다. ESCAPE '\'와 함께 쓴다. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export function prismaStoreIndex(db: PrismaClient = prisma): StoreIndex {
  let cache: { at: number; areas: CoverageArea[] } | null = null;
  async function areas() {
    if (cache && Date.now() - cache.at < COVERAGE_CACHE_MS) return cache.areas;
    const rows = await db.storeCoverage.findMany({
      select: { south: true, west: true, north: true, east: true },
    });
    cache = { at: Date.now(), areas: rows };
    return rows;
  }

  return {
    async covers(viewport) {
      return viewportCovered(viewport, await areas());
    },

    async search(query, viewport, limit, center = viewportCenter(viewport)) {
      const termConditions = query.terms.map(
        (term) =>
          Prisma.sql`AND "searchKey" LIKE ${`%${escapeLike(term)}%`} ESCAPE '\\'`,
      );
      const key = escapeLike(query.key);
      const rank = (value: number) => Prisma.raw(String(value));
      // 상호명 일치 정도(완전 일치 → 앞부분 → 포함 → 그 외)로 먼저, 그다음 지도 중심과 가까운 순서.
      // 일반어만 검색하면 일치 정도가 없으므로 거리 순서만 쓴다.
      const byName = query.key
        ? Prisma.sql`CASE
            WHEN "nameKey" = ${query.key} THEN ${rank(MatchRank.EXACT)}
            WHEN "nameKey" LIKE ${`${key}%`} ESCAPE '\\' THEN ${rank(MatchRank.PREFIX)}
            WHEN "nameKey" LIKE ${`%${key}%`} ESCAPE '\\' THEN ${rank(MatchRank.CONTAINS)}
            ELSE ${rank(MatchRank.OTHER)} END,`
        : Prisma.empty;
      const rows = await db.$queryRaw<StoreRecord[]>`
        SELECT ${COLUMNS} FROM "Store"
        WHERE "active" = true
          AND "latitude" BETWEEN ${viewport.south} AND ${viewport.north}
          AND "longitude" BETWEEN ${viewport.west} AND ${viewport.east}
          ${termConditions.length ? Prisma.join(termConditions, " ") : Prisma.empty}
        ORDER BY ${byName}
          ("latitude" - ${center.latitude}) ^ 2 + ("longitude" - ${center.longitude}) ^ 2,
          "id"
        LIMIT ${limit}`;
      return rows.map(recordToPlace);
    },

    async findRegion(terms, center) {
      const keys = [...new Set(terms.flatMap(regionKeysFor))];
      if (!keys.length) return null;
      const rows = await db.searchRegion.findMany({
        where: { nameKey: { in: keys } },
        select: {
          nameKey: true,
          name: true,
          kind: true,
          scope: true,
          latitude: true,
          longitude: true,
          south: true,
          west: true,
          north: true,
          east: true,
          storeCount: true,
        },
      });
      return pickRegion(terms, rows, center);
    },

    async inBuilding(buildingId, limit) {
      const rows = await db.$queryRaw<StoreRecord[]>`
        SELECT ${COLUMNS} FROM "Store"
        WHERE "active" = true AND "buildingId" = ${buildingId}
        ORDER BY "floor" NULLS LAST, "name", "id"
        LIMIT ${limit}`;
      return rows.map(recordToPlace);
    },
  };
}

/** 관리자 화면용 적재 현황: 시도별 가게 수·기준월·적재 시각과 비활성(최신 적재에 없던) 가게 수 */
export async function storeIndexStatus(db: PrismaClient = prisma) {
  const [coverage, inactive] = await Promise.all([
    db.storeCoverage.findMany({
      select: {
        sidoCode: true,
        sidoName: true,
        storeCount: true,
        sourceMonth: true,
        importedAt: true,
      },
      orderBy: { sidoCode: "asc" },
    }),
    db.store.count({ where: { active: false } }),
  ]);
  return { coverage, inactive };
}
