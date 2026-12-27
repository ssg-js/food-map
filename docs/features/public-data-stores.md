# Problem

가게 정보를 Google Places에서 가져와서 Place ID만 저장할 수 있었다. 이름·주소·좌표를 저장하지 못해 내 맛집을 볼 때마다 가게마다 외부 API를 불러야 했고, 비용과 키 관리 부담이 있었다.

# Why

공공데이터포털의 소상공인시장진흥공단 상가(상권)정보는 무료이고 저장이 허용된다. 가게 정보를 저장하면 내 맛집 목록·지도·필터가 외부 호출 없이 DB만으로 동작한다.

# Decision

- 가게 정보 출처를 공공데이터(`https://apis.data.go.kr/B553077/api/open/sdsc2`)로 바꾼다. 음식 업종(대분류 `I2`)만 쓴다.
  | 화면 동작 | 오퍼레이션 | 사용량 종류 |
  |---|---|---|
  | 지도 범위 검색 | `storeListInRectangle`(minx·maxx·miny·maxy) | `SEARCH`(페이지마다 1회) |
  | 가게 하나 조회, 처음 저장할 때 확인 | `storeOne`(key=상가업소번호) | `DETAILS` |
  | 같은 건물의 다른 맛집 | `storeListInBuilding`(key=건물관리번호) | `BUILDING` |
- 공공데이터에는 상호 검색이 없다. 지도 사각형의 음식점을 최대 3페이지(3,000곳)까지 받아, 검색어를 모두 포함하는 가게(상호·지점·업종·동·주소·건물명)만 지도 중심에서 가까운 순서로 최대 100곳 돌려준다. 범위에 3,000곳이 넘으면 `AREA_TOO_LARGE`로 확대를 안내한다.
- 저장할 때 서버가 `storeOne`으로 가게를 다시 받아 상호·주소·좌표·업종·건물·층과 저장 시각을 `Restaurant`에 남긴다. 클라이언트가 보낸 가게 정보는 믿지 않는다. 이미 저장한 가게의 카테고리 수정은 외부 호출을 하지 않는다.
- 카테고리 검사를 외부 호출보다 먼저 해서, 잘못된 요청이 사용량을 쓰지 않게 한다.
- 기존 Google Place ID 행은 지우지 않는다. `googlePlaceId`는 읽기 전용으로 남고, 화면에는 "이전 Google 장소"로 보인다(지도 표시 불가, 카테고리 수정·삭제 가능).
- 서비스 키는 포털의 Encoding 키(%가 들어 있음)와 Decoding 키를 모두 받는다. 오류는 포털 코드(XML `returnReasonCode`, JSON `resultCode`)로 분류한다: 키 오류 → 503 `SEARCH_DISABLED`, 트래픽 초과 → 429 `SEARCH_PROVIDER_LIMIT`, 결과 없음(03) → 빈 목록/404.
- mock 모드는 공공데이터 응답 모양을 흉내 내는 `mockStoreFetch`를 쓴다. 키 없이 개발·테스트할 수 있다.

# Implementation

| 위치 | 역할 |
|---|---|
| `src/shared/lib/public-data/store-api.ts` | URL·키 인코딩, 응답 해석·오류 분류, 가게 → `Place`, 검색 문자열 |
| `src/shared/lib/public-data/store-handlers.ts` | 검색·단일 가게·같은 건물 핸들러 |
| `src/shared/lib/public-data/provider.ts` | mock/live 모드, 서비스 키, 모의 공공데이터 fetch |
| `src/shared/lib/public-data/deps.ts` | 계정별 사용량 예약·실패 기록 연결 |
| `src/app/api/places/search/route.ts`, `src/app/api/places/[id]/route.ts`, `src/app/api/places/building/[buildingId]/route.ts` | 로그인 확인 후 핸들러 호출 |
| `src/app/api/restaurants/route.ts`, `src/shared/lib/personal-catalog.ts`, `src/shared/lib/catalog.ts` | 카테고리 선검사, 처음 저장 시 가게 스냅샷, 응답(`placeId`, `place`, `legacy`) |
| `prisma/migrations/20261213000000_public_data_store_snapshot` | `storeId`·가게 정보 컬럼, `(ownerId, storeId)` 유일, 스냅샷 CHECK, `googlePlaceId` nullable |
| `packages/registration/src/api.ts` | 공용 `Place`(업종·건물·층), `Restaurant`(`placeId`·`place`·`legacy`), `building()`, `PLACE_DATA_CREDIT` |
| `packages/registration/src/use-registration.ts` | `buildingStores`, `openBuilding` |
| `src/features/place-registration/ui/PlaceDetailCard.tsx` | 업종·건물·층, 같은 건물의 다른 맛집 |
| `src/features/saved-restaurants/*`, `apps/mobile/src/widgets/catalog/CatalogScreen.tsx` | 저장된 가게 정보로 목록·지도 표시(외부 호출 없음) |

환경 변수: `DATA_GO_KR_SERVICE_KEY`(live 모드 필수).

# Result

- 검색·상세·같은 건물 조회가 공공데이터로 동작하고, 내 맛집은 외부 호출 없이 표시된다.
- 테스트: `tests/unit/public-data-store.test.ts`(URL·키 인코딩, 응답·오류 해석, Place 변환, 검색 검증·필터·정렬·페이지·범위 초과, 한도·오류 처리, 상세·건물, 모의 제공자), `tests/product/catalog.spec.ts`, `place-detail-card.spec.ts`(저장 흐름).

# Retrospective

- 상호명 검색 품질과 호출량 문제는 CSV 적재 가게 인덱스로 개선한다(`docs/features/store-index.md`). 적재되지 않은 지역은 이 문서의 API 경로를 그대로 쓴다.
- 사용량 일·월 기준은 Google 정리 작업에서 한국 시간으로 바꿨다(`docs/features/api-usage-limits.md`).
- 저장한 가게 정보는 저장 시점 기준이다. 2026-12-17: 가게 인덱스와 비교해 정보 변경·이전 후보를 알리고 사용자가 고르면 반영한다(`docs/features/store-changes.md`). 증분 동기화(`storeListByDate`)는 아직 없다.
