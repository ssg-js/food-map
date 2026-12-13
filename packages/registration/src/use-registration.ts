"use client";
import { personalQueryKeys } from "./personal-query-keys";
import { viewportKey, type MapViewport } from "./viewport";
import { validPickTarget, type MapPickTarget } from "./map-pick";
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
/** 후보 목록을 만드는 요청. 검색어 검색과 지도에서 장소 아이콘 고르기가 같은 목록을 쓴다. */
type ResultRequest =
  | { kind: "search"; query: string; viewport: MapViewport }
  | { kind: "pick"; target: MapPickTarget };
export function useRegistration(api: RegistrationApi, ownerId: string) {
  const queryClient = useQueryClient();
  const selectionVersion = useRef(0);
  const [viewport, setArea] = useState<MapViewport | null>(null);
  const [searchedViewport, setSearchedViewport] = useState<MapViewport | null>(
    null,
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const setViewport = useCallback(
    (v: MapViewport) =>
      setArea((old) => (old && viewportKey(old) === viewportKey(v) ? old : v)),
    [],
  );
  const viewportDirty = !!(
    viewport &&
    searchedViewport &&
    viewportKey(viewport) !== viewportKey(searchedViewport)
  );
  const [searchInput, setSearchInput] = useState("");
  const [foodQuery, setFoodQuery] = useState("");
  const [dishQuery, setDishQuery] = useState("");
  const composedQuery = [searchInput, foodQuery, dishQuery]
    .map((v) => v.trim())
    .filter(Boolean)
    .join(" ");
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
    mutationFn: async (request: ResultRequest) => {
      if (request.kind === "search")
        return api.search(request.query, request.viewport);
      // 지도에서 누른 장소 하나만 Place ID로 불러온다.
      return [await api.place(request.target.placeId)];
    },
    retry: false,
    gcTime: 0,
    onSuccess: (items, request) => {
      if (request.kind === "search") setSearchedViewport(request.viewport);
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
      // 누른 장소는 바로 선택해 장소 카드를 연다.
      if (request.kind === "pick" && items[0]) choosePlace(items[0]);
    },
    onError: (error) => {
      if (isSearchBlocked(error)) setSearchNotice(error);
    },
  });
  const lastRequest = searchMutation.variables;
  /** 지금 보이는 후보 목록이 검색어 검색인지 지도에서 고른 위치인지 */
  const resultSource: ResultRequest["kind"] = lastRequest?.kind ?? "search";
  const search = {
    ...searchMutation,
    isFetching: searchMutation.isPending,
    refetch: () => {
      if (searchMutation.isPending) return;
      if (lastRequest?.kind === "pick") searchMutation.mutate(lastRequest);
      else if (submittedQuery && viewport)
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
  function submitSearch() {
    if (!canSearch || !viewport) return;
    const q = composedQuery;
    setSubmittedQuery(q);
    setSearchNotice(null);
    searchMutation.mutate({ kind: "search", query: q, viewport });
  }
  function searchHere() {
    if (!viewport || !submittedQuery || busy || searchMutation.isPending)
      return;
    setSearchNotice(null);
    searchMutation.mutate({ kind: "search", query: submittedQuery, viewport });
  }
  /** 지도에서 장소 아이콘을 눌렀을 때 그 장소를 불러와 선택한다. 건물·빈 곳 클릭은 받지 않는다. */
  function pickOnMap(target: MapPickTarget) {
    if (busy || searchMutation.isPending || !validPickTarget(target)) return;
    setSearchNotice(null);
    searchMutation.mutate({ kind: "pick", target });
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
    foodQuery,
    setFoodQuery,
    dishQuery,
    setDishQuery,
    composedQuery,
    viewport,
    setViewport,
    viewportDirty,
    hoveredId,
    setHoveredId,
    searchHere,
    pickOnMap,
    resultSource,
    /** 후보 목록 영역을 보여줄지. 검색어를 제출했거나 지도에서 장소를 골랐을 때 */
    resultsVisible: !!submittedQuery || resultSource === "pick",
    resultLabel: resultSource === "pick" ? "지도에서 고른 장소" : "검색 결과",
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
