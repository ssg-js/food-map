import { test } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { prismaStoreIndex } from "../../src/shared/lib/public-data/store-index";
import {
  parseSearchQuery,
  storeSearchKeys,
} from "../../src/shared/lib/public-data/store-search";

/**
 * 실제 PostgreSQL에서 Store 검색 SQL(범위·단어·정렬·비활성·LIKE 특수문자)과 적재 범위 판단을 확인한다.
 * scripts/integration-test-run.mjs가 분리된 스키마에 마이그레이션을 적용한 뒤 STORE_TEST_DATABASE_URL로 실행한다.
 */
const url = process.env.STORE_TEST_DATABASE_URL;
const area = { south: 37.54, west: 127.04, north: 37.56, east: 127.06 };
const center = { latitude: 37.55, longitude: 127.05 };

test(
  "가게 인덱스: 범위·단어·상호 일치·거리 순서, 비활성 제외, 같은 건물",
  { skip: !url },
  async () => {
    const target = new URL(url!);
    assert.ok(["localhost", "127.0.0.1"].includes(target.hostname));
    const schema = target.searchParams.get("schema") ?? "";
    assert.match(schema, /^store_test_[a-z0-9_]+$/);
    const db = new PrismaClient({ datasourceUrl: url });
    const store = (
      id: string,
      name: string,
      offset: number,
      over: {
        category?: string;
        active?: boolean;
        buildingId?: string;
        latitude?: number;
      } = {},
    ) => ({
      id,
      name,
      sidoCode: "11",
      address: `서울특별시 성동구 성수이로 ${offset}`,
      category: over.category ?? "김밥 전문점",
      buildingId: over.buildingId ?? null,
      latitude: over.latitude ?? center.latitude + offset / 10_000,
      longitude: center.longitude,
      active: over.active ?? true,
      sourceMonth: "202609",
      importedAt: new Date(),
      ...storeSearchKeys({ name, category: over.category ?? "김밥 전문점" }),
    });
    try {
      await db.store.createMany({
        data: [
          store("far-exact", "김밥천국", 50),
          store("near-contains", "원조 김밥천국 2호", 1),
          store("prefix", "김밥 천국 성수점", 30),
          store("category-only", "분식나라", 2),
          store("closed", "김밥천국", 0, { active: false }),
          store("outside", "김밥천국", 0, { latitude: 37.6 }),
          store("percent", "100%_김밥", 3, {
            buildingId: "1120011400100010000000001",
          }),
          store("noodle", "성수국수", 4, {
            category: "국수 전문점",
            buildingId: "1120011400100010000000001",
          }),
        ],
      });
      const index = prismaStoreIndex(db);
      const ids = async (q: string) =>
        (await index.search(parseSearchQuery(q), area, 30)).map(
          (p) => p.placeId,
        );

      // 완전 일치(멀어도) → 앞부분 → 포함, 상호가 아닌 업종으로만 걸린 가게는 그 뒤. 비활성·범위 밖은 제외
      assert.deepEqual(await ids("김밥 천국"), [
        "far-exact",
        "prefix",
        "near-contains",
      ]);
      assert.deepEqual(await ids("김밥천국"), [
        "far-exact",
        "prefix",
        "near-contains",
      ]);
      assert.deepEqual(await ids("김밥"), [
        "prefix",
        "far-exact",
        "near-contains",
        "percent",
        "category-only",
      ]);
      // 일반어만이면 범위 안 활성 가게 전체를 거리순으로
      assert.deepEqual(await ids("맛집"), [
        "near-contains",
        "category-only",
        "percent",
        "noodle",
        "prefix",
        "far-exact",
      ]);
      // %, _는 글자 그대로 찾는다.
      assert.deepEqual(await ids("100%_"), ["percent"]);
      assert.deepEqual(await ids("%"), ["percent"]);
      assert.equal(
        (await index.search(parseSearchQuery("김밥"), area, 2)).length,
        2,
      );

      const building = await index.inBuilding("1120011400100010000000001", 100);
      assert.deepEqual(building.map((p) => p.placeId).sort(), [
        "noodle",
        "percent",
      ]);

      assert.equal(await index.covers(area), false);
      await db.storeCoverage.create({
        data: {
          sidoCode: "11",
          sidoName: "서울특별시",
          south: 37.4,
          west: 126.7,
          north: 37.7,
          east: 127.2,
          storeCount: 8,
          sourceMonth: "202609",
          importedAt: new Date(),
        },
      });
      // 적재 범위는 잠깐 캐시하므로 새 인덱스로 확인한다.
      assert.equal(await prismaStoreIndex(db).covers(area), true);
    } finally {
      await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await db.$disconnect();
    }
  },
);
