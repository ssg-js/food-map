"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  PLACE_DATA_CREDIT,
  communityQueryKeys,
  createCommunityApi,
} from "@food-map/registration";

const api = createCommunityApi();

/** 닉네임으로 보는 공개 프로필: 팔로워 수, 팔로우 버튼, 공개한 저장 목록 */
export function PublicProfileView({
  ownerId,
  nickname,
}: {
  /** 보고 있는 내 계정 */
  ownerId: string;
  nickname: string;
}) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const profile = useQuery({
    queryKey: communityQueryKeys.user(ownerId, nickname),
    queryFn: () => api.user(nickname),
    retry: false,
  });
  const places = useQuery({
    queryKey: communityQueryKeys.userPlaces(ownerId, nickname, page),
    queryFn: () => api.userPlaces(nickname, page),
    enabled: !!profile.data?.publicSaves,
    retry: false,
    placeholderData: (previous) => previous,
  });
  const follow = useMutation({
    mutationFn: (on: boolean) => api.follow(nickname, on),
    onSuccess: (next) => {
      client.setQueryData(communityQueryKeys.user(ownerId, nickname), next);
      void client.invalidateQueries({
        queryKey: communityQueryKeys.me(ownerId),
      });
      void client.invalidateQueries({
        queryKey: communityQueryKeys.followed(ownerId, null).slice(0, -1),
      });
    },
  });
  if (profile.isPending)
    return (
      <div className="loading-state" role="status">
        <span className="spinner" />
        프로필을 불러오고 있어요
      </div>
    );
  if (profile.isError)
    return (
      <p className="feedback feedback-error" role="alert">
        {profile.error.message}
      </p>
    );
  const p = profile.data;
  const pages = places.data
    ? Math.max(1, Math.ceil(places.data.total / places.data.pageSize))
    : 1;
  return (
    <div className="profile-panel">
      <section className="profile-section">
        <dl className="profile-stats">
          <div>
            <dt>팔로워</dt>
            <dd>{p.followers}명</dd>
          </div>
          <div>
            <dt>팔로잉</dt>
            <dd>{p.followingCount}명</dd>
          </div>
          <div>
            <dt>리뷰</dt>
            <dd>{p.reviewCount}개</dd>
          </div>
        </dl>
        {p.me ? (
          <Link className="button button-secondary" href="/profile">
            내 프로필 고치기
          </Link>
        ) : (
          <button
            type="button"
            className={`button ${p.isFollowing ? "button-secondary" : "button-primary"}`}
            aria-pressed={p.isFollowing}
            disabled={follow.isPending}
            onClick={() => follow.mutate(!p.isFollowing)}
          >
            {p.isFollowing ? "팔로우 취소" : "팔로우"}
          </button>
        )}
        {p.isFollowing && (
          <p className="field-help">
            지도에서 &quot;팔로잉&quot; 칩을 누르면 {p.nickname}님의 맛집이
            보여요.
          </p>
        )}
        {follow.isError && (
          <p className="feedback feedback-error" role="alert">
            {follow.error.message}
          </p>
        )}
      </section>
      <section className="profile-section">
        <h2>저장한 맛집 {p.publicSaves ? `${p.savedCount}곳` : ""}</h2>
        {!p.publicSaves && (
          <p className="field-help">저장 목록을 공개하지 않은 사용자예요.</p>
        )}
        {places.isError && (
          <p className="feedback feedback-error" role="alert">
            {places.error.message}
          </p>
        )}
        <ul className="profile-places">
          {places.data?.items.map(({ place, keywords }) => (
            <li key={place.placeId}>
              <strong>{place.name}</strong>
              <span className="candidate-address">{place.address}</span>
              <span className="saved-row-tags">
                {keywords.map((name) => (
                  <span className="catalog-tag" key={name}>
                    {name}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
        {pages > 1 && (
          <nav className="review-pages" aria-label="맛집 목록 페이지">
            <button
              type="button"
              className="text-button"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              이전
            </button>
            <span>
              {page} / {pages}
            </span>
            <button
              type="button"
              className="text-button"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              다음
            </button>
          </nav>
        )}
        {!!places.data?.items.length && (
          <p className="provider-credit">가게 정보 제공 {PLACE_DATA_CREDIT}</p>
        )}
      </section>
    </div>
  );
}
