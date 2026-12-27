"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  communityQueryKeys,
  createCommunityApi,
  type RegistrationApiError,
  type Review,
} from "@food-map/registration";
import { usePlaceSocial } from "../hooks/usePlaceSocial";
import { ReviewForm } from "./ReviewForm";

const api = createCommunityApi();

/** 장소 카드 아래의 공공 정보: 별점 평균, 키워드, 내 리뷰 쓰기, 모두의 리뷰 */
export function PlaceReviews({
  ownerId,
  placeId,
  operator,
}: {
  ownerId: string;
  placeId: string;
  /** 운영자면 남의 리뷰도 내릴 수 있다(등록된 기기 확인 필요). */
  operator: boolean;
}) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [writing, setWriting] = useState(false);
  const social = usePlaceSocial(ownerId, [placeId])?.[placeId];
  const me = useQuery({
    queryKey: communityQueryKeys.me(ownerId),
    queryFn: api.me,
    retry: false,
  });
  const reviews = useQuery({
    queryKey: communityQueryKeys.reviews(ownerId, placeId, page),
    queryFn: () => api.reviews(placeId, page),
    retry: false,
  });
  const refresh = () => {
    setPage(1);
    void client.invalidateQueries({
      queryKey: communityQueryKeys.reviewsAll(ownerId),
    });
    void client.invalidateQueries({
      queryKey: communityQueryKeys.socialAll(ownerId),
    });
  };
  const save = useMutation({
    mutationFn: (input: { rating: number; text: string }) =>
      api.saveReview(placeId, input),
    onSuccess: () => {
      setWriting(false);
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteReview(id),
    onSuccess: refresh,
  });
  const data = reviews.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <section className="place-reviews" aria-label="리뷰와 키워드">
      <div className="section-heading">
        <h3>리뷰 {data ? `${data.total}개` : ""}</h3>
        {social?.rating != null && (
          <span className="review-average">
            <span className="social-star" aria-hidden="true">
              ★
            </span>{" "}
            {social.rating.toFixed(1)}
          </span>
        )}
      </div>
      {!!social?.savedCount && (
        <p className="field-help">{social.savedCount}명이 저장했어요.</p>
      )}
      {!!social?.keywords.length && (
        <p className="review-keywords" aria-label="사람들이 붙인 키워드">
          {social.keywords.map((k) => (
            <span className="catalog-tag" key={`${k.kind}-${k.name}`}>
              #{k.name} {k.count}
            </span>
          ))}
        </p>
      )}

      {me.isSuccess && !me.data.nickname ? (
        <Link className="button button-secondary" href="/profile">
          닉네임 만들고 리뷰 쓰기
        </Link>
      ) : writing ? (
        <ReviewForm
          initial={data?.mine ?? null}
          pending={save.isPending}
          error={save.error?.message}
          onSubmit={(input) => save.mutate(input)}
          onCancel={() => {
            save.reset();
            setWriting(false);
          }}
        />
      ) : (
        <button
          type="button"
          className="button button-secondary"
          disabled={!data || !me.isSuccess}
          onClick={() => setWriting(true)}
        >
          {data?.mine ? "내 리뷰 고치기" : "리뷰 쓰기"}
        </button>
      )}

      {(reviews.isError || me.isError) && (
        <p className="feedback feedback-error" role="alert">
          {(reviews.error ?? me.error)?.message}
        </p>
      )}
      {remove.isError && (
        <p className="feedback feedback-error" role="alert">
          {remove.error.message}{" "}
          {(remove.error as RegistrationApiError).code ===
            "ADMIN_VERIFY_REQUIRED" && (
            <Link href="/admin/verify">기기 확인하기</Link>
          )}
        </p>
      )}
      {data?.total === 0 && (
        <p className="field-help">아직 리뷰가 없어요. 첫 리뷰를 남겨보세요.</p>
      )}
      <ul className="review-list">
        {data?.items.map((r) => (
          <ReviewItem
            key={r.id}
            review={r}
            canRemove={r.mine || operator}
            removing={remove.isPending}
            onRemove={() => remove.mutate(r.id)}
          />
        ))}
      </ul>
      {pages > 1 && (
        <nav className="review-pages" aria-label="리뷰 페이지">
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
    </section>
  );
}

function ReviewItem({
  review,
  canRemove,
  removing,
  onRemove,
}: {
  review: Review;
  canRemove: boolean;
  removing: boolean;
  onRemove: () => void;
}) {
  // 실수로 지우지 않게 같은 자리에서 한 번 더 묻는다.
  const [asking, setAsking] = useState(false);
  return (
    <li>
      <p className="review-head">
        <Link href={`/users/${encodeURIComponent(review.nickname)}`}>
          {review.nickname}
        </Link>
        <span aria-label={`별점 ${review.rating}점`}>
          <span className="social-star" aria-hidden="true">
            {"★".repeat(review.rating)}
          </span>
        </span>
        <time dateTime={review.updatedAt}>
          {new Date(review.updatedAt).toLocaleDateString("ko-KR")}
        </time>
      </p>
      {review.text && <p className="review-text">{review.text}</p>}
      {canRemove &&
        (asking ? (
          <span className="review-confirm">
            리뷰를 지울까요? 되돌릴 수 없어요.
            <button
              type="button"
              className="text-button"
              disabled={removing}
              onClick={onRemove}
            >
              지우기
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => setAsking(false)}
            >
              취소
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="text-button"
            onClick={() => setAsking(true)}
          >
            {review.mine ? "삭제" : "운영자 삭제"}
          </button>
        ))}
    </li>
  );
}
