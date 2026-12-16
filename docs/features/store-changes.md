# Problem

저장한 가게 정보는 저장 시점의 공공데이터 스냅샷이다. 가게 인덱스(분기 CSV)를 다시 적재해도 저장한 맛집은 그대로라서,

- 폐업한 가게는 "최신 공공데이터에 없는 가게예요"라는 안내만 나오고, 가게가 근처로 옮겼어도 사용자가 다시 찾아 저장해야 했다(카테고리도 다시 골라야 함).
- 상호나 주소가 바뀐 가게는 아무 표시 없이 옛 정보로 남았다.

# Why

저장한 맛집을 "지도에서 다시 찾는" 서비스라 위치와 이름이 틀리면 다시 찾을 수 없다. 이미 적재한 가게 인덱스로 외부 호출 없이 알아낼 수 있다.

# Decision

- **비교는 가게 인덱스(Store)로 한다.** 목록을 내려줄 때 저장한 가게 번호로 Store를 한 번 조회한다. 외부 API를 부르지 않는다. 적재되지 않은 지역은 비교하지 않는다(알림 없음).
- **정보 변경**: 영업 중인 같은 가게의 상호·주소가 다르거나 위치가 30m 넘게 다르면 `latestPlace`로 최신 정보를 내려준다. 공백 차이와 측량 오차는 무시한다.
- **이전 후보**: 최신 적재에서 빠진 가게와 상호(+지점) 검색 키가 같은 영업 중 가게가 1km 안에 있으면 가장 가까운 곳을 `relocation`으로 내려준다. 이미 저장한 가게는 후보에서 뺀다(같은 가게를 두 번 저장하지 않게).
- **자동으로 바꾸지 않는다.** "저장한 정보는 저장 시점 기준"이라는 원칙을 유지하고, 사용자가 `최신 정보로 바꾸기` / `이 가게로 저장 옮기기`를 누를 때만 반영한다. 옮겨도 카테고리는 그대로다.
- **반영 API는 서버가 다시 확인한다.** `POST /api/restaurants/{id}/store`는 클라이언트가 보낸 가게 정보를 쓰지 않는다. 버전(`expectedUpdatedAt`)을 확인하고, 이전은 서버가 다시 계산한 후보와 요청한 가게 번호가 같을 때만 옮긴다. 다르면 409.
- 어디서 보이나: 웹 저장한 맛집 목록·앱 목록 화면에 안내와 버튼, 지도 화면 내 맛집 탭 목록에는 안내 한 줄(목록 행 전체가 버튼이라 버튼을 겹치지 않는다).

검토한 다른 방법

- 증분 동기화(`storeListByDate`)로 분기 사이 변경도 반영: 공식 요청변수·변경 구분 명세를 확인하지 못해 보류했다(`docs/features/store-index.md`). 이 기능은 인덱스가 갱신될 때마다 그대로 동작하므로, 나중에 증분 동기화가 인덱스를 갱신하면 추가 작업 없이 반영된다.
- 적재할 때 저장 맛집을 일괄 갱신: 사용자 확인 없이 기록을 바꾸고, 운영 DB 쓰기 범위가 커져 하지 않았다.

# Implementation

| 위치 | 역할 |
|---|---|
| `src/shared/lib/store-changes.ts` | `storeChanges`(정보 변경·이전 후보 계산), `findRelocation`, `snapshotDiffers`, `distanceMeters`, `RELOCATION_RADIUS_M` |
| `src/shared/lib/catalog.ts` | `rowChanges`, `flattenRestaurant`가 `storeMissing`·`relocation`·`latestPlace`를 붙인다 |
| `src/shared/lib/personal-catalog.ts` | `applyStoreChange`(refresh·relocate, Serializable 트랜잭션) |
| `src/app/api/restaurants/[id]/store/route.ts` | 반영 API |
| `src/app/api/restaurants/route.ts` | 단건·목록 응답에 변경 사항 포함 |
| `packages/registration/src/api.ts`, `catalog-api.ts` | `Restaurant.relocation`·`latestPlace`, `StoreChangeRequest`, 안내 문구, `applyStoreChange` |
| `src/features/saved-restaurants/ui/SavedRestaurants.tsx` | 웹 목록의 `StoreChangeNotice` |
| `src/features/saved-restaurants/ui/SavedOnMapPanel.tsx` | 내 맛집 탭 안내 한 줄 |
| `apps/mobile/src/widgets/catalog/CatalogScreen.tsx` | 앱 목록의 `StoreChangeNotice` |

성능: 목록 한 페이지(12곳)당 Store를 번호로 1번 조회한다(기본키). 빠진 가게가 있을 때만 내 저장 가게 번호 조회 1번과 빠진 가게마다 후보 조회(위경도 범위 + `nameKey`)를 한다. 빠진 가게는 드물다.

# Result

- 폐업 후 근처로 옮긴 가게는 버튼 한 번으로 저장을 옮기고 카테고리를 유지한다.
- 상호·주소가 바뀐 가게는 최신 정보로 바꿀 수 있다.
- 테스트
  - `tests/unit/store-changes.test.ts`: 거리, 바뀐 정보 판단(공백·오차 무시)
  - `tests/integration/store-changes.test.ts`: 실제 PostgreSQL에서 후보 반경·정보 변경·남의 맛집 404·버전/후보 불일치 409·카테고리 유지·이미 저장한 가게 제외
  - `tests/product/store-changes.spec.ts`: 웹 목록에서 옮기기·바꾸기

# Retrospective

- 상호가 바뀌면서 옮긴 가게는 찾지 못한다(검색 키가 다름). 실제 사례가 보이면 주소 일부·업종 일치로 넓힌다.
- 지점명이 바뀌면 후보에서 빠진다. 같은 이유로 필요할 때 넓힌다.
- 분기 사이 변경은 다음 CSV 적재 전까지 모른다. 증분 동기화는 명세 확인 후 결정한다.
