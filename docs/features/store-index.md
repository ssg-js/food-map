# Problem

공공데이터 상가정보 API에는 상호명 검색이 없다. 그래서 지도 사각형 안의 음식점을 최대 3,000곳까지 받아 서버에서 검색어로 걸렀다.

- 띄어쓰기가 다르면 못 찾았다("김밥천국"으로 "김밥 천국"을 못 찾음).
- 상호명이 정확히 맞는 가게도 거리순에 섞여 30개 밖으로 밀릴 수 있었다.
- 검색 한 번에 외부 호출을 최대 3회 썼다. 개발계정은 하루 10,000회이고, 범위가 너무 넓다고 거절할 때도 1회를 썼다.
- "맛집" 같은 일반어는 고정 문자열을 붙여 어느 가게에나 맞도록 우회했다.

# Why

상호명 검색은 가게 목록을 미리 갖고 있어야 할 수 있다. 공공데이터는 이용허락범위 제한이 없어 저장·가공할 수 있고, 같은 데이터를 분기마다 CSV로도 제공한다(data.go.kr 15083033). API로 지역 전체를 받는 것은 한도와 시간 때문에 비현실적이다.

# Decision

- CSV에서 **음식점(I2)만**, 검색과 표시에 필요한 열만 골라 `Store` 테이블에 적재한다. 원본 CSV는 저장소에 두지 않는다(`/data/stores/`는 git 제외).
- 검색 경로는 쿼리 종류가 아니라 **적재 여부**로 나눈다.
  - 지도 범위가 적재된 시도 안이면 DB에서 찾는다. 외부 호출과 사용량 예약이 없다.
  - 그 밖이면 기존 공공데이터 API 사각형 검색을 쓴다.
  - 상호명은 DB, 업종·범위는 API처럼 나누면 같은 지도에서 데이터 시점이 다른 결과가 섞이므로 그렇게 하지 않는다.
- 두 경로의 검색 규칙은 `store-search.ts` 하나로 같게 한다.
  - 비교는 NFC·소문자·공백 제거 문자열로 한다.
  - 검색어 단어를 모두 포함하는 가게만 남긴다(상호·지점·업종·동네·주소·건물명).
  - "맛집·음식점·식당"은 검색어에서 뺀다. 남는 단어가 없으면 범위 안 음식점 전체를 돌려준다.
  - 정렬은 상호명 일치(완전 → 앞부분 → 포함 → 그 외) 다음 지도 중심과의 거리 순이다.
- 저장할 때는 지금처럼 `storeOne`으로 최신 정보를 확인해 스냅샷을 남긴다(CSV는 분기 단위라 그 사이 폐업·변경이 있을 수 있다).
- 같은 건물 보기는 DB에 있으면 DB, 없거나 DB 오류면 API를 쓴다.
- 적재에 없던 가게는 지우지 않고 `active = false`로 둔다. 저장한 맛집은 스냅샷이 있어 영향이 없다.
- 인덱스는 `(active, latitude, longitude)` B-tree로 시작한다. `pg_trgm`, PostGIS는 실측 후 결정한다(검색은 항상 지도 범위로 먼저 좁혀진다).
- 증분 동기화(`storeListByDate`)는 활용가이드로 명세를 확인한 뒤 결정한다. 그전에는 분기마다 CSV를 다시 적재한다.

## 적재 범위 판단

- 적재할 때 시도마다 좌표 범위를 `StoreCoverage`에 기록한다. 좌표가 잘못 들어간 몇 곳 때문에 범위가 넓어지지 않도록 양끝 0.05%를 버린다.
- 지도 범위의 네 모서리와 중심이 모두 적재된 시도 범위 안일 때만 DB로 검색한다.
- 시도 범위는 사각형이라 실제 경계보다 넓다. 경기도 범위는 서울을 덮으므로, **둘러싸인 지역을 함께 적재해야 한다**(서울·인천·경기를 같이 적재한다).

# Implementation

| 위치 | 역할 |
|---|---|
| `prisma/schema.prisma`의 `Store`, `StoreCoverage` | 가게와 적재 범위. 마이그레이션 `20261215000000_store_index` |
| `src/shared/lib/public-data/store-search.ts` | 검색 규칙(정규화, 일반어, 일치 정도, 검색 키, 적재 범위 판단) |
| `src/shared/lib/public-data/store-csv.ts` | CSV 파서(RFC 4180, 스트리밍), 인코딩 판별(UTF-8/EUC-KR), 한글 헤더 매핑, 행 변환, 적재 범위 계산 |
| `src/shared/lib/public-data/store-index.ts` | DB 조회(`covers`, `search`, `inBuilding`). 적재 범위는 60초 캐시 |
| `src/shared/lib/public-data/store-handlers.ts` | 검색·같은 건물에서 DB 경로와 API 경로 분기 |
| `src/shared/lib/public-data/store-api.ts` | API 응답 가게의 검색 키(`publicStoreKeys`) |
| `src/shared/lib/public-data/deps.ts` | 요청에 `index` 주입 |
| `scripts/import-stores.ts` (`npm run stores:import`) | CSV 적재 |
| `src/app/api/places/search/route.ts`, `src/app/api/places/building/[buildingId]/route.ts` | 변경 없음(핸들러가 분기) |

## 적재 방법

1. data.go.kr 15083033에서 CSV를 받아 압축을 풀고 `data/stores/`에 둔다.
2. `npm run db:generate && npm run db:migrate:local`
3. `npm run stores:import -- data/stores/<서울>.csv data/stores/<인천>.csv data/stores/<경기>.csv`

- 기준월은 파일 이름의 `YYYYMM`에서 읽는다. 없으면 `--month 202609`로 준다.
- 상가업소번호 기준 upsert라 다시 실행해도 된다. 같은 시도가 여러 파일이면 한 번에 지정한다.
- 기본은 로컬 DB만 허용한다. 운영 DB는 `--allow-remote`를 붙인다(승인된 절차에서만).
- 한 시도의 일부만 담은 파일을 적재하면 나머지 가게가 비활성이 된다. 시도 전체 파일을 쓴다.

# Result

- 적재된 지역의 검색은 외부 호출 없이 DB에서 처리하고, 띄어쓰기와 상관없이 상호명이 맞는 가게가 앞에 온다.
- 테스트
  - `tests/unit/store-index.test.ts`: 검색 규칙, 적재 범위, CSV 파서·인코딩·헤더·행 변환, 핸들러 분기
  - `tests/integration/store-index.test.ts`: 실제 PostgreSQL에서 검색 SQL의 범위·단어·정렬·비활성·LIKE 특수문자, 같은 건물, 적재 범위
- 측정 예정: 적재 건수·테이블과 인덱스 용량·적재 시간·검색 응답 시간(평균, P95). 실제 CSV로 측정해 여기에 기록한다.

# Retrospective

- 적재 범위를 사각형으로 판단하는 것은 단순하지만 부정확하다. 수도권처럼 붙어 있는 지역을 함께 적재하는 것으로 시작하고, 문제가 되면 시군구 단위 범위로 좁힌다.
- `LIKE '%단어%'`는 B-tree 인덱스를 쓰지 못한다. 지도 범위 조건으로 먼저 좁힌 행에만 적용되므로 충분할 것으로 보지만, 넓은 범위에서 느리면 `pg_trgm`을 검토한다. 한글 trigram 동작과 운영 DB 호스팅의 확장 지원을 먼저 확인해야 한다.
