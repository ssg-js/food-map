"use client";
import { personalQueryKeys } from "./personal-query-keys";
import { viewportKey, type MapViewport } from "./viewport";
import { useCallback, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MAX_CATEGORY_LENGTH,
  MIN_SEARCH_LENGTH,
  normalizeCategoryName,
  isSearchBlocked,
  type Place,
  type Restaurant,
  type RegistrationApi,
  type Category,
  type EditableCategoryKind,
  type RegistrationApiError,
} from "./api";
/** 후보 목록을 만드는 지도 범위 검색 요청. here는 '현 지도에서 검색'(지명이 있어도 지금 지도에서 찾기) */
type ResultRequest = {
  kind: "search";
  query: string;
  viewport: MapViewport;
  here?: boolean;
};
/**
 * 지명 검색 뒤 지도가 그 지역으로 옮겨 가는 동안 들어오는 지도 범위는 '검색한 범위'로 받아들인다.
 * 그러지 않으면 지도가 결과에 맞춰 움직이자마자 '현 지도에서 검색' 버튼이 떠 버린다.
 */
const AREA_SETTLE_MS = 1200;
export function useRegistration(api: RegistrationApi, ownerId: string) {
  const queryClient = useQueryClient();
  const selectionVersion = useRef(0);
  const [viewport, setArea] = useState<MapViewport | null>(null);
  const [searchedViewport, setSearchedViewport] = useState<MapViewport | null>(
    null,
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const settleUntil = useRef(0);
  const setViewport = useCallback((v: MapViewport) => {
    setArea((old) => (old && viewportKey(old) === viewportKey(v) ? old : v));
    if (Date.now() < settleUntil.current) setSearchedViewport(v);
  }, []);
  const viewportDirty = !!(
    viewport &&
    searchedViewport &&
    viewportKey(viewport) !== viewportKey(searchedViewport)
  );
  const [searchInput, setSearchInput] = useState("");
  // 검색창은 하나다. 동네·역, 가게 이름, 메뉴를 한 줄에 함께 쓴다(예: 성수동 짬뽕).
  const composedQuery = searchInput.trim().replace(/\s+/g, " ");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryKind, setNewCategoryKind] =
    useState<EditableCategoryKind | null>(null);
  const [validationMessage, setValidationMessage] = useState("");
  /** 선택한 장소의 저장 상태. undefined는 아직 확인 전, null은 저장하지 않은 장소 */
  const [savedRestaurant, setSavedRestaurant] = useState<
    Restaurant | null | undefined
  >(undefined);
  /** 장소 카드에서 카테고리를 고르는 중인지 */
  const [editing, setEditing] = useState(false);
  const [searchNotice, setSearchNotice] = useState<RegistrationApiError | null>(
    null,
  );
  /** 장소 카드에서 "같은 건물의 다른 맛집"을 펼쳤는지. 펼칠 때만 외부 API를 부른다. */
  const [buildingOpen, setBuildingOpen] = useState(false);
  const buildingId = selectedPlace?.buildingId;
  const buildingStores = useQuery({
    queryKey: personalQueryKeys.building(ownerId, buildingId ?? "none"),
    queryFn: () => api.building(buildingId!),
    enabled: buildingOpen && !!buildingId,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const categories = useQuery({
    queryKey: personalQueryKeys.categories(ownerId),
    queryFn: api.categories,
    enabled: selectedPlace !== null,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const createCategory = useMutation({
    mutationKey: personalQueryKeys.registration(ownerId, "create-category"),
    mutationFn: api.createCategory,
    retry: false,
    onSuccess: (category) => {
      queryClient.setQueryData<Category[]>(
        personalQueryKeys.categories(ownerId),
        (previous) =>
          [
            ...(previous ?? []).filter((item) => item.id !== category.id),
            category,
          ].sort((a, b) => a.name.localeCompare(b.name, "ko")),
      );
      setSelectedCategoryIds((ids) => [...new Set([...ids, category.id])]);
      setNewCategoryName("");
      setNewCategoryKind(null);
    },
  });
  const save = useMutation({
    mutationKey: personalQueryKeys.registration(ownerId, "save"),
    mutationFn: api.save,
    retry: false,
    onSuccess: (restaurant) => {
      setSavedRestaurant(restaurant);
      setEditing(false);
      void queryClient.invalidateQueries({
        queryKey: personalQueryKeys.catalog(ownerId),
      });
      void queryClient.invalidateQueries({
        queryKey: personalQueryKeys.categories(ownerId),
      });
    },
  });
  const existing = useMutation({
    mutationKey: personalQueryKeys.registration(ownerId, "find-saved"),
    mutationFn: async ({
      place,
      version,
    }: {
      place: Place;
      version: number;
    }) => ({ restaurant: await api.findSaved(place.placeId), version }),
    retry: false,
    onSuccess: ({ restaurant, version }) => {
      if (version !== selectionVersion.current) return;
      setSavedRestaurant(restaurant);
      setSelectedCategoryIds(restaurant?.categories.map((c) => c.id) ?? []);
    },
  });
  /** 선택 상태를 바꾼다. 호출 조건 확인은 호출하는 쪽에서 한다. */
  function choosePlace(place: Place) {
    const version = ++selectionVersion.current;
    setSelectedPlace(place);
    setBuildingOpen(false);
    setSavedRestaurant(undefined);
    setEditing(false);
    setSelectedCategoryIds([]);
    setNewCategoryName("");
    setNewCategoryKind(null);
    setValidationMessage("");
    save.reset();
    createCategory.reset();
    existing.mutate({ place, version });
  }
  const searchMutation = useMutation({
    mutationKey: personalQueryKeys.registration(ownerId, "search"),
    mutationFn: (request: ResultRequest) =>
      api.search(request.query, request.viewport, { here: request.here }),
    retry: false,
    gcTime: 0,
    onSuccess: (result, request) => {
      setSearchedViewport(request.viewport);
      settleUntil.current = result.area ? Date.now() + AREA_SETTLE_MS : 0;
      setHoveredId(null);
      selectionVersion.current++;
      setSelectedPlace(null);
      setSavedRestaurant(undefined);
      setEditing(false);
      setSelectedCategoryIds([]);
      setNewCategoryName("");
      setNewCategoryKind(null);
      setValidationMessage("");
      save.reset();
      createCategory.reset();
      existing.reset();
    },
    onError: (error) => {
      if (isSearchBlocked(error)) setSearchNotice(error);
    },
  });
  const search = {
    ...searchMutation,
    /** 검색 결과 가게 목록 */
    data: searchMutation.data?.items,
    isFetching: searchMutation.isPending,
    refetch: () => {
      if (searchMutation.isPending) return;
      if (submittedQuery && viewport)
        searchMutation.mutate({
          kind: "search",
          query: submittedQuery,
          viewport,
        });
    },
  };
  const busy = createCategory.isPending || save.isPending || existing.isPending;
  const canSearch =
    !!viewport &&
    !busy &&
    !search.isFetching &&
    composedQuery.length >= MIN_SEARCH_LENGTH &&
    composedQuery.length <= 200;
  const canSave =
    selectedPlace !== null &&
    !!categories.data?.some(
      (c) => selectedCategoryIds.includes(c.id) && c.kind !== "UNCLASSIFIED",
    ) &&
    categories.isSuccess &&
    existing.isSuccess &&
    !busy &&
    !search.isFetching &&
    !save.isSuccess &&
    !newCategoryName.trim();
  /**
   * 검색어를 제출한다. query를 넘기면(최근 검색어를 누른 경우 등) 입력칸도 그 글자로 바꾸고 바로 찾는다.
   * 제출했으면 true를 돌려준다.
   */
  function submitSearch(query?: string): boolean {
    const q =
      query === undefined ? composedQuery : query.trim().replace(/\s+/g, " ");
    if (
      !viewport ||
      busy ||
      search.isFetching ||
      q.length < MIN_SEARCH_LENGTH ||
      q.length > 200
    )
      return false;
    if (query !== undefined) setSearchInput(q);
    setSubmittedQuery(q);
    setSearchNotice(null);
    searchMutation.mutate({ kind: "search", query: q, viewport });
    return true;
  }
  function searchHere() {
    if (!viewport || !submittedQuery || busy || searchMutation.isPending)
      return;
    setSearchNotice(null);
    searchMutation.mutate({
      kind: "search",
      query: submittedQuery,
      viewport,
      here: true,
    });
  }
  function selectPlace(place: Place) {
    if (busy || search.isFetching || selectedPlace?.placeId === place.placeId)
      return;
    choosePlace(place);
  }
  function retryExisting() {
    if (selectedPlace && !existing.isPending)
      existing.mutate({
        place: selectedPlace,
        version: selectionVersion.current,
      });
  }
  function toggleCategory(id: string) {
    if (busy || !existing.isSuccess) return;
    setSelectedCategoryIds((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
    save.reset();
  }
  function openCategory(kind: EditableCategoryKind | null) {
    if (busy) return;
    setNewCategoryKind(kind);
    setNewCategoryName("");
    setValidationMessage("");
    createCategory.reset();
  }
  function addCategory() {
    if (busy || !selectedPlace || !newCategoryKind || !existing.isSuccess)
      return;
    const name = normalizeCategoryName(newCategoryName);
    if (!name || name.length > MAX_CATEGORY_LENGTH) {
      setValidationMessage(
        `카테고리는 1~${MAX_CATEGORY_LENGTH}자로 입력해주세요.`,
      );
      return;
    }
    const found = categories.data?.find(
      (c) =>
        c.kind === newCategoryKind && normalizeCategoryName(c.name) === name,
    );
    save.reset();
    if (found) {
      setSelectedCategoryIds((ids) => [...new Set([...ids, found.id])]);
      setNewCategoryName("");
      setNewCategoryKind(null);
      setValidationMessage("이미 있는 카테고리를 선택했어요.");
      return;
    }
    setValidationMessage("");
    createCategory.mutate({ name, kind: newCategoryKind });
  }
  function savePlace() {
    if (canSave && selectedPlace)
      save.mutate({
        placeId: selectedPlace.placeId,
        categoryIds: selectedCategoryIds,
        expectedUpdatedAt: savedRestaurant?.updatedAt,
      });
  }
  /** 카드에서 카테고리 고르기를 시작한다. 저장된 카테고리를 미리 선택해 둔다. */
  function startEditing() {
    if (busy || !selectedPlace || savedRestaurant === undefined) return;
    setSelectedCategoryIds(savedRestaurant?.categories.map((c) => c.id) ?? []);
    setNewCategoryName("");
    setNewCategoryKind(null);
    setValidationMessage("");
    save.reset();
    createCategory.reset();
    setEditing(true);
  }
  /** 카테고리 고르기를 취소하고 저장된 상태로 되돌린다. */
  function cancelEditing() {
    if (busy) return;
    setSelectedCategoryIds(savedRestaurant?.categories.map((c) => c.id) ?? []);
    setNewCategoryName("");
    setNewCategoryKind(null);
    setValidationMessage("");
    createCategory.reset();
    setEditing(false);
  }
  /** 장소 카드를 닫고 후보 목록으로 돌아간다. 검색 결과는 그대로 둔다. */
  function clearSelection() {
    if (busy) return;
    selectionVersion.current++;
    setSelectedPlace(null);
    setBuildingOpen(false);
    setSavedRestaurant(undefined);
    setEditing(false);
    setSelectedCategoryIds([]);
    setNewCategoryName("");
    setNewCategoryKind(null);
    setValidationMessage("");
    save.reset();
    createCategory.reset();
    existing.reset();
  }
  function startAgain() {
    if (busy) return;
    selectionVersion.current++;
    setSearchInput("");
    setSubmittedQuery("");
    setSelectedPlace(null);
    setSavedRestaurant(undefined);
    setEditing(false);
    setSelectedCategoryIds([]);
    setNewCategoryName("");
    setNewCategoryKind(null);
    setValidationMessage("");
    save.reset();
    createCategory.reset();
    existing.reset();
    searchMutation.reset();
    setSearchedViewport(null);
    setHoveredId(null);
  }
  return {
    composedQuery,
    viewport,
    setViewport,
    viewportDirty,
    hoveredId,
    setHoveredId,
    searchHere,
    /** 후보 목록 영역을 보여줄지(검색어를 제출했을 때) */
    resultsVisible: !!submittedQuery,
    searchInput,
    setSearchInput,
    submittedQuery,
    selectedPlace,
    savedRestaurant,
    /** 같은 건물의 음식점(선택한 가게 포함). openBuilding을 부른 뒤에만 조회한다. */
    buildingStores,
    buildingOpen,
    openBuilding: () => setBuildingOpen(true),
    editing,
    startEditing,
    cancelEditing,
    clearSelection,
    selectedCategoryIds,
    newCategoryName,
    setNewCategoryName,
    newCategoryKind,
    openCategory,
    validationMessage,
    search,
    /** 검색어 속 지명으로 찾은 지역. 지도는 결과에 맞춰 이곳으로 옮긴다. */
    searchArea: searchMutation.data?.area ?? null,
    categories,
    createCategory,
    save,
    existing,
    retryExisting,
    busy,
    canSearch,
    canSave,
    submitSearch,
    selectPlace,
    toggleCategory,
    addCategory,
    savePlace,
    startAgain,
    searchNotice,
    dismissSearchNotice: () => setSearchNotice(null),
  };
}
export type RegistrationController = ReturnType<typeof useRegistration>;
