"use client";
import {
  PLACE_DATA_CREDIT,
  STORE_MISSING_NOTICE,
  STORE_RELOCATION_NOTICE,
  STORE_UPDATED_NOTICE,
  type Place,
} from "@food-map/registration";
import type { SavedOnMap } from "../hooks/useSavedOnMap";

/**
 * 카테고리 칩을 골랐을 때 지도 아래(데스크톱은 왼쪽) 시트에 나오는 "내 맛집" 목록.
 * 지금 지도 범위 안의 저장 맛집을 보여주고, 누르면 장소 카드가 열린다.
 */
export function SavedOnMapPanel({
  saved,
  onSelect,
  onHover,
}: {
  saved: SavedOnMap;
  onSelect: (place: Place) => void;
  onHover: (placeId: string | null) => void;
}) {
  const { list } = saved;
  return (
    <div className="saved-on-map">
      {list.isPending && (
        <div className="loading-state" role="status">
          <span className="spinner" />
          저장한 맛집을 불러오고 있어요
        </div>
      )}
      {list.isError && (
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
      )}
      {list.isSuccess &&
        (saved.total === 0 ? (
          <div className="empty-state compact" role="status">
            {saved.overall > 0 ? (
              <>
                <h3>이 지도 안에는 없어요</h3>
                <p>
                  고른 카테고리의 맛집이 전체 {saved.overall}곳 있어요. 지도를
                  옮기거나 줄여보세요.
                </p>
              </>
            ) : (
              <>
                <h3>조건에 맞는 맛집이 없어요</h3>
                <p>
                  다른 카테고리를 고르거나, 장소를 검색해 이 카테고리로
                  저장해보세요.
                </p>
              </>
            )}
          </div>
        ) : (
          <>
            {saved.total > saved.pageSize && (
              <p className="search-capped" role="note">
                이 지도 안 {saved.total}곳 중 최근 저장한 {saved.pageSize}곳만
                보여요. 지도를 확대하면 더 정확해요.
              </p>
            )}
            <ul className="candidate-list">
              {saved.saved.map(({ restaurant, place }) => (
                <li
                  key={restaurant.id}
                  onMouseEnter={() =>
                    onHover(restaurant.placeId ?? restaurant.id)
                  }
                  onMouseLeave={() => onHover(null)}
                >
                  <button
                    type="button"
                    className="candidate-row saved-row"
                    disabled={!place}
                    onClick={() => place && onSelect(place)}
                    onFocus={() => onHover(restaurant.placeId ?? restaurant.id)}
                    onBlur={() => onHover(null)}
                  >
                    <span className="candidate-copy">
                      <span className="candidate-name">
                        {place?.name ??
                          "이전 Google 장소 · 다시 저장이 필요해요"}
                      </span>
                      <span className="candidate-address">
                        {place?.address}
                      </span>
                      {restaurant.storeMissing && (
                        <span className="store-missing">
                          {STORE_MISSING_NOTICE}
                        </span>
                      )}
                      {(restaurant.relocation || restaurant.latestPlace) && (
                        <span className="store-missing">
                          {restaurant.relocation
                            ? STORE_RELOCATION_NOTICE
                            : STORE_UPDATED_NOTICE}{" "}
                          저장한 맛집 목록에서 반영할 수 있어요.
                        </span>
                      )}
                      <span className="saved-row-tags">
                        {restaurant.categories.map((c) => (
                          <span className="catalog-tag" key={c.id}>
                            {c.name}
                          </span>
                        ))}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="provider-credit">
              가게 정보 제공 {PLACE_DATA_CREDIT}
            </p>
          </>
        ))}
    </div>
  );
}
