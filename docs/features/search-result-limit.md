> **2026-12-27 변경(v1.1.0)**: 한도를 100곳으로 늘리고 목록에 "더 보기"(30곳씩)를 붙였다. 겹치는 핀은 묶는다. 아래의 30곳과 "클러스터링은 하지 않는다"는 당시 결정이며, 지금 기준은 `docs/features/map-pins.md`다. 한도에 닿으면 안내하는 방식은 그대로다.

# Problem

장소 검색은 지도 범위 안에서 최대 30곳만 돌려준다(이름 일치 → 지도 가운데와 가까운 순). 그런데 화면은 "검색 결과 30곳"만 보여줘서, 찾는 가게가 목록에 없을 때 "없는 가게"인지 "잘려서 안 보이는 것"인지 알 수 없었다.

남은 작업 목록에는 "marker clustering 또는 viewport 내 최대 결과 수 안내"가 있었다(`bounds-restaurant-query.md`).

# Why

지금 지도에 동시에 뜨는 핀 수를 먼저 확인했다.

| 화면 | 핀 수 상한 | 근거 |
|---|---|---|
| 장소 찾기(검색 결과) | 30 | `SEARCH_RESULT_LIMIT` |
| 내 맛집(저장 목록) | 12 | 목록 한 쪽(`pageSize` 12) |
| 같은 건물 가게 | 목록으로만 표시 | `BUILDING_RESULT_LIMIT` 100 |

30개 이하의 핀은 클러스터링 없이도 렌더 비용과 가독성에 문제가 없다. 클러스터링은 네이버 지도 쪽 추가 모듈, 모의 지도 구현, 핀-목록 강조 연동을 모두 바꿔야 해서 지금 얻는 것보다 비용이 크다. 반면 결과가 잘렸다는 사실을 모르는 문제는 바로 사용자를 헷갈리게 한다.

# Decision

- **클러스터링은 하지 않는다.** 한 화면의 핀이 30개를 넘는 기능(예: 저장 맛집 전체를 지도에 한 번에 표시)을 만들 때 다시 판단한다.
- **결과가 한도에 닿으면 안내한다.** "가까운 순으로 30곳까지 보여줘요. 찾는 가게가 없으면 지도를 확대하거나 가게 이름을 더 정확히 입력해주세요." 웹·앱 검색 결과 목록 위에 보여준다.
- **API 응답 형식은 바꾸지 않는다.** 응답에 "더 있음" 필드를 넣으면 이미 설치된 앱과 계약이 달라진다. 결과 수가 한도와 같으면 "더 있을 수 있다"고 안내한다(정확히 30곳뿐인 경우에도 안내가 나오지만, 문구가 "30곳까지 보여줘요"라 틀린 말이 아니다).
- 한도 값은 `packages/registration`으로 옮겨 서버 검색과 화면 안내가 같은 값을 쓴다.

# Implementation

| 위치 | 역할 |
|---|---|
| `packages/registration/src/search-results.ts` | `SEARCH_RESULT_LIMIT`, `SEARCH_RESULTS_CAPPED_NOTICE`, `searchResultsCapped` |
| `src/shared/lib/public-data/store-handlers.ts` | 공통 한도 값을 가져와 검색(인덱스·공공데이터 API)에 쓰고 다시 내보낸다 |
| `src/features/place-registration/ui/PlaceRegistrationPanel.tsx`, `src/app/globals.css`(`.search-capped`) | 웹 안내 |
| `apps/mobile/src/widgets/registration/RegistrationScreen.tsx` | 앱 안내 |

성능 영향 없음: 요청·렌더 수가 그대로이고 결과 수 비교 하나만 늘었다.

# Result

- 결과가 30곳이면 목록 위에 안내가 나오고, 적으면 나오지 않는다.
- 테스트: `tests/unit/viewport-search.test.ts`(한도 판단), `tests/product/viewport-search.spec.ts`("search results that reach the limit…": 응답을 30곳으로 바꿔 안내 확인, 3곳이면 안내 없음)

# Retrospective

- 정확한 "더 있음"이 필요해지면 서버가 한도+1개를 조회해 응답 헤더나 새 필드로 알려주는 방식을 쓴다(앱 버전과 함께 바꿔야 한다).
- 저장 맛집 전체를 지도에 한 번에 보여주는 기능이 생기면 클러스터링을 다시 검토한다.
