import { readJsonRequest } from "@/shared/lib/json-body";
import { privateJson } from "@/shared/lib/private-response";
import { access, privateHeaders } from "@/shared/lib/personal-access";
import { prisma } from "@/shared/lib/prisma";
import {
  catalogSelect,
  flattenRestaurant,
  rowChanges,
  listCatalog,
  categoryIdsSchema,
} from "@/shared/lib/catalog";
import { savePersonal, catalogFailure } from "@/shared/lib/personal-catalog";
import { storeDependencies } from "@/shared/lib/public-data/deps";
import { handlePlaceDetails } from "@/shared/lib/public-data/store-handlers";
import type { Place } from "@food-map/registration";
import { z } from "zod";
const schema = z.object({
  placeId: z.string().trim().min(1).max(40),
  categoryIds: categoryIdsSchema,
  expectedUpdatedAt: z.string().datetime().optional(),
});
export async function GET(request: Request) {
  const a = await access(request);
  if (a.denied) return a.denied;
  const url = new URL(request.url),
    ownerId = a.user.id;
  if (url.searchParams.has("page") || url.searchParams.has("bounds"))
    return listCatalog(url, ownerId);
  const placeId = url.searchParams.get("placeId");
  if (placeId !== null) {
    const row = await prisma.restaurant.findFirst({
      where: { ownerId, storeId: placeId },
      select: catalogSelect,
    });
    return privateJson(
      row ? flattenRestaurant(row, await rowChanges([row], ownerId)) : null,
      {
        headers: privateHeaders,
      },
    );
  }
  const rows = await prisma.restaurant.findMany({
    where: { ownerId },
    take: 200,
    select: catalogSelect,
  });
  const changes = await rowChanges(rows, ownerId);
  return privateJson(
    rows.map((row) => flattenRestaurant(row, changes)),
    { headers: privateHeaders },
  );
}
export async function POST(request: Request) {
  const a = await access(request);
  if (a.denied) return a.denied;
  const json = await readJsonRequest(request);
  if (!json.ok) return json.response;
  const b = schema.safeParse(json.value);
  if (!b.success)
    return privateJson(
      { message: "장소와 카테고리를 확인해주세요." },
      { status: 400 },
    );
  // 외부 API를 부르기 전에 카테고리부터 확인한다(내 카테고리, 목적·음식 종류·대표 메뉴 중 하나 이상).
  const owned = await prisma.category.findMany({
    where: { ownerId: a.user.id, id: { in: b.data.categoryIds } },
    select: { kind: true },
  });
  if (
    owned.length !== b.data.categoryIds.length ||
    !owned.some((c) => c.kind !== "UNCLASSIFIED")
  )
    return privateJson(
      {
        message:
          owned.length !== b.data.categoryIds.length
            ? "내 카테고리만 선택할 수 있어요."
            : "목적·음식 종류·대표 메뉴 중 하나 이상 선택해주세요.",
      },
      { status: 400 },
    );
  // 처음 저장하는 가게는 서버가 공공데이터에서 정보를 다시 받아 그대로 남긴다(클라이언트 값을 믿지 않는다).
  let place: Place | null = null;
  const saved = await prisma.restaurant.findFirst({
    where: { ownerId: a.user.id, storeId: b.data.placeId },
    select: { id: true },
  });
  if (!saved) {
    const details = await handlePlaceDetails(
      request,
      b.data.placeId,
      storeDependencies(a.user.id, "DETAILS"),
    );
    if (!details.ok) return details;
    place = (await details.json()) as Place;
  }
  try {
    return privateJson(
      await savePersonal(
        a.user.id,
        b.data.placeId,
        b.data.categoryIds,
        b.data.expectedUpdatedAt,
        undefined,
        place,
      ),
      { headers: privateHeaders },
    );
  } catch (e) {
    return catalogFailure(e);
  }
}
