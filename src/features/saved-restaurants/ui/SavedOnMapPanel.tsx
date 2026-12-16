"use client";
import { useState } from "react";
import {
  PLACE_DATA_CREDIT,
  STORE_MISSING_NOTICE,
  STORE_RELOCATION_NOTICE,
  STORE_UPDATED_NOTICE,
  type Category,
  type Place,
} from "@food-map/registration";
import {
  SAVED_SEARCH_MAX_LENGTH,
  type FilterGroup,
  type SavedOnMap,
} from "../hooks/useSavedOnMap";

const GROUPS: readonly {
  group: FilterGroup;
  kind: Category["kind"];
  title: string;
}[] = [
  { group: "purpose", kind: "PURPOSE", title: "방문 목적" },
  { group: "food", kind: "FOOD", title: "음식 종류" },
  { group: "dish", kind: "DISH", title: "대표 메뉴" },
];

/**
 * 지도 화면의 "내 맛집" 탭.
 * 카테고리 칩으로 저장한 맛집을 거르고, 목록과 지도 핀으로 보여준다. 장소를 누르면 장소 카드가 열린다.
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
  const { list, categories } = saved;
  const [draft, setDraft] = useState(saved.search);
  const narrowed = saved.activeCount > 0 || saved.search !== "";
  return (
    <div className="saved-on-map">
      <form
        role="search"
        aria-label="내 맛집 검색"
        className="saved-search"
        onSubmit={(e) => {
          e.preventDefault();
          saved.submitSearch(draft);
        }}
      >
        <label htmlFor="saved-on-map-query">가게·카테고리 이름으로 찾기</label>
        <div className="input-row">
          <input
            id="saved-on-map-query"
            className="catalog-input"
            type="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={SAVED_SEARCH_MAX_LENGTH}
            placeholder="예: 돈카츠, 데이트"
          />
          <button className="button button-primary">찾기</button>
        </div>
        {saved.search && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setDraft("");
              saved.submitSearch("");
            }}
          >
            ‘{saved.search}’ 검색 지우기
          </button>
        )}
      </form>
      <section aria-label="카테고리로 거르기" className="saved-filters">
        {GROUPS.map(({ group, kind, title }) => {
          const items = categories?.filter((c) => c.kind === kind) ?? [];
          if (!items.length) return null;
          return (
            <div key={group} className="saved-filter-group">
              <h3>{title}</h3>
              <div
                className="category-chips"
                role="group"
                aria-label={`${title} 필터`}
              >
                {items.map((c) => {
                  const on = saved.filters[group].includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`category-chip${on ? " is-selected" : ""}`}
                      aria-pressed={on}
                      onClick={() => saved.toggle(group, c.id)}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        {saved.activeCount > 0 && (
          <button type="button" className="text-button" onClick={saved.clear}>
            필터 {saved.activeCount}개 해제
          </button>
        )}
      </section>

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
      {list.isSuccess && (
        <>
          <div className="section-heading">
            <h2>
              내 맛집 <span>{saved.total}곳</span>
            </h2>
            {saved.pageCount > 1 && (
              <span className="small-muted">
                {saved.page} / {saved.pageCount} 페이지
              </span>
            )}
          </div>
          {saved.total === 0 ? (
            <div className="empty-state compact" role="status">
              {narrowed ? (
                <>
                  <h3>조건에 맞는 맛집이 없어요</h3>
                  <p>검색어나 필터를 줄이거나 다른 카테고리를 골라보세요.</p>
                </>
              ) : (
                <>
                  <h3>아직 저장한 맛집이 없어요</h3>
                  <p>장소 찾기에서 맛집을 골라 카테고리와 함께 저장해보세요.</p>
                </>
              )}
            </div>
          ) : (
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
          )}
          {saved.pageCount > 1 && (
            <nav className="saved-pager" aria-label="내 맛집 페이지">
              <button
                type="button"
                className="button button-secondary"
                disabled={saved.page <= 1 || list.isFetching}
                onClick={() => saved.setPage(saved.page - 1)}
              >
                이전
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={saved.page >= saved.pageCount || list.isFetching}
                onClick={() => saved.setPage(saved.page + 1)}
              >
                다음
              </button>
            </nav>
          )}
          <p className="provider-credit">가게 정보 제공 {PLACE_DATA_CREDIT}</p>
        </>
      )}
    </div>
  );
}
