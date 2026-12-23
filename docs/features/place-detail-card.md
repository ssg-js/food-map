# Problem

- 장소를 고르면 후보 목록 아래에 카테고리 선택 영역이 바로 펼쳐졌다. 이미 저장한 곳인지, 어떤 카테고리로 저장했는지 한눈에 보이지 않았고, 정보만 보고 싶어도 저장 흐름에 들어가야 했다.
- 저장한 맛집을 카테고리로 지도에서 다시 찾는 방법이 지도 화면에 없었다. 목록 화면(`/saved`)까지 가야 했다.

# Why

이 서비스의 핵심은 "카테고리로 저장하고 지도에서 다시 찾기"다. 장소를 고른 순간 저장 여부가 보여야 하고, 저장과 다시 찾기가 같은 지도 화면에서 이어져야 한다.

# Decision

지도 앱에서 익숙한 "목록 → 장소 카드" 흐름으로 패널을 다시 짰다. 기존 3단계 진행 표시(검색 → 카테고리 → 완료)는 없앴다.

- **패널 탭**: `장소 찾기`(검색·지도에서 고르기)와 `내 맛집`(저장한 맛집).
- **장소 카드**: 어느 탭에서든 장소를 고르면 탭 내용 대신 카드가 열린다. `← 목록으로`로 보던 목록에 돌아간다(검색 결과·필터 유지).
  - 이름·주소·Google 표시, 저장 여부(`저장한 맛집` / `아직 저장하지 않은 곳`).
  - 저장한 곳: 카테고리를 종류별로 보여주고 `카테고리 수정`.
  - 저장하지 않은 곳: 안내 한 줄과 `카테고리 골라 저장` 버튼 하나.
  - 카테고리 고르기는 버튼을 누른 뒤에만 펼친다. 수정할 때는 저장된 카테고리가 미리 선택되고, `취소`로 되돌린다.
  - 선택한 장소는 지도 핀으로 강조한다.
- **내 맛집 탭**: 방문 목적·음식 종류·대표 메뉴 칩으로 거른다(같은 그룹은 OR, 그룹끼리는 AND, 서버의 기존 목록 API). 결과 12곳씩 목록과 지도 핀으로 보여주고 지도를 핀에 맞춘다. 이 탭에서는 지도 범위 재검색과 지도에서 고르기를 끈다.
  - 2026-12-23: 탭을 없애고 지도 위 카테고리 칩으로 바꿨다. 칩을 고르면 지금 지도 범위 안의 저장 맛집(최대 100곳)을 보여준다(`docs/features/naver-style-map.md`).
- 저장한 맛집의 이름·주소·좌표는 저장하지 않는 정책(Place ID만 저장)에 따라 화면에 있는 동안 장소별로 조회한다(`DETAILS` 한도, 메모리에만 보관).

# Implementation

| 위치 | 역할 |
|---|---|
| `packages/registration/src/use-registration.ts` | `savedRestaurant`(저장 상태), `editing`, `startEditing`, `cancelEditing`, `clearSelection`. 저장 후 상태 갱신과 `expectedUpdatedAt` |
| `src/widgets/registration/ui/RegistrationWorkspace.tsx`, `MapSheet.tsx` | 결과 시트 안에서 목록/장소 카드 전환(2026-12-23 패널·탭 대신, `naver-style-map.md`) |
| `src/features/place-registration/ui/PlaceDetailCard.tsx` | 장소 카드 |
| `src/features/saved-restaurants/hooks/useSavedOnMap.ts` | 내 맛집 필터·페이지·장소 정보·필터용 카테고리 조회, `toggleFilter` |
| `src/features/saved-restaurants/ui/SavedOnMapPanel.tsx` | 필터 칩, 목록, 페이지 이동 |
| `src/widgets/registration/ui/RegistrationWorkspace.tsx` | 탭 상태, 두 기능과 지도 조합(핀 목록, 강조, 지도 맞춤) |
| `src/shared/ui/map/SelectedPlaceMap.tsx` | `fitPoints` |
| `src/shared/ui/map/fit-points.ts` | 모의 지도의 핀 맞춤 카메라 계산(`fitCamera`) |
| `src/app/globals.css` | 탭·카드·내 맛집 스타일 |

앱(`apps/mobile`)은 공용 흐름의 저장 상태 로직만 함께 바뀌었고 화면은 기존과 같다. 앱 화면의 탭·카드는 후속 작업이다.

# Result

- 장소를 고르면 저장 여부와 저장된 카테고리를 바로 보고, 버튼 하나로 저장·수정한다.
- 지도 화면에서 카테고리로 저장한 맛집을 걸러 지도에서 다시 찾는다.
- 테스트: `tests/unit/saved-on-map.test.ts`(필터 토글), `tests/product/place-detail-card.spec.ts`(카드 열기·바로 저장·수정·취소·목록 복귀·저장 상태 재조회, 내 맛집 필터·핀·카드), `tests/product/map-place-pick.spec.ts`(지도 선택 후 카드).

# Retrospective

- 내 맛집은 페이지마다 장소 12곳의 정보를 조회한다. 저장 맛집이 많아지면 좌표 캐시(정책 허용 범위)나 지도 범위 필터를 검토한다.
- 2026-12-17: 내 맛집 탭에 가게·카테고리 이름 검색을 추가했다(`docs/features/saved-restaurant-search.md`).
- 2026-12-17: 쓰지 않게 된 `.registration-steps`, `.category-section`, `.selected-summary` 스타일을 지웠다.
