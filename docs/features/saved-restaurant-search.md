# Problem

지도 화면의 "내 맛집" 탭에는 카테고리 칩 필터만 있었다. "그 돈카츠집 이름이 뭐였지"처럼 가게 이름만 기억날 때 찾을 방법이 없었다. 목록 화면(`/saved`)과 앱의 검색창도 **카테고리 이름**만 찾아서, 가게 이름을 넣으면 결과가 없었다.

# Why

저장한 맛집을 다시 찾는 것이 이 서비스의 핵심이다. 사람은 가게를 이름으로 기억하는 경우가 많고, 카테고리는 저장할 때 붙인 분류라 정확한 이름을 잊기 쉽다. 한 검색창에서 둘 다 찾으면 어떤 단어로 기억하든 찾을 수 있다.

# Decision

- **검색 대상**: 가게 이름(저장 시점 공공데이터 스냅샷의 `Restaurant.name`) **또는** 내 카테고리 이름(분류 전 카테고리 제외)에 검색어가 들어 있으면 찾는다. 대소문자는 구분하지 않는다. 기존 카테고리 필터와는 AND로 묶인다.
- **같은 API를 쓴다**: 새 endpoint 없이 기존 목록 API의 `q`를 넓혔다. 웹 목록 화면·앱 목록 화면·내 맛집 탭이 같은 동작을 한다. 라벨도 "가게·카테고리 이름으로 찾기"로 맞췄다.
- **제출할 때만 요청**: 입력 중 글자마다 요청하지 않는다(목록 화면과 같은 방식). 입력 중인 글자는 화면(`SavedOnMapPanel`)이, 제출한 검색어는 hook(`useSavedOnMap`)이 들고 query key에 들어간다. 검색하면 1페이지로 돌아간다.
- **비우기**: 검색 중에는 `‘검색어’ 검색 지우기` 버튼을 보여준다. 결과가 없을 때는 "조건에 맞는 맛집이 없어요"를 보여준다.
- 이전 Google 행은 이름이 없어 카테고리 이름으로만 찾힌다.

검토한 다른 방법: 클라이언트에서 현재 페이지(12곳)만 거르기 — 다른 페이지에 있는 가게를 못 찾아 버렸다. 전용 검색 endpoint — 필터·페이지와 조합이 중복돼 버렸다.

# Implementation

| 위치 | 역할 |
|---|---|
| `src/shared/lib/catalog.ts` | `savedSearchWhere(q)`: 가게 이름 OR 카테고리 이름 조건. `listCatalog`가 `q`에 쓴다 |
| `src/app/api/restaurants/route.ts` | 목록 API(`GET /api/restaurants?q=`) |
| `src/features/saved-restaurants/hooks/useSavedOnMap.ts` | 제출한 검색어 상태, `normalizeSavedSearch`, `SAVED_SEARCH_MAX_LENGTH` |
| `src/features/saved-restaurants/ui/SavedOnMapPanel.tsx` | 내 맛집 탭 검색창(`role="search"`) |
| `src/features/saved-restaurants/ui/SavedRestaurants.tsx` | 목록 화면 검색창 라벨 |
| `apps/mobile/src/widgets/catalog/CatalogScreen.tsx` | 앱 목록 화면 검색창 라벨 |
| `src/app/globals.css` | `.saved-search` |

성능: 검색은 제출할 때 한 번 요청한다. 조건은 `ownerId`로 먼저 좁힌 한 사람의 저장 맛집에만 `ILIKE`를 적용하므로 개인 보관함 규모에서는 별도 인덱스가 필요 없다. 번들에는 검색 폼 하나만 늘었다.

# Result

- 내 맛집 탭과 목록 화면에서 가게 이름이나 카테고리 이름으로 저장한 맛집을 찾는다.
- 테스트: `tests/unit/saved-on-map.test.ts`(검색어 정리), `tests/product/place-detail-card.spec.ts`(가게 이름·카테고리 이름 검색, 결과 없음, 검색 지우기)

# Retrospective

- 주소(동 이름)로 찾는 요구가 생기면 같은 OR 조건에 `address`를 더하면 된다. 지금은 지도 범위로 지역을 보므로 넣지 않았다.
- 저장 맛집이 수천 곳으로 늘면 `pg_trgm` 인덱스를 검토한다(`docs/features/store-index.md`와 같은 판단).
