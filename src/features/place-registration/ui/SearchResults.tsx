"use client";
import {
  PLACE_DATA_CREDIT,
  SEARCH_RESULTS_CAPPED_NOTICE,
  searchResultsCapped,
  useShowMore,
  type RegistrationController,
} from "@food-map/registration";
import { Icon } from "@/shared/ui/icon";
import type { ReactNode } from "react";
import type { Place } from "@food-map/registration";
import { PlaceCandidateRow } from "./PlaceCandidateRow";

const NO_PLACES: readonly Place[] = [];

/** 검색 결과 시트의 제목. 지명으로 찾았으면 "성수동 주변"을 앞에 붙인다. */
export function searchResultsTitle(flow: RegistrationController): string {
  if (flow.search.isFetching) return "장소를 찾고 있어요";
  if (!flow.search.isSuccess || !flow.search.data) return "검색 결과";
  const area = flow.searchArea ? `${flow.searchArea.name} 주변 ` : "";
  return `${area}검색 결과 ${flow.search.data.length}곳`;
}

/**
 * 검색 결과 목록. 지도 아래 시트(데스크톱은 왼쪽)에 들어간다.
 * 장소를 누르면 장소 카드가 열리고, 지도 핀도 같은 장소를 가리킨다.
 */
export function SearchResults({
  flow,
  renderExtra,
}: {
  flow: RegistrationController;
  /** 가게마다 덧붙일 내용. 다른 기능(별점·키워드)은 화면 조합 쪽에서 넘긴다. */
  renderExtra?: (place: Place) => ReactNode;
}) {
  const more = useShowMore(flow.search.data ?? NO_PLACES);
  return (
    <div className="search-results" aria-busy={flow.search.isFetching}>
      {flow.search.isFetching && (
        <div className="loading-state" role="status">
          <span className="spinner" />
          장소를 찾고 있어요
        </div>
      )}
      {flow.search.isError && (
        <div className="feedback feedback-error" role="alert">
          <Icon name="info" />
          <span>{flow.search.error.message}</span>
          <button
            type="button"
            className="text-button"
            onClick={() => void flow.search.refetch()}
          >
            다시 시도
          </button>
        </div>
      )}
      {flow.search.isSuccess && flow.search.data && !flow.search.isFetching && (
        <>
          {searchResultsCapped(flow.search.data.length) && (
            <p className="search-capped" role="note">
              {SEARCH_RESULTS_CAPPED_NOTICE}
            </p>
          )}
          {flow.search.data.length === 0 ? (
            <div className="empty-state compact" role="status">
              <Icon name="search" width={28} height={28} />
              <h3>일치하는 장소가 없어요</h3>
              <p>상호명·지역·음식 종류·대표 메뉴로 검색해보세요.</p>
            </div>
          ) : (
            <ul className="candidate-list">
              {more.visible.map((place) => (
                <li
                  key={place.placeId}
                  onMouseEnter={() => flow.setHoveredId(place.placeId)}
                  onMouseLeave={() => flow.setHoveredId(null)}
                  onFocus={() => flow.setHoveredId(place.placeId)}
                  onBlur={() => flow.setHoveredId(null)}
                >
                  <PlaceCandidateRow
                    place={place}
                    extra={renderExtra?.(place)}
                    selected={flow.selectedPlace?.placeId === place.placeId}
                    disabled={flow.busy}
                    onSelect={() => {
                      flow.selectPlace(place);
                      window.dispatchEvent(
                        new CustomEvent("food-map-place", { detail: place }),
                      );
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
          {more.remaining > 0 && (
            <button
              type="button"
              className="button button-secondary show-more"
              onClick={more.showMore}
            >
              더 보기 · {more.remaining}곳 남음
            </button>
          )}
          <p className="provider-credit">가게 정보 제공 {PLACE_DATA_CREDIT}</p>
        </>
      )}
    </div>
  );
}
