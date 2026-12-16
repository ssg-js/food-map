import { test } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { storeSearchKeys } from "../../src/shared/lib/public-data/store-search";
import { rowChanges, catalogSelect } from "../../src/shared/lib/catalog";
import {
  applyStoreChange,
  CatalogError,
} from "../../src/shared/lib/personal-catalog";
import { prisma } from "../../src/shared/lib/prisma";

/**
 * 저장한 맛집과 최신 가게 인덱스 비교(폐업·이전 후보·정보 변경)와 사용자가 고른 반영을 실제 PostgreSQL에서 확인한다.
 * scripts/integration-test-run.mjs가 분리된 스키마에 마이그레이션을 적용하고 DATABASE_URL을 그 스키마로 바꿔 실행한다.
 */
const url = process.env.STORE_CHANGES_TEST_DATABASE_URL;
const base = { latitude: 37.545, longitude: 127.055 };

test(
  "가게 변경: 이전 후보·정보 변경을 알리고, 고른 것만 반영하며 남의 맛집과 이미 저장한 가게는 건드리지 않는다",
  { skip: !url },
  async () => {
    const target = new URL(url!);
    assert.ok(["localhost", "127.0.0.1"].includes(target.hostname));
    const schema = target.searchParams.get("schema") ?? "";
    assert.match(schema, /^store_changes_test_[a-z0-9_]+$/);
    assert.equal(process.env.DATABASE_URL, url);
    const db = new PrismaClient({ datasourceUrl: url });
    const store = (
      id: string,
      name: string,
      over: {
        active?: boolean;
        north?: number;
        address?: string;
      } = {},
    ) => ({
      id,
      name,
      sidoCode: "11",
      address: over.address ?? `서울특별시 성동구 성수이로 ${id}`,
      category: "돈가스 전문점",
      latitude: base.latitude + (over.north ?? 0) / 111_320,
      longitude: base.longitude,
      active: over.active ?? true,
      sourceMonth: "202612",
      importedAt: new Date(),
      ...storeSearchKeys({ name, category: "돈가스 전문점" }),
    });
    const saved = (
      id: string,
      ownerId: string,
      s: ReturnType<typeof store>,
      address = s.address,
    ) => ({
      id,
      ownerId,
      storeId: s.id,
      name: s.name,
      address,
      latitude: s.latitude,
      longitude: s.longitude,
      category: s.category,
      snapshotAt: new Date(),
    });
    try {
      for (const id of ["owner", "other"])
        await db.user.create({
          data: { id, name: id, username: id, email: `${id}@local.invalid` },
        });
      const closed = store("closed", "성수돈까스", { active: false });
      const moved = store("moved", "성수돈까스", { north: 400 });
      const farSameName = store("far", "성수돈까스", { north: 3_000 });
      const renamedAddress = store("renamed", "강변국수", {
        address: "서울특별시 성동구 새주소로 1",
      });
      const unchanged = store("same", "그대로식당");
      const closedNoCandidate = store("alone", "혼자식당", { active: false });
      await db.store.createMany({
        data: [
          closed,
          moved,
          farSameName,
          renamedAddress,
          unchanged,
          closedNoCandidate,
        ],
      });
      await db.restaurant.createMany({
        data: [
          saved("r-closed", "owner", closed),
          saved(
            "r-renamed",
            "owner",
            renamedAddress,
            "서울특별시 성동구 옛주소로 9",
          ),
          saved("r-same", "owner", unchanged),
          saved("r-alone", "owner", closedNoCandidate),
          saved("r-other-closed", "other", closed),
        ],
      });
      const rows = await db.restaurant.findMany({
        where: { ownerId: "owner" },
        select: catalogSelect,
      });
      const changes = await rowChanges(rows, "owner");
      assert.deepEqual([...changes.keys()].sort(), [
        "alone",
        "closed",
        "renamed",
      ]);
      // 가까운 같은 상호(400m)는 후보, 3km는 반경 밖
      assert.equal(changes.get("closed")?.relocation?.placeId, "moved");
      assert.equal(changes.get("alone")?.relocation, undefined);
      assert.equal(changes.get("alone")?.missing, true);
      assert.equal(
        changes.get("renamed")?.latest?.address,
        "서울특별시 성동구 새주소로 1",
      );

      const version = async (id: string) =>
        (
          await db.restaurant.findUniqueOrThrow({ where: { id } })
        ).updatedAt.toISOString();
      const conflict = async (fn: () => Promise<unknown>, status: number) =>
        assert.rejects(
          fn,
          (e) => e instanceof CatalogError && e.status === status,
        );

      // 남의 맛집은 찾을 수 없다
      await conflict(
        async () =>
          applyStoreChange(
            "owner",
            "r-other-closed",
            "refresh",
            await version("r-other-closed"),
          ),
        404,
      );
      // 오래된 버전, 후보가 아닌 가게, 영업 중 가게 옮기기, 바뀐 것 없는 갱신은 거절
      await conflict(
        () =>
          applyStoreChange(
            "owner",
            "r-closed",
            "relocate",
            new Date(0).toISOString(),
            "moved",
          ),
        409,
      );
      await conflict(
        async () =>
          applyStoreChange(
            "owner",
            "r-closed",
            "relocate",
            await version("r-closed"),
            "far",
          ),
        409,
      );
      await conflict(
        async () =>
          applyStoreChange(
            "owner",
            "r-same",
            "relocate",
            await version("r-same"),
            "moved",
          ),
        409,
      );
      await conflict(
        async () =>
          applyStoreChange(
            "owner",
            "r-same",
            "refresh",
            await version("r-same"),
          ),
        409,
      );

      // 정보 갱신
      const refreshed = await applyStoreChange(
        "owner",
        "r-renamed",
        "refresh",
        await version("r-renamed"),
      );
      assert.equal(refreshed.place?.address, "서울특별시 성동구 새주소로 1");

      // 이전: 카테고리는 그대로, 가게 번호와 정보가 바뀐다
      const category = await db.category.create({
        data: { ownerId: "owner", name: "점심", kind: "PURPOSE" },
      });
      await db.restaurantCategory.create({
        data: {
          ownerId: "owner",
          restaurantId: "r-closed",
          categoryId: category.id,
        },
      });
      const relocated = await applyStoreChange(
        "owner",
        "r-closed",
        "relocate",
        await version("r-closed"),
        "moved",
      );
      assert.equal(relocated.placeId, "moved");
      assert.deepEqual(
        relocated.categories.map((c) => c.id),
        [category.id],
      );
      // 다른 사람의 같은 가게 저장은 그대로
      assert.equal(
        (
          await db.restaurant.findUniqueOrThrow({
            where: { id: "r-other-closed" },
          })
        ).storeId,
        "closed",
      );
      // 이미 옮긴 가게는 다시 후보로 나오지 않는다(같은 가게 중복 저장 방지)
      await db.restaurant.create({
        data: saved("r-closed-again", "owner", closed),
      });
      const again = await rowChanges(
        await db.restaurant.findMany({
          where: { id: "r-closed-again" },
          select: catalogSelect,
        }),
        "owner",
      );
      assert.equal(again.get("closed")?.relocation, undefined);
    } finally {
      await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await db.$disconnect();
      await prisma.$disconnect();
    }
  },
);
