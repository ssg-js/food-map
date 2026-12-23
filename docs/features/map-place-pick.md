> **이력 문서.** 2026-12-13 네이버 지도로 바꾸면서 이 기능을 제거했다. 네이버 지도 JS API는 지도에 보이는 장소 아이콘의 ID를 주지 않고, 가게 데이터도 공공데이터 상가정보로 바뀌어 Google Place ID로 고를 수 없다. 지금은 검색어 + 지도 범위 검색으로 가게를 고른다. 결정은 `docs/adr/2026-12-13-naver-map.md`.

# Problem

지도에 보이는 가게 아이콘을 눌러도 아무 일도 일어나지 않았다(`clickableIcons: false`). 사용자는 지도에서 보고 있는 가게도 이름을 다시 검색해야 등록할 수 있었다.

# Why

지도 서비스에서 "보이는 장소를 눌러 고르기"는 기본 기대 동작이다. 누른 장소가 그대로 선택되어야 한다.

# Decision

- **지도에 표시된 장소 아이콘(POI)을 누를 때만** 그 장소를 고른다. 지도가 클릭 이벤트로 주는 Place ID로 `GET /api/places/{id}`(상세 조회, `DETAILS` 한도)를 불러 바로 선택하고 장소 카드를 연다. 카페처럼 음식점 유형이 아니어도 사용자가 누른 곳이므로 그대로 보여준다.
- **건물·빈 곳 클릭과 드래그는 아무것도 조회하지 않는다.**
- Google 기본 정보 창은 띄우지 않는다(`event.stop()`).
- 웹·앱(WebView 지도 프레임)·모의 지도가 같은 공용 흐름(`useRegistration.pickOnMap`)을 쓴다. 모의 지도는 모의 장소를 실제 지도의 장소 아이콘처럼 보여준다.

## 변경 이력

- 2026-12-08: 가게 아이콘과 건물·빈 곳 모두 누른 지점 반경 50m의 음식점을 Nearby Search로 찾았다.
- 2026-12-09: 아이콘을 눌러도 누른 가게 대신 주변 목록이 나오고, 음식점 유형이 아닌 가게는 선택되지 않았다. 아이콘은 Place ID로 그 장소만 조회하도록 바꿨다(`docs/troubleshooting/2026-12-09-map-poi-click-not-selected.md`).
- 2026-12-13: 건물·빈 곳 클릭의 반경 50m 검색을 제거했다. 특정 장소를 누르지 않았는데 주변 가게 목록이 나오는 것은 사용자가 예상할 수 있는 동작이 아니었다. `/api/places/nearby`와 Nearby Search 핸들러도 삭제했다.

# Implementation

| 위치 | 역할 |
|---|---|
| `packages/registration/src/map-pick.ts` | 공용 계약 `MapPickTarget`(Place ID 필수), 좌표·대상 검증 |
| `packages/registration/src/api.ts` | `place(placeId)`: `GET /api/places/{id}` |
| `packages/registration/src/use-registration.ts` | `pickOnMap`: 장소를 불러와 바로 선택. 결과 이름 "지도에서 고른 장소" |
| `packages/registration/src/map-bridge.ts` | 앱 WebView 지도 프레임 → 앱 `pick` 이벤트(Place ID 필수) |
| `src/shared/lib/map/google-map-provider.ts` | `clickableIcons: true`, POI 클릭 시 `placeId` 전달과 기본 정보 창 차단 |
| `src/shared/ui/map/GooglePointMap.tsx` | Place ID가 있는 클릭만 `onPick`으로 전달 |
| `src/shared/ui/map/MockPointMap.tsx` | 모의 장소 아이콘(`{이름} 장소 아이콘`) |
| `src/shared/ui/map/SelectedPlaceMap.tsx`, `src/widgets/registration/ui/RegistrationWorkspace.tsx` | 등록 화면 연결(카테고리 칩으로 내 맛집을 볼 때는 끔) |
| `src/features/map-frame/ui/SearchMapBridge.tsx`, `apps/mobile/src/shared/map/useSearchMap.ts` | 앱 지도 프레임 → 앱 등록 화면 |

새 환경 변수나 Google 설정은 필요 없다. 상세 조회는 기존 `GOOGLE_PLACES_API_KEY`(Places API (New))를 쓴다.

# Result

- 웹·앱에서 장소 아이콘을 누르면 그 장소가 바로 선택되어 장소 카드가 열리고 핀으로 강조된다.
- 건물·빈 곳 클릭과 드래그는 외부 API를 쓰지 않는다.
- 테스트: `tests/unit/map-pick.test.ts`(Place ID 필수 검증, 프레임 이벤트, 상세 조회 URL·응답 검증, 주변 검색 API 제거), `tests/product/map-place-pick.spec.ts`(아이콘 클릭 시 상세 1회 조회·카드·핀 강조, 빈 곳 클릭·드래그 무조회, 주변 검색 API 제거).

# Retrospective

- 실제 Google 지도 아이콘 클릭은 live 키가 있는 환경에서만 확인할 수 있다. 모의 지도 아이콘은 같은 계약(Place ID + 좌표)으로 흐름만 검증한다.
- 아이콘을 누를 때마다 상세 조회 1회를 쓴다. 같은 장소를 반복해서 누르는 경우는 아직 줄이지 않았다.
