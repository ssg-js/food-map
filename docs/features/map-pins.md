# Problem

- 지도를 열면 비어 있었다. 칩을 누르거나 검색해야 핀이 나왔다.
- 핀이 이름 없는 파란 점이라, 네이버가 배경에 그린 가게 이름들 사이에서 무엇을 뜻하는지 알 수 없었다.
- 공공데이터 좌표는 가게가 아니라 건물 단위인 경우가 많다. 광교 아브뉴프랑은 반경 200m 안 132곳이 좌표 14개에 모여 있고 72곳이 한 점이다. 핀이 완전히 겹치면 맨 위 한 곳만 누를 수 있었다.
- 검색 결과가 30곳에서 잘려 번화가가 비어 보였다.

# Why

우리 지도의 강점은 모든 가게를 그리는 것이 아니라 **누가 저장했고 평가가 어떤지**다. 네이버 가게 이름을 숨기고 우리 데이터로 채우는 방법(Style Editor)도 검토했지만, 좌표가 겹쳐 오히려 더 비어 보인다. 네이버 지도는 배경으로 두고 그 위에 평가를 얹는다.

# Decision

1. **지도를 열면 바로 맛집을 보여준다.** 지금 지도 범위에서 공개로 저장됐거나 리뷰가 있는 가게를 최대 100곳. 리뷰가 있는 곳 → 기록이 많은 곳 순이고, 같으면 가게 번호의 해시 순이라 한 동네에 몰리지 않는다. 검색·카테고리·팔로잉을 켜면 그 결과만 보인다.
   - 공개를 끈 사람의 저장은 빠진다. 내 저장은 비공개여도 나에게만 보이고, 저장 수에는 합산하지 않는다.
2. **핀에 음식 아이콘·이름·별점을 담는다.** 이름표끼리, 또는 이름표가 다른 핀을 가리면 뒤의 이름표를 숨긴다(커서를 대거나 고르면 보인다).
3. **화면에서 핀이 겹치면 하나로 묶고 +N을 단다.** 기준은 건물이 아니라 픽셀(중심 거리 30px)이다. 확대하면 풀리고, 같은 좌표는 끝까지 묶여 있다.
4. **겹친 핀의 목록은 핀 오른쪽에 뜬다.** 웹은 커서를 대면, 모바일은 누르면 열린다. 오른쪽이 150px보다 좁고 왼쪽이 더 넓으면 왼쪽에 뜬다. 검색창과 시트는 피한다.
   - 커서로 연 목록은 떠나면 닫히고(목록으로 옮겨 갈 0.22초는 기다린다), 눌러서 연 목록은 ✕·Esc·지도 누르기·지도 이동으로 닫힌다.
5. **검색은 100곳까지, 목록은 30곳씩 "더 보기".** 핀은 처음부터 모두 보인다.

묶기는 네이버 클러스터링 모듈 대신 직접 계산한다. 모의 지도와 같은 규칙을 써서 테스트할 수 있고, 핀 100개면 계산이 가볍다.

# Implementation

| 위치 | 역할 |
|---|---|
| `src/app/api/places/popular/route.ts`, `src/shared/lib/community.ts`(`popularPlaces`) | 범위 안 공개 맛집 API(로그인 필요) |
| `src/features/popular-places/` | 지도를 열면 보이는 맛집을 불러오는 hook |
| `src/shared/lib/use-settled-value.ts` | 지도가 0.3초 멈춘 뒤에만 요청 |
| `src/shared/lib/map/pin-groups.ts` | 겹침 묶기, 이름표 자리 계산(순수 함수) |
| `src/shared/lib/map/pin-view.ts` | 업종별 아이콘, 핀 HTML(가게 이름은 escape) |
| `src/shared/ui/map/usePinGroups.ts`, `usePinPopup.ts`, `PinGroupList.tsx` | 묶음 상태, 목록 여닫기, 오른쪽 목록 |
| `src/shared/ui/map/PointMap.tsx`, `MockPointMap.tsx`, `src/shared/lib/map/naver-map-provider.ts` | 네이버·모의 지도에 연결, 커서 이벤트 |
| `src/widgets/registration/ui/RegistrationWorkspace.tsx` | 모드별로 보여줄 핀과 별점 선택 |
| `packages/registration/src/{search-results,use-show-more,community}.ts` | 한도 100, 더 보기, API 계약(웹·앱 공용) |

성능: 묶기는 확대 수준이나 가게 목록이 바뀔 때만 다시 계산한다. 마커는 모양이 바뀔 때만 다시 그린다(커서가 올라간 채로 다시 그리면 목록이 깜빡인다). 별점은 한 번의 요청으로 최대 100곳을 받는다.

# Result

- 테스트: `tests/unit/map-pins.test.ts`, `tests/unit/map-lifecycle.test.ts`, `tests/product/map-pins.spec.ts`, `tests/product/viewport-search.spec.ts`(100곳·더 보기)
- 화면: `docs/screenshots/map-pins-desktop.png`, `docs/screenshots/map-pins-mobile.png`
- 실제 네이버 지도에서 핀 위치 계산(오차 1px 미만)과 마커의 mouseover·mouseout·click 이벤트를 확인했다.

# Retrospective

- 네이버가 그린 가게 이름은 눌러도 반응하지 않는다. 지도 API가 어떤 가게인지 알려주지 않는다.
- 같은 가게가 네이버 글자와 우리 핀으로 두 번 보일 수 있다.
- 데이터에 없는 가게는 나오지 않는다. 가게 직접 등록은 따로 정한다.
- Expo 앱의 지도도 같은 핀을 쓰지만, 지도를 열면 바로 보이는 맛집은 웹/PWA에만 있다.
