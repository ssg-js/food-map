"use client";
import { useEffect, useRef, type ReactNode } from "react";
import {
  MIN_SEARCH_LENGTH,
  type RegistrationController,
} from "@food-map/registration";
import { Icon } from "@/shared/ui/icon";
import { PlaceCandidateRow } from "./PlaceCandidateRow";
import { PlaceDetailCard } from "./PlaceDetailCard";
import { SearchNotice } from "./SearchNotice";
function ErrorMessage({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="feedback feedback-error" role="alert">
      <Icon name="info" />
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="text-button" onClick={onRetry}>
          다시 시도
        </button>
      )}
    </div>
  );
}
/** 패널 탭: 장소 찾기(검색·지도 선택) 또는 내 맛집(저장한 맛집) */
export type PanelTab = "search" | "saved";
const TABS: readonly { id: PanelTab; label: string }[] = [
  { id: "search", label: "장소 찾기" },
  { id: "saved", label: "내 맛집" },
];
/**
 * 지도 화면의 왼쪽 패널.
 * 장소를 고르면 탭 내용 대신 장소 카드를 보여주고, "목록으로"를 누르면 보던 탭으로 돌아간다.
 * 내 맛집 탭의 내용은 saved-restaurants 기능이 만들어 위젯에서 넘겨준다.
 */
export function PlaceRegistrationPanel({
  flow,
  tab,
  onTabChange,
  savedContent,
}: {
  flow: RegistrationController;
  tab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  savedContent: ReactNode;
}) {
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (flow.search.isSuccess && window.matchMedia("(max-width:700px)").matches)
      resultsRef.current?.scrollIntoView({ block: "start" });
  }, [flow.search.data, flow.search.isSuccess]);
  return (
    <section
      className="registration-panel"
      aria-labelledby="registration-title"
      id="registration"
    >
      <SearchNotice
        notice={flow.searchNotice}
        onClose={flow.dismissSearchNotice}
      />
      <div className="panel-handle" aria-hidden="true" />
      <div className="panel-heading">
        <p className="eyebrow">이 지도 안에서 발견하는 나만의 맛집</p>
        <h1 id="registration-title">맛집 지도</h1>
        <p className="panel-description">
          장소를 찾아 카테고리로 저장하고, 저장한 맛집을 지도에서 다시 찾아요.
        </p>
      </div>
      {flow.selectedPlace ? (
        <PlaceDetailCard flow={flow} />
      ) : (
        <>
          <div className="panel-tabs" role="tablist" aria-label="패널 보기">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`panel-tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`panel-tabpanel-${id}`}
                className={`panel-tab${tab === id ? " is-active" : ""}`}
                disabled={flow.busy}
                onClick={() => onTabChange(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id={`panel-tabpanel-${tab}`}
            aria-labelledby={`panel-tab-${tab}`}
          >
            {tab === "saved" ? (
              savedContent
            ) : (
              <>
                <form
                  className="place-search-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    flow.submitSearch();
                  }}
                  role="search"
                  aria-label="맛집 장소 검색"
                >
                  <label htmlFor="food-query">음식 종류로 찾기</label>
                  <input
                    id="food-query"
                    className="catalog-input"
                    value={flow.foodQuery}
                    onChange={(e) => flow.setFoodQuery(e.target.value)}
                    placeholder="예: 한식, 이탈리안"
                    maxLength={80}
                  />
                  <label htmlFor="dish-query">대표 메뉴로 찾기</label>
                  <input
                    id="dish-query"
                    className="catalog-input"
                    value={flow.dishQuery}
                    onChange={(e) => flow.setDishQuery(e.target.value)}
                    placeholder="예: 돈카츠, 평양냉면"
                    maxLength={80}
                  />
                  <p className="field-help">
                    검색할 내용: {flow.composedQuery || "검색어를 입력해주세요"}
                  </p>
                  <label htmlFor="place-search">장소 검색</label>
                  <div className="input-row">
                    <div className="search-field">
                      <Icon name="search" />
                      <input
                        id="place-search"
                        ref={searchRef}
                        type="search"
                        value={flow.searchInput}
                        disabled={flow.busy}
                        onChange={(event) =>
                          flow.setSearchInput(event.target.value)
                        }
                        placeholder="지역 또는 맛집 이름"
                        autoComplete="off"
                        aria-describedby="search-help"
                        maxLength={200}
                      />
                    </div>
                    <button
                      type="submit"
                      className="button button-primary search-submit"
                      disabled={!flow.canSearch}
                    >
                      {flow.search.isFetching ? (
                        <span className="spinner" aria-label="검색 중" />
                      ) : (
                        "검색"
                      )}
                    </button>
                  </div>
                  <p className="field-help" id="search-help">
                    {MIN_SEARCH_LENGTH}자 이상 입력한 뒤 현재 지도 범위에서
                    검색해주세요.
                  </p>
                </form>
                <div
                  ref={resultsRef}
                  className="search-results"
                  aria-busy={flow.search.isFetching}
                >
                  {!flow.resultsVisible && (
                    <div className="empty-state">
                      <span className="empty-icon">
                        <Icon name="pin" width={30} height={30} />
                      </span>
                      <h2>기억하고 싶은 맛집이 있나요?</h2>
                      <p>
                        장소를 검색하고 카테고리를 붙여보세요.
                        <br />
                        검색 결과에서 이름과 주소를 확인할 수 있어요.
                        <br />
                        지도에서 가게 아이콘이나 건물을 눌러도 주변 음식점을
                        찾아요.
                      </p>
                    </div>
                  )}
                  {flow.search.isFetching && (
                    <div className="loading-state" role="status">
                      <span className="spinner" />
                      장소를 찾고 있어요
                    </div>
                  )}
                  {flow.resultsVisible && flow.search.isError && (
                    <ErrorMessage
                      message={flow.search.error.message}
                      onRetry={() => {
                        void flow.search.refetch();
                      }}
                    />
                  )}
                  {flow.resultsVisible &&
                    flow.search.isSuccess &&
                    !flow.search.isFetching && (
                      <>
                        <div className="section-heading">
                          <h2>
                            {flow.resultLabel}{" "}
                            <span>{flow.search.data.length}곳</span>
                          </h2>
                          <span className="small-muted">
                            장소를 선택해주세요
                          </span>
                        </div>
                        {flow.search.data.length === 0 ? (
                          <div className="empty-state compact" role="status">
                            <Icon name="search" width={28} height={28} />
                            {flow.resultSource === "pick" ? (
                              <>
                                <h3>이 위치 주변에 음식점이 없어요</h3>
                                <p>
                                  가게 아이콘이나 건물을 조금 더 정확히
                                  눌러보세요.
                                </p>
                              </>
                            ) : (
                              <>
                                <h3>일치하는 장소가 없어요</h3>
                                <p>
                                  상호명·지역·음식 종류·대표 메뉴로
                                  검색해보세요.
                                </p>
                              </>
                            )}
                          </div>
                        ) : (
                          <ul className="candidate-list">
                            {flow.search.data.map((place) => (
                              <li
                                key={place.placeId}
                                onMouseEnter={() =>
                                  flow.setHoveredId(place.placeId)
                                }
                                onMouseLeave={() => flow.setHoveredId(null)}
                                onFocus={() => flow.setHoveredId(place.placeId)}
                                onBlur={() => flow.setHoveredId(null)}
                              >
                                <PlaceCandidateRow
                                  place={place}
                                  selected={
                                    flow.selectedPlace?.placeId ===
                                    place.placeId
                                  }
                                  disabled={flow.busy}
                                  onSelect={() => {
                                    flow.selectPlace(place);
                                    window.dispatchEvent(
                                      new CustomEvent("food-map-place", {
                                        detail: place,
                                      }),
                                    );
                                  }}
                                />
                              </li>
                            ))}
                          </ul>
                        )}
                        <p className="provider-credit">
                          장소 검색 제공{" "}
                          <span className="google-maps-credit" translate="no">
                            Google Maps
                          </span>
                        </p>
                      </>
                    )}
                </div>
              </>
            )}
          </div>
        </>
      )}
      <p className="panel-footer">
        <Icon name="info" width={14} height={14} />
        지도에서 가게 아이콘이나 건물을 눌러도 장소를 고를 수 있어요.
      </p>
    </section>
  );
}
