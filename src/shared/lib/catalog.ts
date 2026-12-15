import { privateJson } from "./private-response";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./prisma";
import type { Place } from "@food-map/registration";
export const catalogSelect = {
  id: true,
  googlePlaceId: true,
  storeId: true,
  name: true,
  address: true,
  latitude: true,
  longitude: true,
  category: true,
  buildingId: true,
  buildingName: true,
  floor: true,
  updatedAt: true,
  categories: {
    select: {
      category: {
        select: { id: true, name: true, kind: true, updatedAt: true },
      },
    },
    orderBy: { category: { name: "asc" as const } },
  },
} satisfies Prisma.RestaurantSelect;
export const versionSchema = z.string().datetime();
export const categoryIdsSchema = z
  .array(z.string().trim().min(1).max(100))
  .max(100)
  .transform((ids) => [...new Set(ids)]);
export const categoryInput = z.object({
  name: z
    .string()
    .transform((s) => s.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(1).max(20)),
  kind: z.enum(["FOOD", "PURPOSE", "DISH"]),
  expectedUpdatedAt: versionSchema,
});
type CatalogRow = Prisma.RestaurantGetPayload<{ select: typeof catalogSelect }>;

/** 저장해 둔 공공데이터 가게 정보를 공용 Place로 만든다. 이전 Google 행은 null. */
export function storedPlace(row: CatalogRow): Place | null {
  if (
    !row.storeId ||
    !row.name ||
    row.latitude === null ||
    row.longitude === null
  )
    return null;
  const place: Place = {
    placeId: row.storeId,
    name: row.name,
    address: row.address ?? "",
    location: { latitude: row.latitude, longitude: row.longitude },
  };
  if (row.category) place.category = row.category;
  if (row.buildingId) place.buildingId = row.buildingId;
  if (row.buildingName) place.buildingName = row.buildingName;
  if (row.floor) place.floor = row.floor;
  return place;
}

/**
 * 저장한 가게 중 최신 공공데이터 적재에서 빠진(비활성) 가게 번호.
 * 가게 인덱스(Store)는 모든 사용자가 함께 쓰는 공개 데이터라 ownerId 조건이 없다.
 */
export async function missingStoreIds(
  rows: readonly { storeId: string | null }[],
): Promise<ReadonlySet<string>> {
  const ids = [...new Set(rows.flatMap((r) => (r.storeId ? [r.storeId] : [])))];
  if (!ids.length) return new Set();
  const missing = await prisma.store.findMany({
    where: { id: { in: ids }, active: false },
    select: { id: true },
  });
  return new Set(missing.map((s) => s.id));
}

/** API 응답 모양. placeId는 공공데이터 가게 번호이고, 이전 Google 행은 placeId·place가 null이다. */
export function flattenRestaurant(
  row: CatalogRow,
  missing: ReadonlySet<string> = new Set(),
) {
  return {
    id: row.id,
    placeId: row.storeId,
    place: storedPlace(row),
    legacy: !row.storeId && !!row.googlePlaceId,
    ...(row.storeId && missing.has(row.storeId) ? { storeMissing: true } : {}),
    updatedAt: row.updatedAt,
    categories: row.categories.map((r) => r.category),
  };
}
export function apiError(error: unknown) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  )
    return privateJson(
      { message: "같은 분류에 이미 있는 카테고리 이름이에요." },
      { status: 409 },
    );
  return privateJson(
    { message: "요청을 처리하지 못했어요. 잠시 후 다시 시도해주세요." },
    { status: 500 },
  );
}
export async function listCatalog(url: URL, ownerId: string) {
  const page = Number(url.searchParams.get("page") || 1),
    pageSize = 12;
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
    return privateJson({ message: "페이지를 확인해주세요." }, { status: 400 });
  const groups = [
    ["food", "FOOD"],
    ["purpose", "PURPOSE"],
    ["dish", "DISH"],
  ] as const;
  const filters = groups.map(([key, kind]) => ({
    ids: url.searchParams.getAll(key).filter(Boolean),
    kind,
  }));
  if (filters.reduce((n, f) => n + f.ids.length, 0) > 100)
    return privateJson({ message: "필터가 너무 많아요." }, { status: 400 });
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const where: Prisma.RestaurantWhereInput = {
    ownerId,
    AND: [
      ...filters
        .filter((f) => f.ids.length)
        .map((f) => ({
          categories: {
            some: { categoryId: { in: f.ids }, category: { kind: f.kind } },
          },
        })),
      ...(q
        ? [
            {
              categories: {
                some: {
                  category: {
                    name: { contains: q, mode: "insensitive" as const },
                    kind: { not: "UNCLASSIFIED" as const },
                  },
                },
              },
            },
          ]
        : []),
    ],
  };
  const [rows, total] = await prisma.$transaction([
    prisma.restaurant.findMany({
      where,
      select: catalogSelect,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.restaurant.count({ where }),
  ]);
  const missing = await missingStoreIds(rows);
  return privateJson(
    {
      items: rows.map((row) => flattenRestaurant(row, missing)),
      total,
      page,
      pageSize,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
