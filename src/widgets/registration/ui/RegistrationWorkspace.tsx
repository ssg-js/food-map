"use client";
import { useState } from "react";
import { createRegistrationApi, useRegistration } from "@food-map/registration";
import { SelectedPlaceMap } from "@/shared/ui/map";
import {
  PlaceRegistrationPanel,
  type PanelTab,
} from "@/features/place-registration";
import { SavedOnMapPanel, useSavedOnMap } from "@/features/saved-restaurants";
const api = createRegistrationApi();

/**
 * 지도 화면. 왼쪽 패널(장소 찾기 · 내 맛집 · 장소 카드)과 지도를 조합한다.
 * 장소 찾기는 검색·지도 선택 결과를, 내 맛집은 카테고리로 거른 저장 맛집을 지도 핀으로 보여준다.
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
  const [tab, setTab] = useState<PanelTab>("search");
  const saved = useSavedOnMap(ownerId, tab === "saved");
  const onSavedTab = tab === "saved";
  const changeTab = (next: PanelTab) => {
    if (next === tab || flow.busy) return;
    flow.clearSelection();
    flow.setHoveredId(null);
    setTab(next);
  };
  return (
    <main className="workspace">
      <PlaceRegistrationPanel
        flow={flow}
        tab={tab}
        onTabChange={changeTab}
        savedContent={
          <SavedOnMapPanel
            saved={saved}
            categories={flow.categories.data}
            onSelect={flow.selectPlace}
            onHover={flow.setHoveredId}
          />
        }
      />
      <section className="map-pane" aria-label="주변 지도">
        <SelectedPlaceMap
          mode={mode}
          apiKey={mapKey}
          showLocationMessage={!flow.submittedQuery && !onSavedTab}
          searchMode
          fitPoints={onSavedTab}
          selectedPlace={flow.selectedPlace}
          points={onSavedTab ? saved.places : flow.search.data || []}
          onSelect={flow.selectPlace}
          onPick={onSavedTab ? undefined : flow.pickOnMap}
          onViewportChange={flow.setViewport}
          activeId={flow.hoveredId ?? flow.selectedPlace?.placeId}
          onHover={flow.setHoveredId}
        />
        {!onSavedTab && flow.viewportDirty && (
          <button
            className="button button-primary search-this-map"
            onClick={flow.searchHere}
            disabled={flow.busy || flow.search.isFetching}
          >
            {flow.search.isFetching ? "검색 중…" : "현 지도에서 검색"}
          </button>
        )}
      </section>
    </main>
  );
}
