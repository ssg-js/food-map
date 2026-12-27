import { Prisma } from "@prisma/client";
import {
  nicknameError,
  nicknameKey,
  normalizeNickname,
  type CategoryKind,
  type FollowedPlaces,
  type MapViewport,
  type MyProfile,
  type Place,
  type PlaceSocial,
  type PopularPlaces,
  type PublicProfile,
  type Review,
  type ReviewPage,
  type SharedPlacePage,
} from "@food-map/registration";
import { catalogSelect, storedPlace } from "./catalog";
import { CatalogError } from "./personal-catalog";
import { prisma } from "./prisma";
import { recordToPlace } from "./public-data/store-index";

/**
 * 공공지도 조회·변경. docs/features/public-map.md
 * 다른 사람에게 보이는 값은 이 파일에서만 만든다. 로그인 아이디·내부 계정 id는 응답에 넣지 않는다.
 */
export const REVIEW_PAGE_SIZE = 10;
const SHARED_PAGE_SIZE = 20;
const FOLLOWED_PLACE_LIMIT = 100;
const POPULAR_PLACE_LIMIT = 100;
/** 여러 사람이 같은 가게를 저장했을 수 있어 가게 한도보다 넉넉히 읽는다. */
const FOLLOWED_ROW_LIMIT = 400;
const KEYWORDS_PER_PLACE = 8;

/** 저장 목록이 공개되는 계정. 관리자 계정은 서비스 테스트용이라 공공지도에 넣지 않는다. */
const publicOwner = {
  role: "USER",
  publicSaves: true,
} satisfies Prisma.UserWhereInput;
/** 리뷰가 보이는 작성자(격리된 계정 제외) */
const visibleAuthor = {
  role: { in: ["USER", "OPERATOR"] },
  nickname: { not: null },
} satisfies Prisma.UserWhereInput;

export const emptySocial = (): PlaceSocial => ({
  rating: null,
  reviewCount: 0,
  savedCount: 0,
  keywords: [],
});

/** 가게별 별점 평균·리뷰 수·저장한 사람 수·키워드. 가게 수와 상관없이 쿼리 3번이다. */
export async function placeSocial(
  ids: readonly string[],
): Promise<Record<string, PlaceSocial>> {
  const result: Record<string, PlaceSocial> = Object.fromEntries(
    ids.map((id) => [id, emptySocial()]),
  );
  if (!ids.length) return result;
  const storeId = { in: [...ids] };
  const [ratings, saves, keywords] = await prisma.$transaction([
    prisma.review.groupBy({
      by: ["storeId"],
      where: { storeId, user: visibleAuthor },
      orderBy: { storeId: "asc" },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.restaurant.groupBy({
      by: ["storeId"],
      where: { storeId, owner: publicOwner },
      orderBy: { storeId: "asc" },
      _count: { _all: true },
    }),
    prisma.$queryRaw<
      { storeId: string; name: string; kind: CategoryKind; count: number }[]
    >`
      SELECT r."storeId", c."name", c."kind"::text AS "kind",
             COUNT(DISTINCT c."ownerId")::int AS "count"
      FROM "Restaurant" r
      JOIN "User" u ON u."id" = r."ownerId"
      JOIN "RestaurantCategory" rc ON rc."restaurantId" = r."id"
      JOIN "Category" c ON c."id" = rc."categoryId"
      WHERE r."storeId" IN (${Prisma.join([...ids])})
        AND u."role" = 'USER' AND u."publicSaves" = true
        AND c."kind" <> 'UNCLASSIFIED'
      GROUP BY r."storeId", c."name", c."kind"
      ORDER BY "count" DESC, c."name"`,
  ]);
  for (const row of ratings) {
    const count = row._count as { _all: number };
    result[row.storeId].rating = Math.round((row._avg?.rating ?? 0) * 10) / 10;
    result[row.storeId].reviewCount = count._all;
  }
  for (const row of saves)
    if (row.storeId)
      result[row.storeId].savedCount = (row._count as { _all: number })._all;
  for (const { storeId: id, ...keyword } of keywords)
    if (result[id].keywords.length < KEYWORDS_PER_PLACE)
      result[id].keywords.push(keyword);
  return result;
}

const reviewSelect = {
  id: true,
  userId: true,
  rating: true,
  text: true,
  updatedAt: true,
  user: { select: { nickname: true } },
} satisfies Prisma.ReviewSelect;
type ReviewRow = Prisma.ReviewGetPayload<{ select: typeof reviewSelect }>;
const toReview = (row: ReviewRow, viewerId: string): Review => ({
  id: row.id,
  nickname: row.user.nickname ?? "",
  rating: row.rating,
  text: row.text,
  updatedAt: row.updatedAt.toISOString(),
  mine: row.userId === viewerId,
});

export async function listReviews(
  storeId: string,
  viewerId: string,
  page: number,
): Promise<ReviewPage> {
  const where = { storeId, user: visibleAuthor };
  const [rows, total, mine] = await prisma.$transaction([
    prisma.review.findMany({
      where,
      select: reviewSelect,
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * REVIEW_PAGE_SIZE,
      take: REVIEW_PAGE_SIZE,
    }),
    prisma.review.count({ where }),
    prisma.review.findUnique({
      where: { userId_storeId: { userId: viewerId, storeId } },
      select: reviewSelect,
    }),
  ]);
  return {
    items: rows.map((r) => toReview(r, viewerId)),
    total,
    page,
    pageSize: REVIEW_PAGE_SIZE,
    mine: mine && toReview(mine, viewerId),
  };
}

/** 이미 아는 가게인지(적재된 가게 또는 누군가 저장한 가게). 모르면 호출하는 쪽이 공공데이터로 확인한다. */
export async function knownStore(storeId: string): Promise<boolean> {
  if (
    await prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true },
    })
  )
    return true;
  return !!(await prisma.restaurant.findFirst({
    where: { storeId },
    select: { id: true },
  }));
}

export async function requireNickname(userId: string) {
  const me = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { nickname: true },
  });
  if (!me.nickname)
    throw new CatalogError("먼저 프로필에서 닉네임을 만들어주세요.", 409);
}

/** 가게마다 한 사람이 리뷰 하나. 다시 쓰면 고친다. */
export async function saveReview(
  userId: string,
  storeId: string,
  input: { rating: number; text: string },
): Promise<Review> {
  const row = await prisma.review.upsert({
    where: { userId_storeId: { userId, storeId } },
    create: { userId, storeId, ...input },
    update: input,
    select: reviewSelect,
  });
  return toReview(row, userId);
}

export async function myProfile(userId: string): Promise<MyProfile> {
  const me = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      nickname: true,
      publicSaves: true,
      _count: { select: { followers: true } },
      following: {
        where: { followee: visibleAuthor },
        select: { followee: { select: { nickname: true } } },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  return {
    nickname: me.nickname,
    publicSaves: me.publicSaves,
    followers: me._count.followers,
    following: me.following.flatMap((f) => f.followee.nickname ?? []),
  };
}

export async function updateProfile(
  user: { id: string; username?: string | null },
  input: { nickname?: string; publicSaves?: boolean },
): Promise<MyProfile> {
  const data: Prisma.UserUpdateInput = {};
  if (input.nickname !== undefined) {
    const problem = nicknameError(input.nickname, user.username);
    if (problem) throw new CatalogError(problem, 400);
    data.nickname = normalizeNickname(input.nickname);
    data.nicknameKey = nicknameKey(input.nickname);
  }
  if (input.publicSaves !== undefined) data.publicSaves = input.publicSaves;
  try {
    await prisma.user.update({ where: { id: user.id }, data });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new CatalogError("이미 다른 사람이 쓰는 닉네임이에요.", 409);
    throw e;
  }
  return myProfile(user.id);
}

async function findPerson(nickname: string) {
  const person = await prisma.user.findFirst({
    where: { ...visibleAuthor, nicknameKey: nicknameKey(nickname) },
    select: { id: true, nickname: true, role: true, publicSaves: true },
  });
  if (!person) throw new CatalogError("사용자를 찾을 수 없어요.", 404);
  return {
    ...person,
    nickname: person.nickname!,
    shares: person.role === "USER" && person.publicSaves,
  };
}

const sharedSaves = (ownerId: string) => ({
  ownerId,
  owner: publicOwner,
  storeId: { not: null },
});

export async function publicProfile(
  nickname: string,
  viewerId: string,
): Promise<PublicProfile> {
  const p = await findPerson(nickname);
  const [followers, followingCount, reviewCount, mine, savedCount] =
    await prisma.$transaction([
      prisma.follow.count({ where: { followeeId: p.id } }),
      prisma.follow.count({ where: { followerId: p.id } }),
      prisma.review.count({ where: { userId: p.id } }),
      prisma.follow.count({
        where: { followerId: viewerId, followeeId: p.id },
      }),
      prisma.restaurant.count({ where: sharedSaves(p.id) }),
    ]);
  return {
    nickname: p.nickname,
    me: p.id === viewerId,
    followers,
    followingCount,
    reviewCount,
    isFollowing: mine > 0,
    publicSaves: p.shares,
    savedCount,
  };
}

export async function publicPlaces(
  nickname: string,
  page: number,
): Promise<SharedPlacePage> {
  const p = await findPerson(nickname);
  const where = sharedSaves(p.id);
  const [rows, total] = await prisma.$transaction([
    prisma.restaurant.findMany({
      where,
      select: catalogSelect,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * SHARED_PAGE_SIZE,
      take: SHARED_PAGE_SIZE,
    }),
    prisma.restaurant.count({ where }),
  ]);
  return {
    items: rows.flatMap((row) => {
      const place = storedPlace(row);
      return place
        ? [{ place, keywords: keywordNames(row), nicknames: [p.nickname] }]
        : [];
    }),
    total,
    page,
    pageSize: SHARED_PAGE_SIZE,
  };
}

const keywordNames = (row: {
  categories: { category: { name: string; kind: string } }[];
}) =>
  row.categories.flatMap(({ category }) =>
    category.kind === "UNCLASSIFIED" ? [] : [category.name],
  );

export async function setFollow(
  viewerId: string,
  nickname: string,
  on: boolean,
): Promise<PublicProfile> {
  const p = await findPerson(nickname);
  if (p.id === viewerId)
    throw new CatalogError("나를 팔로우할 수는 없어요.", 400);
  const pair = { followerId: viewerId, followeeId: p.id };
  if (on)
    await prisma.follow.createMany({ data: [pair], skipDuplicates: true });
  else await prisma.follow.deleteMany({ where: pair });
  return publicProfile(nickname, viewerId);
}

/** 팔로우한 사람들이 저장한 맛집 중 지도 범위 안의 것. 같은 가게는 하나로 묶는다. */
export async function followedPlaces(
  viewerId: string,
  bounds: MapViewport,
): Promise<FollowedPlaces> {
  const rows = await prisma.restaurant.findMany({
    where: {
      storeId: { not: null },
      latitude: { gte: bounds.south, lte: bounds.north },
      longitude: { gte: bounds.west, lte: bounds.east },
      owner: {
        ...publicOwner,
        nickname: { not: null },
        followers: { some: { followerId: viewerId } },
      },
    },
    select: { ...catalogSelect, owner: { select: { nickname: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: FOLLOWED_ROW_LIMIT,
  });
  const byStore = new Map<string, FollowedPlaces["items"][number]>();
  for (const row of rows) {
    const place = storedPlace(row);
    if (!place) continue;
    const item = byStore.get(place.placeId) ?? {
      place,
      keywords: [],
      nicknames: [],
    };
    item.nicknames.push(row.owner.nickname!);
    item.keywords = [...new Set([...item.keywords, ...keywordNames(row)])];
    byStore.set(place.placeId, item);
  }
  const items = [...byStore.values()];
  return {
    items: items.slice(0, FOLLOWED_PLACE_LIMIT),
    capped:
      items.length > FOLLOWED_PLACE_LIMIT || rows.length === FOLLOWED_ROW_LIMIT,
  };
}

/**
 * 지도를 열면 바로 보이는 맛집: 범위 안에서 공개로 저장됐거나 리뷰가 있는 가게(내 저장은 비공개여도 나에게는 보인다).
 * 리뷰가 있는 곳 → 기록이 많은 곳 순이고, 같으면 가게 번호의 해시 순이라 한 동네에 몰리지 않는다.
 */
export async function popularPlaces(
  viewerId: string,
  bounds: MapViewport,
): Promise<PopularPlaces> {
  const ranked = await prisma.$queryRaw<{ id: string }[]>`
    WITH saved AS (
      SELECT r."storeId" AS id, COUNT(*) AS n
      FROM "Restaurant" r JOIN "User" u ON u."id" = r."ownerId"
      WHERE r."storeId" IS NOT NULL AND r."name" IS NOT NULL
        AND r."latitude" BETWEEN ${bounds.south} AND ${bounds.north}
        AND r."longitude" BETWEEN ${bounds.west} AND ${bounds.east}
        AND ((u."role" = 'USER' AND u."publicSaves" = true) OR u."id" = ${viewerId})
      GROUP BY r."storeId"
    ), reviewed AS (
      SELECT v."storeId" AS id, COUNT(*) AS n
      FROM "Review" v JOIN "User" u ON u."id" = v."userId"
      WHERE u."nickname" IS NOT NULL AND u."role" IN ('USER', 'OPERATOR')
      GROUP BY v."storeId"
    ), candidates AS (
      SELECT id FROM saved
      UNION
      SELECT s."id" FROM reviewed JOIN "Store" s ON s."id" = reviewed.id
      WHERE s."active" = true
        AND s."latitude" BETWEEN ${bounds.south} AND ${bounds.north}
        AND s."longitude" BETWEEN ${bounds.west} AND ${bounds.east}
    )
    SELECT c.id FROM candidates c
    LEFT JOIN saved ON saved.id = c.id
    LEFT JOIN reviewed ON reviewed.id = c.id
    ORDER BY (reviewed.n IS NOT NULL) DESC,
      COALESCE(reviewed.n, 0) + COALESCE(saved.n, 0) DESC, md5(c.id)
    LIMIT ${POPULAR_PLACE_LIMIT + 1}`;
  const ids = ranked.slice(0, POPULAR_PLACE_LIMIT).map((r) => r.id);
  const [rows, stores, social] = await Promise.all([
    prisma.restaurant.findMany({
      where: {
        storeId: { in: ids },
        name: { not: null },
        OR: [{ owner: publicOwner }, { ownerId: viewerId }],
      },
      distinct: ["storeId"],
      orderBy: [{ storeId: "asc" }, { updatedAt: "desc" }],
      select: catalogSelect,
    }),
    prisma.store.findMany({ where: { id: { in: ids }, active: true } }),
    placeSocial(ids),
  ]);
  // 적재된 최신 가게 정보를 먼저 쓰고, 없으면 저장할 때 남긴 정보를 쓴다.
  const places = new Map<string, Place>();
  for (const row of rows) {
    const place = storedPlace(row);
    if (place) places.set(place.placeId, place);
  }
  for (const store of stores) places.set(store.id, recordToPlace(store));
  return {
    items: ids.flatMap((id) => {
      const place = places.get(id);
      return place ? [{ place, social: social[id] }] : [];
    }),
    capped: ranked.length > POPULAR_PLACE_LIMIT,
  };
}
