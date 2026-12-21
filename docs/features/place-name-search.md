# Problem

장소 검색은 지금 보고 있는 지도 범위 안에서만 찾았다. 그래서 강남을 보면서 "성수동 짬뽕"을 치면, 성수동 가게 주소에 "성수동"이 들어 있어도 화면 밖이라 0건이었다. "강남역", "홍대"처럼 역 이름이나 동네 별칭은 가게 데이터(주소·동 이름)에 아예 없어서, 지도를 옮겨도 찾을 수 없었다.

# Why

사람들은 "어디 + 무엇"으로 검색한다("성수동 짬뽕", "홍대 파스타"). 지명을 알아보지 못하면 사용자가 먼저 지도를 그 동네로 옮긴 뒤에 검색해야 하고, 역·별칭 검색은 그렇게 해도 실패한다.

상호명의 앞뒤가 달라도 찾는 부분 일치("반점" → "홍콩반점0410")는 이미 된다. 이번 문제는 지명뿐이다.

# Decision

검색어에서 지명 단어를 찾으면, 그 단어는 **위치**로 쓰고 나머지 단어로 **그 지역에서** 찾는다. 지명이 없으면 지금처럼 지도 범위에서 찾는다.

지명은 DB의 지역표(`SearchRegion`)로 알아본다. 외부 지오코딩 API(네이버 지역 검색 등)는 쓰지 않는다. 새 키와 외부 호출 비용이 생기고, 검색할 때마다 외부 호출이 늘기 때문이다.

| 지역 종류   | 만드는 방법                                                  | 예                                   |
| ----------- | ------------------------------------------------------------ | ------------------------------------ |
| 구(SIGUNGU) | 적재한 가게 도로명 주소의 시군구, 시 아래 구                 | 강남구, 수원시, 팔달구               |
| 동(DONG)    | 가게의 행정동 이름을 정리해 합친다(역삼1동·역삼2동 → 역삼동) | 성수동, 역삼동                       |
| 도로(ROAD)  | 도로명 주소의 'OO로'. 'OO길'은 너무 많고 짧아서 뺀다         | 테헤란로, 을지로                     |
| 역(STATION) | 도시철도 역사 공공데이터 CSV                                 | 강남역, 홍대입구역                   |
| 별칭        | 코드의 표(`REGION_ALIASES`)로 지역표 이름을 가리킨다         | 홍대 → 홍대입구역, 가로수길 → 신사역 |

정한 규칙:

- **지역 범위**: 그 지역 가게 좌표의 양 끝 2%를 버린 범위다. 주소와 좌표가 어긋난 가게 몇 곳 때문에 범위가 옆 구까지 넓어지지 않게 한다. 범위가 반폭 약 700m보다 좁으면(역, 작은 동) 그만큼 넓힌다. 결과는 지역 중심에서 가까운 순이다.
- **같은 이름**: 신사동(강남·관악·은평)처럼 이름이 같으면 지금 지도 중심에서 가장 가까운 곳을 쓴다.
- **줄임말은 사람이 고른 것만 쓴다**: "성수" → 성수역처럼 자동으로 '역'·'동'을 붙이지 않는다. "중앙 해장"의 '중앙'이 중앙역으로, "본죽"을 찾는 '본'이 본동으로 바뀌면 상호 검색이 망가진다. 자주 쓰는 줄임말만 별칭 표에 넣는다.
- **가게가 3곳 미만인 동·도로는 지명으로 쓰지 않는다**: 잘못 적힌 주소 한두 건이 지역이 되는 것을 막는다.
- **지명 단어 하나만 검색하면**("을지로") 그 지역의 음식점을 가까운 순으로 보여준다. 지명 단어는 검색어에서 빼기 때문이다.
- **현 지도에서 검색**은 지명 단어만 빼고 지금 지도에서 찾는다. 지명으로 성수동을 찾은 뒤 지도를 건대로 옮겨 다시 찾으면, 건대 근처의 "짬뽕"을 찾는다.
- **지역표를 읽지 못하면** 지명 없이 지도 범위에서 찾는다. 지명 해석이 실패해도 검색 자체는 막지 않는다.
- **메뉴**: 공공데이터에는 메뉴가 없다. 업종 분류에 있는 이름(돈가스, 치킨 등)은 업종으로 찾고, 업종에 없는 메뉴(짬뽕 등)는 상호명에 들어 있어야 찾는다.

# Implementation

**코드 위치**

- `prisma/schema.prisma` `SearchRegion`, `prisma/migrations/20261221000000_search_region/`: 지역표. 테이블만 만들고 내용은 스크립트로 채운다.
- `src/shared/lib/public-data/search-region.ts`: 순수 규칙. 동 이름 정리(`dongRegionName`), 묶음 합치기(`regionsFromGroups`), 역 CSV 열 찾기(`stationColumns`, `stationFromCells`), 별칭 표(`REGION_ALIASES`), 같은 이름 고르기(`pickRegion`)
- `src/shared/lib/public-data/region-build.ts`: 가게(Store)로 구·동·도로 묶음을 만드는 SQL과, 지역표를 한 트랜잭션에서 통째로 바꾸는 함수
- `scripts/build-search-regions.ts` (`npm run regions:build`): 지역표 만들기. `--stations 파일`로 역도 넣는다. 기본은 로컬 DB만, 운영은 `--allow-remote`
- `src/shared/lib/public-data/store-index.ts` `findRegion`: 검색어 단어(와 별칭)로 지역표를 찾는다. `search`는 정렬 기준점(지역 중심)을 받을 수 있다.
- `src/shared/lib/public-data/store-handlers.ts` `resolvePlaceName`: 지명 단어를 빼고 검색 범위·기준점을 정한다. 응답은 `{ items, area? }`
- `src/app/api/places/search/route.ts`: 위 handler를 쓰는 API. `here=1`이면 현 지도에서 검색이다.
- `packages/registration/src/api.ts` `SearchArea`, `PlaceSearchResult`: 웹·앱이 함께 쓰는 응답 계약
- `packages/registration/src/use-registration.ts`: `searchArea`를 내보낸다. 지명으로 찾았으면 지도가 결과로 옮겨 가는 동안(1.2초) 들어오는 범위를 '검색한 범위'로 받아, '현 지도에서 검색' 버튼이 바로 뜨지 않게 한다.
- `packages/registration/src/map-bridge.ts`: 앱 지도 상태에 `fitPoints`를 추가했다. 핀 한도를 결과 한도(30)에 맞췄다(전에는 12개를 넘으면 지도 상태를 버렸다).
- 웹: `src/widgets/registration/ui/RegistrationWorkspace.tsx`(지명 결과면 핀에 맞춰 지도 이동), `src/features/place-registration/ui/PlaceRegistrationPanel.tsx`("성수동 주변 검색 결과" 제목, 검색 도움말)
- 앱: `apps/mobile/src/shared/map/useSearchMap.ts`, `src/features/map-frame/ui/SearchMapBridge.tsx`(지명 결과면 핀에 맞춰 지도 이동), `apps/mobile/src/widgets/registration/RegistrationScreen.tsx`(제목)

**데이터 흐름**

1. 검색: `GET /api/places/search?q=성수동 짬뽕&bounds=…`
2. `parseSearchQuery` → 단어 `["성수동", "짬뽕"]`
3. `findRegion`: 단어와 별칭으로 지역표를 조회하고, 같은 이름이면 지도 중심에 가까운 곳을 고른다 → 성수동(성동구)
4. 검색어에서 "성수동"을 빼고, 성수동 범위 안에서 "짬뽕"을 찾는다. 정렬은 상호 일치 → 성수동 중심 거리 순이다.
5. 응답 `{ items: [...], area: { name: "성수동", kind: "DONG", bounds } }`
6. 화면: 제목 "성수동 주변 검색 결과 N곳". 지도는 결과 핀이 모두 보이게 맞춘다.

**성능**

- 지역 조회는 `nameKey` 색인으로 단어 수만큼의 행만 읽는다. 검색 한 번에 쿼리 하나가 늘어난다.
- 외부 호출은 늘지 않는다. 적재된 지역 검색은 지금처럼 DB만 쓴다.
- 화면에서 늘어난 것은 결과가 바뀔 때 한 번 하는 지도 맞춤뿐이다. 번들 크기 변화는 거의 없다.
- 지역표 만들기는 전국 가게 81만 곳을 한 번 묶는 SQL이다. 가게를 다시 적재할 때만 실행한다.

**운영 절차**

1. 배포하면 마이그레이션으로 빈 지역표가 생긴다. 이 상태에서도 검색은 지금처럼 지도 범위로 동작한다.
2. `npm run regions:build -- --allow-remote --stations <역 CSV>`로 채운다. 운영 DB 변경이라 승인을 받고 실행한다.
3. 분기마다 가게를 다시 적재하면 `npm run regions:build -- --allow-remote`를 다시 실행한다. 역은 그대로 남는다.

역 CSV는 국가철도공단 도시광역철도 역사정보(data.go.kr 15013205: 역사명·노선명·역위도·역경도) 또는 서울교통공사 역 좌표 파일(역명·호선·위도·경도)을 쓴다. 엑셀 파일이면 CSV로 저장해서 넣는다.

# Result

- "성수동 짬뽕", "강남구 파스타", "테헤란로 김밥", "강남역 국밥", "홍대 카페"처럼 지명 + 무엇으로 검색하면, 지금 지도 위치와 상관없이 그 지역에서 찾고 지도를 옮긴다.
- 지명 단어 하나만 치면 그 동네 음식점을 보여준다.
- 지명이 없으면 지금과 똑같이 현재 지도 범위에서 찾는다.
- 테스트
  - 단위: `tests/unit/place-name-search.test.ts`, `store-index.test.ts`, `registration-api.test.ts`
  - 통합: `tests/integration/store-index.test.ts`(실제 PostgreSQL로 지역표 만들기와 지역 안 검색)
  - 제품: `tests/product/place-name-search.spec.ts`. 강남을 보다가 "성수동 맛집" → 성수동 결과, 지도 이동, 현 지도에서 검색
- 화면: `docs/screenshots/place-name-search-{desktop,mobile}.png`

# Retrospective

- 동 범위는 가게 좌표로 만들기 때문에 실제 행정 경계와 조금 다르다. 가게가 없는 공원·하천 쪽은 범위에 들어가지 않는다.
- 법정동(성수동1가 등)은 가게 테이블에 따로 저장하지 않아 행정동 이름을 정리해서 쓴다. 법정동과 행정동 이름이 크게 다른 곳(익선동 등)은 별칭으로 메운다.
- 별칭은 사람이 관리하는 표라서, 자주 쓰는데 빠진 동네가 보이면 `REGION_ALIASES`에 더한다. 별칭은 역 이름을 가리키므로 역 CSV를 넣어야 동작한다.
- 지명이 상호 첫 단어와 같은 경우("을지로 골뱅이"라는 가게)에는 지명으로 먼저 해석된다. 그 지역에서 나머지 단어로 찾기 때문에 대개 같은 가게가 나온다.
