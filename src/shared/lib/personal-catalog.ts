import { privateJson } from "./private-response";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { catalogSelect, flattenRestaurant, storedPlace } from "./catalog";
import { findRelocation, snapshotDiffers } from "./store-changes";
import { recordToPlace } from "./public-data/store-index";
import type { Place } from "@food-map/registration";
export class CatalogError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function catalogTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  for (let i = 0; ; i++)
    try {
      return await prisma.$transaction(fn, { isolationLevel: "Serializable" });
    } catch (e) {
      if (
        i < 3 &&
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2034"
      )
        continue;
      throw e;
    }
}
/** 저장할 공공데이터 가게 정보. 새로 저장할 때만 필요하다. */
function snapshotData(place: Place) {
  return {
    storeId: place.placeId,
    name: place.name,
    address: place.address,
    latitude: place.location!.latitude,
    longitude: place.location!.longitude,
    category: place.category ?? null,
    buildingId: place.buildingId ?? null,
    buildingName: place.buildingName ?? null,
    floor: place.floor ?? null,
    snapshotAt: new Date(),
  };
}
/**
 * 맛집과 카테고리를 저장한다.
 * - 수정: id로 찾는다(이전 Google 행 포함).
 * - 새 저장: storeId로 찾고, 없으면 place(서버가 공공데이터에서 받은 정보)로 만든다.
 */
export async function savePersonal(
  ownerId: string,
  storeId: string,
  categoryIds: string[],
  expected?: string,
  id?: string,
  place?: Place | null,
) {
  return catalogTransaction(async (tx) => {
    const prior = await tx.restaurant.findFirst({
      where: { ownerId, ...(id ? { id } : { storeId }) },
    });
    if (id && !prior) throw new CatalogError("맛집을 찾을 수 없어요.", 404);
    const categories = await tx.category.findMany({
      where: { ownerId, id: { in: categoryIds } },
    });
    if (categories.length !== categoryIds.length)
      throw new CatalogError("내 카테고리만 선택할 수 있어요.", 400);
    if (!categories.some((c) => c.kind !== "UNCLASSIFIED"))
      throw new CatalogError(
        "목적·음식 종류·대표 메뉴 중 하나 이상 선택해주세요.",
        400,
      );
    if (prior && (!expected || prior.updatedAt.toISOString() !== expected))
      throw new CatalogError(
        "다른 화면에서 변경됐어요. 새로고침해주세요.",
        409,
      );
    const item = prior
      ? await tx.restaurant.update({
          where: { id: prior.id },
          data: {
            updatedAt: new Date(
              Math.max(Date.now(), prior.updatedAt.getTime() + 1),
            ),
          },
        })
      : place?.location && place.placeId === storeId
        ? await tx.restaurant.create({
            data: { ownerId, ...snapshotData(place) },
          })
        : (() => {
            throw new CatalogError("가게 정보를 확인하지 못했어요.", 400);
          })();
    await tx.restaurantCategory.deleteMany({
      where: { ownerId, restaurantId: item.id },
    });
    await tx.restaurantCategory.createMany({
      data: categoryIds.map((categoryId) => ({
        ownerId,
        restaurantId: item.id,
        categoryId,
      })),
    });
    return flattenRestaurant(
      await tx.restaurant.findUniqueOrThrow({
        where: { id: item.id },
        select: catalogSelect,
      }),
    );
  });
}
export function catalogFailure(e: unknown) {
  if (e instanceof CatalogError)
    return privateJson({ message: e.message }, { status: e.status });
  if (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    ["P2002", "P2034"].includes(e.code)
  )
    return privateJson(
      { message: "다른 요청과 충돌했어요. 새로고침 후 다시 시도해주세요." },
      { status: 409 },
    );
  return privateJson({ message: "요청을 처리하지 못했어요." }, { status: 500 });
}

export type StoreChangeAction = "refresh" | "relocate";

/**
 * 사용자가 고른 가게 변경을 저장한 맛집에 반영한다. docs/features/store-changes.md
 * - refresh: 아직 영업 중인 같은 가게의 최신 정보로 저장한 정보를 바꾼다.
 * - relocate: 빠진 가게 대신 근처 같은 상호 가게(placeId)로 저장을 옮긴다. 카테고리는 그대로 둔다.
 * 클라이언트가 보낸 가게 정보는 쓰지 않고, 서버가 가게 인덱스에서 다시 확인한 값만 쓴다.
 */
export async function applyStoreChange(
  ownerId: string,
  id: string,
  action: StoreChangeAction,
  expected: string,
  placeId?: string,
) {
  return catalogTransaction(async (tx) => {
    const row = await tx.restaurant.findFirst({
      where: { id, ownerId },
      select: catalogSelect,
    });
    if (!row) throw new CatalogError("맛집을 찾을 수 없어요.", 404);
    if (row.updatedAt.toISOString() !== expected)
      throw new CatalogError(
        "다른 화면에서 변경됐어요. 새로고침해주세요.",
        409,
      );
    const saved = storedPlace(row);
    const current = row.storeId
      ? await tx.store.findUnique({ where: { id: row.storeId } })
      : null;
    if (!saved || !current)
      throw new CatalogError("최신 가게 정보를 찾을 수 없어요.", 409);
    let next;
    if (action === "refresh") {
      next = recordToPlace(current);
      if (!current.active || !snapshotDiffers(saved, next))
        throw new CatalogError("바꿀 최신 정보가 없어요.", 409);
    } else {
      if (current.active)
        throw new CatalogError("이 가게는 아직 영업 중이에요.", 409);
      const owned = await tx.restaurant.findMany({
        where: { ownerId, storeId: { not: null } },
        select: { storeId: true },
      });
      next = await findRelocation(
        current,
        new Set(owned.flatMap((r) => (r.storeId ? [r.storeId] : []))),
        tx,
      );
      if (!next || next.placeId !== placeId)
        throw new CatalogError(
          "옮길 가게가 바뀌었어요. 새로고침 후 다시 확인해주세요.",
          409,
        );
    }
    await tx.restaurant.update({
      where: { id: row.id },
      data: snapshotData(next),
    });
    return flattenRestaurant(
      await tx.restaurant.findUniqueOrThrow({
        where: { id: row.id },
        select: catalogSelect,
      }),
    );
  });
}
