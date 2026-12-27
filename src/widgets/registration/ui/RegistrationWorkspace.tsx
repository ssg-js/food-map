"use client";
import { createRegistrationApi, useRegistration } from "@food-map/registration";
import { SelectedPlaceMap } from "@/shared/ui/map";
import {
  MapSearchBar,
  NEARBY_QUERY,
  NearbyChip,
  PlaceDetailCard,
  SearchNotice,
  SearchPage,
  SearchResults,
  searchResultsTitle,
  useRecentSearches,
  useSearchPage,
} from "@/features/place-registration";
import {
  CategoryChipBar,
  SavedOnMapPanel,
  useSavedOnMap,
} from "@/features/saved-restaurants";
import { MapSheet } from "./MapSheet";
const api = createRegistrationApi();

/**
 * 지도 화면. 네이버 지도처럼 지도를 화면 가득 깔고, 위에 검색창과 내 카테고리 칩을 띄운다.
 * - 검색창을 누르면 검색 페이지(입력칸 + 최근 검색어)가 열리고, 검색하면 결과가 시트와 지도 핀으로 나온다.
 * - 칩을 고르면 지금 지도 범위 안의 저장 맛집이 시트와 핀으로 나온다.
 * 검색 결과와 내 맛집은 한 번에 하나만 보여준다: 하나를 켜면 다른 하나를 끈다.
 */
export function RegistrationWorkspace({
  ownerId,
  mode,
  mapKey,
}: {
  ownerId: string;
  mode: "mock" | "live";
  mapKey: string;
}) {
  const flow = useRegistration(api, ownerId);
  const saved = useSavedOnMap(ownerId, flow.viewport);
  const recent = useRecentSearches(ownerId);
  const searchPage = useSearchPage();
  const savedMode = saved.active;
  const searchMode = !savedMode && flow.resultsVisible;

  function submitSearch(query?: string) {
    const q = (query ?? flow.searchInput).trim();
    if (!flow.submitSearch(query)) return;
    recent.add(q);
    saved.clear();
    searchPage.closePage();
  }
  /** 지금 결과가 "주변 음식점"(검색어 없이 지도 안 전체)인지 */
  const nearby = searchMode && flow.submittedQuery === NEARBY_QUERY;
  function toggleNearby() {
    if (nearby) return flow.startAgain();
    // 직접 입력한 검색이 아니므로 최근 검색어에는 남기지 않는다.
    if (flow.submitSearch(NEARBY_QUERY)) saved.clear();
  }
  function toggleChip(id: string) {
    if (flow.busy) return;
    // 칩을 고르면 검색 결과 대신 내 맛집을 보여준다.
    if (flow.resultsVisible) flow.startAgain();
    else flow.clearSelection();
    saved.toggle(id);
  }

  const sheet = flow.selectedPlace ? (
    <MapSheet key="place">
      <PlaceDetailCard flow={flow} />
    </MapSheet>
  ) : savedMode ? (
    <MapSheet
      key="saved"
      title={
        saved.list.isSuccess ? (
          <>
            내 맛집 <span>{saved.total}곳</span>
          </>
        ) : (
          "내 맛집"
        )
      }
      onClose={saved.clear}
      closeLabel="카테고리 선택 해제"
    >
      <SavedOnMapPanel
        saved={saved}
        onSelect={flow.selectPlace}
        onHover={flow.setHoveredId}
      />
    </MapSheet>
  ) : searchMode ? (
    <MapSheet
      key="search"
      title={searchResultsTitle(flow)}
      onClose={flow.startAgain}
      closeLabel="검색 결과 지우기"
    >
      <SearchResults flow={flow} />
    </MapSheet>
  ) : null;

  return (
    <main className={`workspace map-first${sheet ? " has-sheet" : ""}`}>
      <SearchNotice
        notice={flow.searchNotice}
        onClose={flow.dismissSearchNotice}
      />
      <section className="map-pane" aria-label="주변 지도">
        <SelectedPlaceMap
          mode={mode}
          apiKey={mapKey}
          showLocationMessage={!flow.submittedQuery && !savedMode}
          searchMode
          fitPoints={searchMode && !!flow.searchArea}
          selectedPlace={flow.selectedPlace}
          points={
            savedMode ? saved.places : searchMode ? flow.search.data || [] : []
          }
          onSelect={flow.selectPlace}
          onViewportChange={flow.setViewport}
          activeId={flow.hoveredId ?? flow.selectedPlace?.placeId}
          onHover={flow.setHoveredId}
        />
        {searchMode && flow.viewportDirty && (
          // 줄이 가운데 정렬을 맡고, 글자는 그대로 둔다(기다림은 누름 피드백의 스피너가 보여준다).
          <div className="search-this-map-row">
            <button
              type="button"
              className="button button-primary search-this-map"
              onClick={flow.searchHere}
              disabled={flow.busy || flow.search.isFetching}
              aria-busy={flow.search.isFetching}
            >
              현 지도에서 검색
            </button>
          </div>
        )}
      </section>
      <div className="map-top" id="map-search">
        <MapSearchBar
          query={searchMode && !nearby ? flow.submittedQuery : ""}
          onOpen={() => {
            // 칩으로 찾은 뒤에는 입력칸을 비워 바로 새 검색어를 쓰게 한다.
            if (nearby) flow.setSearchInput("");
            searchPage.openPage();
          }}
          onClear={flow.startAgain}
        />
        <CategoryChipBar
          saved={saved}
          onToggle={toggleChip}
          leading={
            <NearbyChip
              active={nearby}
              disabled={!flow.viewport || flow.busy || flow.search.isFetching}
              onToggle={toggleNearby}
            />
          }
        />
      </div>
      {sheet}
      {searchPage.open && (
        <SearchPage
          value={flow.searchInput}
          onChange={flow.setSearchInput}
          onSubmit={submitSearch}
          onClose={searchPage.closePage}
          canSubmit={flow.canSearch}
          searching={flow.search.isFetching}
          recent={recent.items}
          onRemoveRecent={recent.remove}
          onClearRecent={recent.clear}
        />
      )}
    </main>
  );
}
