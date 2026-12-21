import { test } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { prismaStoreIndex } from "../../src/shared/lib/public-data/store-index";
import {
  rebuildStoreRegions,
  replaceRegions,
} from "../../src/shared/lib/public-data/region-build";
import {
  stationColumns,
  stationFromCells,
} from "../../src/shared/lib/public-data/search-region";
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

      // 지명 검색: 가게 좌표로 구·동·도로 지역을 만들고, 역은 CSV 행으로 넣는다.
      // 성수동(성동구) 가게 5곳, 같은 이름 '신사동'이 강남구·은평구 두 곳에 있다.
      const seongsu = { latitude: 37.5445, longitude: 127.0557 };
      const regionStore = (
        id: string,
        dongName: string,
        sigunguCode: string,
        address: string,
        at: { latitude: number; longitude: number },
        i: number,
      ) => ({
        id,
        name: `지역가게${id}`,
        sidoCode: "11",
        sigunguCode,
        dongName,
        address,
        latitude: at.latitude + i / 10_000,
        longitude: at.longitude + i / 10_000,
        active: true,
        sourceMonth: "202609",
        importedAt: new Date(),
        ...storeSearchKeys({ name: `지역가게${id}` }),
      });
      const sinsaGangnam = { latitude: 37.5163, longitude: 127.0203 };
      const sinsaEunpyeong = { latitude: 37.5986, longitude: 126.9105 };
      await db.store.createMany({
        data: [
          ...[0, 1, 2].map((i) =>
            regionStore(
              `ss1-${i}`,
              "성수1가1동",
              "11200",
              "서울특별시 성동구 성수이로 1",
              seongsu,
              i,
            ),
          ),
          ...[3, 4].map((i) =>
            regionStore(
              `ss2-${i}`,
              "성수2가3동",
              "11200",
              "서울특별시 성동구 성수이로 2",
              seongsu,
              i,
            ),
          ),
          ...[0, 1, 2].map((i) =>
            regionStore(
              `sg-${i}`,
              "신사동",
              "11680",
              "서울특별시 강남구 도산대로 1",
              sinsaGangnam,
              i,
            ),
          ),
          ...[0, 1, 2].map((i) =>
            regionStore(
              `se-${i}`,
              "신사1동",
              "11380",
              "서울특별시 은평구 은평로 1",
              sinsaEunpyeong,
              i,
            ),
          ),
          regionStore(
            "짬뽕",
            "성수1가1동",
            "11200",
            "서울특별시 성동구 성수이로 3",
            seongsu,
            5,
          ),
        ].map((row) =>
          row.id === "짬뽕"
            ? {
                ...row,
                name: "성수 짬뽕집",
                ...storeSearchKeys({ name: "성수 짬뽕집" }),
              }
            : row,
        ),
      });
      const counts = await rebuildStoreRegions(db);
      assert.ok(counts.dong >= 3, "성수동·신사동(강남)·신사동(은평)");
      const station = stationFromCells(
        ["강남", "2호선", "37.4979", "127.0276"],
        stationColumns(["역사명", "노선명", "역위도", "역경도"]),
      );
      assert.ok(station);
      await replaceRegions(db, ["STATION"], [station]);
      // 역은 따로 넣으므로 가게로 다시 만들어도 남는다.
      await rebuildStoreRegions(db);

      const regions = prismaStoreIndex(db);
      const seongsuDong = await regions.findRegion(["성수동", "짬뽕"], seongsu);
      assert.equal(seongsuDong?.term, "성수동");
      assert.equal(seongsuDong?.region.kind, "DONG");
      assert.equal(
        seongsuDong?.region.storeCount,
        6,
        "성수1가1동과 성수2가3동을 합친다",
      );
      assert.equal(
        (await regions.findRegion(["신사동"], sinsaEunpyeong))?.region.scope,
        "11380",
        "같은 이름이면 지도 중심에 가까운 쪽",
      );
      assert.equal(
        (await regions.findRegion(["신사동"], sinsaGangnam))?.region.scope,
        "11680",
      );
      assert.equal(
        (await regions.findRegion(["성동구"], seongsu))?.region.kind,
        "SIGUNGU",
      );
      assert.equal(
        (await regions.findRegion(["성수이로"], seongsu))?.region.kind,
        "ROAD",
      );
      assert.equal(
        (await regions.findRegion(["강남"], seongsu))?.region.name,
        "강남역",
        "별칭",
      );
      assert.equal(await regions.findRegion(["짬뽕"], seongsu), null);

      // 찾은 동 범위에서 나머지 단어로 검색한다(지금 지도가 다른 곳이어도).
      const region = seongsuDong!.region;
      const found = await regions.search(
        parseSearchQuery("짬뽕"),
        region,
        30,
        region,
      );
      assert.deepEqual(
        found.map((p) => p.placeId),
        ["짬뽕"],
      );
    } finally {
      await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await db.$disconnect();
    }
  },
);
