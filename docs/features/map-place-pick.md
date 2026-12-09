# Problem

지도에서 건물이나 가게 아이콘을 눌러도 아무 일도 일어나지 않았다. 지도 설정이 `clickableIcons: false`였고, 지도를 누른 위치로 장소를 찾는 기능이 없었다. 사용자는 이미 지도에서 보고 있는 가게도 이름을 다시 검색해야 등록할 수 있었다.

# Why

지도 서비스에서 "보이는 곳을 눌러 고르기"는 기본 기대 동작이다. 검색어를 몰라도, 건물만 알아도 그 안의 음식점을 바로 저장할 수 있어야 한다.

# Decision

- **가게 아이콘(POI)을 누르면 그 장소 하나만** 불러와 바로 선택한다. 지도가 클릭 이벤트로 주는 Place ID로 `GET /api/places/{id}`(상세 조회, `DETAILS` 한도)를 부른다.
  - 처음에는 POI도 반경 50m Nearby Search(`restaurant` 유형)로 처리했다. 그러자 카페처럼 음식점 유형이 아닌 가게를 누르면 결과에서 빠져 선택도 표시도 되지 않았고, 누른 곳 대신 주변 가게 목록이 나왔다(2026-12-09 수정). 사용자가 누른 장소는 유형과 관계없이 그대로 보여준다.
- **건물·빈 곳(Place ID 없음)을 누르면** 반경 50m의 음식점을 Nearby Search로 찾는다. 결과가 하나면 바로 선택하고, 여러 곳이면 후보 목록으로 보여준다.
- 필드는 텍스트 검색과 같은 Pro 필드만 요청한다(`id`, `displayName`, `formattedAddress`, `location`, `attributions`). 장소 정보는 저장하지 않는다.
- 외부 API 사용량 한도(`docs/features/api-usage-limits.md`)를 `NEARBY`로 함께 쓴다.
- Google 기본 정보 창은 띄우지 않는다(`event.stop()`).
- 검색 결과와 지도 선택 결과는 같은 후보 목록을 쓴다. 웹·앱·모의 지도가 같은 공용 흐름(`useRegistration.pickOnMap`)을 쓴다.

# Implementation

| 위치 | 역할 |
|---|---|
| `packages/registration/src/map-pick.ts` | 공용 계약: `MapPickTarget`, 반경·최대 개수, 좌표 검증, 거리 계산, 후보 불러오기(`loadPickCandidates`: POI는 상세, 건물은 주변), 바로 선택할 장소(`pickPreferred`) |
| `packages/registration/src/api.ts` | `place(placeId)`: `GET /api/places/{id}`, `nearby(target)`: `GET /api/places/nearby?lat=&lng=` |
| `packages/registration/src/use-registration.ts` | `pickOnMap`, `resultSource`, `resultsVisible`, `resultLabel`. 검색과 위치 선택이 같은 mutation을 쓴다 |
| `packages/registration/src/map-bridge.ts` | 앱 WebView 지도 프레임 → 앱 `pick` 이벤트 |
| `src/app/api/places/nearby/route.ts` | 로그인 확인, `NEARBY` 사용량 예약, 실패 기록 |
| `src/shared/lib/google-places/nearby-handler.ts` | 좌표 검증, Nearby Search 요청·응답 정리 |
| `src/shared/lib/google-places/provider.ts` | 모의 제공자의 `searchNearby`(반경 안 모의 장소를 거리순으로) |
| `src/shared/lib/map/google-map-provider.ts` | `clickableIcons: true`, POI 클릭 시 `placeId` 전달과 기본 정보 창 차단 |
| `src/shared/ui/map/GooglePointMap.tsx`, `SelectedPlaceMap.tsx` | `onPick` 연결 |
| `src/shared/ui/map/MockPointMap.tsx`, `mock-map-geometry.ts` | 모의 지도에서 드래그와 누르기 구분, 화면 좌표 → 위경도 |
| `src/widgets/registration/ui/RegistrationWorkspace.tsx`, `src/features/place-registration/ui/PlaceRegistrationPanel.tsx` | 웹 등록 화면 연결과 결과 문구 |
| `src/features/map-frame/ui/SearchMapBridge.tsx`, `apps/mobile/src/shared/map/useSearchMap.ts`, `apps/mobile/src/widgets/registration/RegistrationScreen.tsx` | 앱 지도 프레임 → 앱 등록 화면 |

## 필요한 Google 설정

새 환경 변수는 없다. live 모드에서는 기존 키 설정만 확인한다.

- `GOOGLE_PLACES_API_KEY`(서버 키): Places API (New)가 켜져 있고, 키의 API 제한에 Nearby Search가 포함된 Places API (New)가 허용되어 있어야 한다. 텍스트 검색과 같은 API라 대부분 이미 허용되어 있다.
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`(브라우저 키): 기존 Maps JavaScript API 설정 그대로.

# Result

- 웹·앱에서 가게 아이콘을 누르면 그 장소가 바로 선택되고 핀으로 강조된다. 건물·빈 곳(모의 지도 포함)을 누르면 주변 음식점이 후보로 나온다.
- 드래그로 지도를 옮길 때는 조회하지 않는다.
- 테스트: `tests/unit/map-pick.test.ts`(계약·검증·거리·좌표 변환·요청 형식·실패·모의 제공자·공용 API, CI 실행), `tests/product/map-place-pick.spec.ts`(실제 서버에서 지도 클릭 → 선택, 빈 위치 안내, 드래그 무조회, API 인증·검증). 실행 방법은 `docs/testing/README.md`.

# Retrospective

- 반경 50m는 고정값이다. 확대 수준에 따라 반경을 바꾸면 더 정확해질 수 있다.
- 음식점 유형은 `restaurant` 하나다. 카페·베이커리까지 넓히려면 텍스트 검색과 함께 바꾼다.
- 지도 클릭마다 Nearby Search 1회를 쓴다. 같은 지점을 연속으로 누르는 경우는 아직 줄이지 않았다.
- 제품 테스트의 좌표 클릭은 데스크톱 레이아웃에서만 검증한다.
