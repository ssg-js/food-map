import type { Prisma } from "@prisma/client";
import type { Place } from "@food-map/registration";
import { prisma } from "./prisma";
import { recordToPlace } from "./public-data/store-index";

/**
 * 저장한 맛집과 최신 가게 인덱스(Store)를 비교한다. docs/features/store-changes.md
 * - 최신 적재에서 빠진 가게: 폐업·이전 추정. 근처(RELOCATION_RADIUS_M)에 같은 상호의 영업 중 가게가 있으면 이전 후보로 알린다.
 * - 아직 있는 가게: 상호·주소·위치가 저장한 정보와 다르면 최신 정보를 알린다.
 * 바꾸는 것은 사용자가 고를 때만 한다(저장한 정보는 저장 시점 기준이라는 원칙을 유지한다).
 * 가게 인덱스는 모든 사용자가 함께 쓰는 공개 데이터라 Store 조회에는 ownerId 조건이 없다.
 */

/** 이전 후보를 찾는 거리. 같은 상호의 가게가 이 안에 있으면 옮겼을 가능성이 높다고 본다. */
export const RELOCATION_RADIUS_M = 1_000;
/** 이 거리보다 적게 움직인 좌표는 측량 오차로 보고 "위치가 바뀌었다"고 하지 않는다. */
const LOCATION_TOLERANCE_M = 30;
const METERS_PER_DEGREE_LATITUDE = 111_320;

export interface StoreChange {
  /** 최신 적재에 없다 */
  missing: boolean;
  /** 아직 있는 가게의 최신 정보. 저장한 정보와 다를 때만 */
  latest?: Place;
  /** 빠진 가게와 상호가 같은 근처 영업 중 가게(가장 가까운 곳) */
  relocation?: Place;
}

const STORE_SELECT = {
  id: true,
  name: true,
  branchName: true,
  category: true,
  categoryMiddle: true,
  address: true,
  buildingId: true,
  buildingName: true,
  floor: true,
  latitude: true,
  longitude: true,
  nameKey: true,
  active: true,
} as const;

/** 두 좌표 사이 거리(m). 짧은 거리용 근사(등장방형 투영) */
export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const meanLatitude = ((a.latitude + b.latitude) / 2) * (Math.PI / 180);
  const dy = (a.latitude - b.latitude) * METERS_PER_DEGREE_LATITUDE;
  const dx =
    (a.longitude - b.longitude) *
    METERS_PER_DEGREE_LATITUDE *
    Math.cos(meanLatitude);
  return Math.hypot(dx, dy);
}

const normalizeText = (value: string | undefined) =>
  (value ?? "").normalize("NFC").replace(/\s+/g, " ").trim();

/** 저장한 정보와 최신 정보가 사용자에게 의미 있게 다른지(상호·주소·위치) */
export function snapshotDiffers(saved: Place, latest: Place): boolean {
  if (normalizeText(saved.name) !== normalizeText(latest.name)) return true;
  if (normalizeText(saved.address) !== normalizeText(latest.address))
    return true;
  if (!saved.location || !latest.location) return false;
  return distanceMeters(saved.location, latest.location) > LOCATION_TOLERANCE_M;
}

/** 중심에서 반경 안을 덮는 위경도 사각형 */
function boxAround(
  center: { latitude: number; longitude: number },
  radiusMeters: number,
) {
  const dLat = radiusMeters / METERS_PER_DEGREE_LATITUDE;
  const dLng =
    radiusMeters /
    (METERS_PER_DEGREE_LATITUDE * Math.cos((center.latitude * Math.PI) / 180));
  return {
    latitude: { gte: center.latitude - dLat, lte: center.latitude + dLat },
    longitude: { gte: center.longitude - dLng, lte: center.longitude + dLng },
  };
}

/**
 * 빠진 가게의 이전 후보: 상호(+지점) 검색 키가 같고 반경 안에 있는 영업 중 가게 중 가장 가까운 곳.
 * 이미 저장한 가게(excludeIds)는 후보에서 뺀다(옮기면 같은 가게가 두 번 저장된다).
 */
export async function findRelocation(
  gone: { id: string; nameKey: string; latitude: number; longitude: number },
  excludeIds: ReadonlySet<string>,
  db: Prisma.TransactionClient = prisma,
): Promise<Place | undefined> {
  const candidates = await db.store.findMany({
    where: {
      active: true,
      nameKey: gone.nameKey,
      id: { notIn: [gone.id, ...excludeIds] },
      ...boxAround(gone, RELOCATION_RADIUS_M),
    },
    select: STORE_SELECT,
    take: 20,
  });
  const nearest = candidates
    .map((store) => ({ store, distance: distanceMeters(gone, store) }))
    .filter(({ distance }) => distance <= RELOCATION_RADIUS_M)
    .sort((a, b) => a.distance - b.distance)[0];
  return nearest && recordToPlace(nearest.store);
}

/** 저장한 가게들의 변경 사항. 가게 번호별로, 바뀐 것이 있는 가게만 담는다. */
export async function storeChanges(
  rows: readonly { storeId: string | null; place: Place | null }[],
  ownerId: string,
): Promise<ReadonlyMap<string, StoreChange>> {
  const saved = new Map(
    rows.flatMap((r) => (r.storeId && r.place ? [[r.storeId, r.place]] : [])),
  );
  if (!saved.size) return new Map();
  const stores = await prisma.store.findMany({
    where: { id: { in: [...saved.keys()] } },
    select: STORE_SELECT,
  });
  const gone = stores.filter((s) => !s.active);
  // 이미 저장한 가게는 이전 후보에서 뺀다. 빠진 가게가 있을 때만 조회한다.
  const ownedIds = gone.length
    ? new Set(
        (
          await prisma.restaurant.findMany({
            where: { ownerId, storeId: { not: null } },
            select: { storeId: true },
          })
        ).flatMap((r) => (r.storeId ? [r.storeId] : [])),
      )
    : new Set<string>();
  const changes = new Map<string, StoreChange>();
  for (const store of stores) {
    if (!store.active) {
      const relocation = await findRelocation(store, ownedIds);
      changes.set(store.id, {
        missing: true,
        ...(relocation && { relocation }),
      });
      continue;
    }
    const latest = recordToPlace(store);
    if (snapshotDiffers(saved.get(store.id)!, latest))
      changes.set(store.id, { missing: false, latest });
  }
  return changes;
}
