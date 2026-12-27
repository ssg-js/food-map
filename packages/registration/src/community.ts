import { RegistrationApiError, type CategoryKind, type Place } from "./api";
import { personalQueryKeys } from "./personal-query-keys";
import { sessionHeaders } from "./session";
import type { MapViewport } from "./viewport";

/**
 * 공공지도 계약: 닉네임, 가게 리뷰·별점·키워드, 팔로우. 화면과 서버가 같은 규칙을 쓴다.
 * 문서: docs/features/public-map.md
 */
export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 12;
export const NICKNAME_HINT = `한글·영문·숫자·밑줄 ${NICKNAME_MIN_LENGTH}~${NICKNAME_MAX_LENGTH}자`;
export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const REVIEW_TEXT_MAX_LENGTH = 500;
/** 한 번에 물어볼 수 있는 가게 수(같은 건물 가게 최대 수와 같다) */
export const SOCIAL_IDS_LIMIT = 100;
export const PUBLIC_SAVES_NOTICE =
  "저장한 맛집과 카테고리 이름(방문 목적 포함)은 기본으로 공개돼요. 내 프로필에서 언제든 끌 수 있어요.";

const NICKNAME_PATTERN = /^[가-힣a-zA-Z0-9_]+$/;
/** 운영자로 오해할 수 있는 이름 */
const RESERVED = [
  "관리자",
  "운영자",
  "운영팀",
  "맛집지도",
  "admin",
  "operator",
];

export const normalizeNickname = (value: string) =>
  value.normalize("NFC").trim();
/** 중복 비교용: 대소문자만 다른 닉네임은 같은 것으로 본다. */
export const nicknameKey = (value: string) =>
  normalizeNickname(value).toLowerCase();

/** 닉네임의 문제. 없으면 null. username을 넘기면 로그인 아이디와 같은 닉네임을 막는다. */
export function nicknameError(
  value: string,
  username?: string | null,
): string | null {
  const nickname = normalizeNickname(value);
  if (
    nickname.length < NICKNAME_MIN_LENGTH ||
    nickname.length > NICKNAME_MAX_LENGTH ||
    !NICKNAME_PATTERN.test(nickname)
  )
    return `닉네임은 ${NICKNAME_HINT}로 입력해주세요.`;
  const key = nicknameKey(nickname);
  if (RESERVED.some((word) => key.includes(word)))
    return "운영자로 보일 수 있는 닉네임은 쓸 수 없어요.";
  if (username && key === username.toLowerCase())
    return "로그인 아이디와 다른 닉네임을 써주세요. 닉네임은 모두에게 보여요.";
  return null;
}

export interface PlaceKeyword {
  name: string;
  kind: CategoryKind;
  /** 이 이름으로 분류한 사람 수 */
  count: number;
}
export interface PlaceSocial {
  /** 별점 평균(소수 첫째 자리). 리뷰가 없으면 null */
  rating: number | null;
  reviewCount: number;
  savedCount: number;
  keywords: PlaceKeyword[];
}
export interface Review {
  id: string;
  nickname: string;
  rating: number;
  text: string;
  updatedAt: string;
  mine: boolean;
}
export interface ReviewPage {
  items: Review[];
  total: number;
  page: number;
  pageSize: number;
  mine: Review | null;
}
export interface MyProfile {
  nickname: string | null;
  publicSaves: boolean;
  followers: number;
  following: string[];
}
export interface PublicProfile {
  nickname: string;
  me: boolean;
  followers: number;
  followingCount: number;
  reviewCount: number;
  isFollowing: boolean;
  /** 저장 목록을 공개했는지. false면 목록은 비어 있다. */
  publicSaves: boolean;
  savedCount: number;
}
export interface SharedPlace {
  place: Place;
  keywords: string[];
  /** 이 가게를 저장한 사람의 닉네임(내가 팔로우한 사람만) */
  nicknames: string[];
}
export interface SharedPlacePage {
  items: SharedPlace[];
  total: number;
  page: number;
  pageSize: number;
}
export interface FollowedPlaces {
  items: SharedPlace[];
  /** 지도 범위에 더 있는데 한도까지만 돌려줬는지 */
  capped: boolean;
}

export interface PopularPlaces {
  items: { place: Place; social: PlaceSocial }[];
  /** 지도 범위에 더 있는데 한도까지만 돌려줬는지 */
  capped: boolean;
}

export const communityQueryKeys = {
  // 저장하면 바로 핀이 생기도록 catalog 아래에 둔다.
  popular: (ownerId: string, viewport: MapViewport | null) =>
    [...personalQueryKeys.catalog(ownerId), "popular", viewport] as const,
  // 저장·카테고리가 바뀌면 catalog 전체가 무효화되므로 키워드·저장 수도 함께 새로 불러온다.
  social: (ownerId: string, ids: readonly string[]) =>
    [...personalQueryKeys.catalog(ownerId), "social", ...ids] as const,
  socialAll: (ownerId: string) =>
    [...personalQueryKeys.catalog(ownerId), "social"] as const,
  reviews: (ownerId: string, placeId: string, page: number) =>
    [...personalQueryKeys.all(ownerId), "reviews", placeId, page] as const,
  reviewsAll: (ownerId: string) =>
    [...personalQueryKeys.all(ownerId), "reviews"] as const,
  me: (ownerId: string) =>
    [...personalQueryKeys.all(ownerId), "profile"] as const,
  user: (ownerId: string, nickname: string) =>
    [...personalQueryKeys.all(ownerId), "user", nickname] as const,
  userPlaces: (ownerId: string, nickname: string, page: number) =>
    [
      ...personalQueryKeys.all(ownerId),
      "user",
      nickname,
      "places",
      page,
    ] as const,
  followed: (ownerId: string, viewport: MapViewport | null) =>
    [...personalQueryKeys.all(ownerId), "followed", viewport] as const,
};

export function createCommunityApi(
  baseUrl = "",
  fetcher: typeof fetch = fetch,
) {
  async function call<T>(path: string, method = "GET", body?: unknown) {
    let response: Response;
    try {
      response = await fetcher(`${baseUrl}${path}`, {
        method,
        cache: "no-store",
        headers: {
          ...sessionHeaders(),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new RegistrationApiError("인터넷 연결을 확인해주세요.", 0);
    }
    const data = await response.json().catch(() => null);
    if (!response.ok)
      throw new RegistrationApiError(
        data?.message ?? "요청을 처리하지 못했어요.",
        response.status,
        data?.code,
      );
    return data as T;
  }
  const user = (nickname: string) =>
    `/api/users/${encodeURIComponent(nickname)}`;
  return {
    social: (ids: readonly string[]) =>
      call<Record<string, PlaceSocial>>(
        `/api/places/social?${new URLSearchParams({ ids: ids.join(",") })}`,
      ),
    reviews: (placeId: string, page = 1) =>
      call<ReviewPage>(
        `/api/places/${encodeURIComponent(placeId)}/reviews?page=${page}`,
      ),
    saveReview: (placeId: string, input: { rating: number; text: string }) =>
      call<Review>(
        `/api/places/${encodeURIComponent(placeId)}/reviews`,
        "PUT",
        input,
      ),
    deleteReview: (id: string) =>
      call<{ ok: true }>(`/api/reviews/${encodeURIComponent(id)}`, "DELETE"),
    me: () => call<MyProfile>("/api/profile"),
    updateMe: (input: { nickname?: string; publicSaves?: boolean }) =>
      call<MyProfile>("/api/profile", "PATCH", input),
    user: (nickname: string) => call<PublicProfile>(user(nickname)),
    userPlaces: (nickname: string, page = 1) =>
      call<SharedPlacePage>(`${user(nickname)}/restaurants?page=${page}`),
    follow: (nickname: string, on: boolean) =>
      call<PublicProfile>(`${user(nickname)}/follow`, on ? "PUT" : "DELETE"),
    popular: (viewport: MapViewport) =>
      call<PopularPlaces>(
        `/api/places/popular?${new URLSearchParams({ bounds: JSON.stringify(viewport) })}`,
      ),
    followed: (viewport: MapViewport) =>
      call<FollowedPlaces>(
        `/api/following/restaurants?${new URLSearchParams({ bounds: JSON.stringify(viewport) })}`,
      ),
  };
}
