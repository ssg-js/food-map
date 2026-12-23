import { privateJson } from "./private-response";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./prisma";
import { validViewport, type Place } from "@food-map/registration";
import { storeChanges, type StoreChange } from "./store-changes";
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

/** 저장한 맛집 행들의 최신 가게 인덱스 변경 사항(폐업·이전 후보·정보 변경) */
export function rowChanges(
  rows: readonly CatalogRow[],
  ownerId: string,
): Promise<ReadonlyMap<string, StoreChange>> {
  return storeChanges(
    rows.map((row) => ({ storeId: row.storeId, place: storedPlace(row) })),
    ownerId,
  );
}

/** API 응답 모양. placeId는 공공데이터 가게 번호이고, 이전 Google 행은 placeId·place가 null이다. */
export function flattenRestaurant(
  row: CatalogRow,
  changes: ReadonlyMap<string, StoreChange> = new Map(),
) {
  const change = row.storeId ? changes.get(row.storeId) : undefined;
  return {
    id: row.id,
    placeId: row.storeId,
    place: storedPlace(row),
    legacy: !row.storeId && !!row.googlePlaceId,
    ...(change?.missing ? { storeMissing: true } : {}),
    ...(change?.relocation ? { relocation: change.relocation } : {}),
    ...(change?.latest ? { latestPlace: change.latest } : {}),
    updatedAt: row.updatedAt,
    categories: row.categories.map((r) => r.category),
  };
}
/** 저장한 맛집 이름 검색: 가게 이름 또는 내 카테고리 이름에 검색어가 들어 있으면 찾는다. */
export function savedSearchWhere(q: string): Prisma.RestaurantWhereInput {
  const contains = { contains: q, mode: "insensitive" as const };
  return {
    OR: [
      { name: contains },
      {
        categories: {
          some: {
            category: { name: contains, kind: { not: "UNCLASSIFIED" } },
          },
        },
      },
    ],
  };
}
/** 목록 화면 한 페이지에 보여주는 맛집 수 */
const LIST_PAGE_SIZE = 12;
/** 지도 범위로 불러올 때 한 번에 돌려주는 최대 맛집 수(지도 핀 수) */
export const MAP_PIN_LIMIT = 100;

/** `bounds` 쿼리(JSON)를 읽는다. 없으면 null, 형식이 틀리면 "invalid". */
function readBounds(url: URL) {
  const raw = url.searchParams.get("bounds");
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return validViewport(value) ? value : "invalid";
  } catch {
    return "invalid";
  }
}

/**
 * 저장한 맛집 목록. 카테고리(그룹 안 OR, 그룹 사이 AND)와 검색어로 거른다.
 * `bounds`가 있으면 지도 범위 안의 맛집을 최대 MAP_PIN_LIMIT곳 돌려주고(페이지 없음),
 * 범위 밖까지 센 전체 수(`overall`)를 함께 보내 "이 지도 안에는 없어요" 안내에 쓴다.
 */
export async function listCatalog(url: URL, ownerId: string) {
  const bounds = readBounds(url);
  if (bounds === "invalid")
    return privateJson(
      { message: "지도 범위를 확인해주세요." },
      { status: 400 },
    );
  const page = bounds ? 1 : Number(url.searchParams.get("page") || 1),
    pageSize = bounds ? MAP_PIN_LIMIT : LIST_PAGE_SIZE;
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
      ...(q ? [savedSearchWhere(q)] : []),
    ],
  };
  const inView: Prisma.RestaurantWhereInput = bounds
    ? {
        ...where,
        latitude: { gte: bounds.south, lte: bounds.north },
        longitude: { gte: bounds.west, lte: bounds.east },
      }
    : where;
  const [rows, total] = await prisma.$transaction([
    prisma.restaurant.findMany({
      where: inView,
      select: catalogSelect,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.restaurant.count({ where: inView }),
  ]);
  // 범위 밖까지 센 수는 범위 안에 하나도 없을 때만 필요하다(목록 모드는 total과 같다).
  const overall =
    bounds && total === 0 ? await prisma.restaurant.count({ where }) : total;
  const changes = await rowChanges(rows, ownerId);
  return privateJson(
    {
      items: rows.map((row) => flattenRestaurant(row, changes)),
      total,
      page,
      pageSize,
      ...(bounds ? { overall } : {}),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
