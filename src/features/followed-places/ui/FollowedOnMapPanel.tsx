"use client";
import { PLACE_DATA_CREDIT, type Place } from "@food-map/registration";
import type { FollowedOnMap } from "../hooks/useFollowedOnMap";

/** 팔로우한 사람들이 저장한 맛집 목록(지금 지도 범위). 누르면 장소 카드가 열린다. */
export function FollowedOnMapPanel({
  followed,
  onSelect,
  onHover,
}: {
  followed: FollowedOnMap;
  onSelect: (place: Place) => void;
  onHover: (placeId: string | null) => void;
}) {
  const { list } = followed;
  if (list.isPending)
    return (
      <div className="loading-state" role="status">
        <span className="spinner" />
        팔로우한 사람들의 맛집을 불러오고 있어요
      </div>
    );
  if (list.isError)
    return (
      <div className="feedback feedback-error" role="alert">
        <span>{list.error.message}</span>
        <button
          type="button"
          className="text-button"
          onClick={() => void list.refetch()}
        >
          다시 시도
        </button>
      </div>
    );
  if (!list.data.items.length)
    return (
      <div className="empty-state compact" role="status">
        <h3>이 지도 안에는 없어요</h3>
        <p>
          지도를 옮기거나, 가게 리뷰에서 입맛이 맞는 사람의 닉네임을 눌러
          팔로우해보세요.
        </p>
      </div>
    );
  return (
    <div className="saved-on-map">
      {list.data.capped && (
        <p className="search-capped" role="note">
          일부만 보여요. 지도를 확대하면 더 정확해요.
        </p>
      )}
      <ul className="candidate-list">
        {list.data.items.map(({ place, keywords, nicknames }) => (
          <li
            key={place.placeId}
            onMouseEnter={() => onHover(place.placeId)}
            onMouseLeave={() => onHover(null)}
          >
            <button
              type="button"
              className="candidate-row saved-row"
              onClick={() => onSelect(place)}
              onFocus={() => onHover(place.placeId)}
              onBlur={() => onHover(null)}
            >
              <span className="candidate-copy">
                <span className="candidate-name">{place.name}</span>
                <span className="candidate-address">{place.address}</span>
                <span className="candidate-category">
                  {nicknames[0]}님
                  {nicknames.length > 1 && ` 외 ${nicknames.length - 1}명`}이
                  저장
                </span>
                <span className="saved-row-tags">
                  {keywords.map((name) => (
                    <span className="catalog-tag" key={name}>
                      {name}
                    </span>
                  ))}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="provider-credit">가게 정보 제공 {PLACE_DATA_CREDIT}</p>
    </div>
  );
}
