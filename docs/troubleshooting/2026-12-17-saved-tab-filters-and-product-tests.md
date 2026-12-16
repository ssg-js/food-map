# Problem

로컬 제품 테스트(`npm run test:product`) 66건 중 12건이 main에서 실패하고 있었다. CI는 단위 테스트만 돌려서 드러나지 않았다. 원인을 나누면 실제 화면 버그 3개와, 이후 변경을 따라가지 못한 테스트 5개였다.

화면 버그

1. 지도 화면 "내 맛집" 탭의 카테고리 필터 칩이 비어 있었다. 장소를 한 번도 고르지 않은 채 탭을 열면 필터를 쓸 수 없었다.
2. 좁은 화면(700px 이하)에서 장소 카드의 저장 상태("저장한 맛집" / "아직 저장하지 않은 곳")가 보이지 않았다.
3. "내 맛집" 탭에서 지도가 저장한 맛집 위치로 맞춰지지 않았다(모의 지도). 실제 네이버 지도는 반대로, 목록이나 핀에 마우스를 올릴 때마다 카메라를 다시 맞춰 사용자가 옮긴 지도가 되돌아갈 수 있었다.

테스트가 낡은 경우

4. 어드민 기기 등록 오류를 `getByRole("alert")`로 찾았는데, Next의 라우트 안내 요소도 `role="alert"`여서 두 개가 잡혔다.
5. 이전 Google 행을 `?placeId=`로 조회했다. 공공데이터 전환 뒤 `placeId`는 상가업소번호만 찾는다.
6. 지도 범위 검색 결과 순서를 고정값으로 비교했다. 지금은 일치도와 지도 중심 거리로 정렬한다.
7. 로그인하지 않고 `/admin/api-usage`를 열면 주소가 그대로라고 기대했다. 실제로는 다른 없는 주소와 똑같이 404 뒤 `SessionGuard`가 로그인 화면으로 보낸다.
8. 휴대폰(터치) 프로젝트에서 목록 hover로 핀 강조를 확인했다. 터치 기기에는 hover가 없다.

# Cause

1. 카테고리 query는 공용 `useRegistration`에 있고 `enabled: selectedPlace !== null`이다. 장소 카드의 카테고리 고르기용 조건이었는데, 내 맛집 탭이 이 결과(`flow.categories.data`)를 빌려 쓰고 있었다.
2. 모바일 미디어 쿼리가 `.eyebrow` 전체를 숨겼다. 패널 소개 문구만 숨기려던 규칙이 장소 카드의 저장 상태(같은 클래스)까지 숨겼다.
3. 모의 지도(`MockPointMap`)는 `fitToPoints`를 무시했다. 실제 지도는 마커 갱신 effect 안에서 `fitPoints`를 불러, `activeId`(hover)가 바뀔 때도 다시 맞췄다. 또 `useSavedOnMap`이 렌더마다 새 `places` 배열을 만들어 같은 응답에도 effect가 다시 돌았다.

# Solution

1. `useSavedOnMap`이 탭을 열 때 카테고리를 직접 불러온다. 장소 카드와 같은 query key(`personalQueryKeys.categories`)라 캐시를 함께 쓴다. `SavedOnMapPanel`은 `saved.categories`를 쓰고, `RegistrationWorkspace`의 prop 전달을 지웠다.
2. 모바일 규칙을 `.panel-heading .eyebrow`로 좁혔다.
3. 카메라 맞춤을 마커 갱신과 분리해 핀 배열이 바뀔 때만 실행한다. `useSavedOnMap`은 `saved`·`places`를 `useMemo`로 고정한다. 모의 지도는 `src/shared/ui/map/fit-points.ts`의 `fitCamera`로 모든 핀이 들어오는 중심·확대 수준을 계산한다.
4~8. 테스트를 지금 동작에 맞췄다. 오류 문구로 alert를 거르고, 이전 행은 목록에서 `legacy: true`로 확인하고, 결과는 순서 없이 비교하고, 로그인하지 않은 어드민 접근은 없는 주소와 같은 결과인지 비교하고, hover 확인은 터치가 아닌 프로젝트에서만 한다(모바일은 이어지는 focus 강조로 확인).

# Verification

- `npm run test:product` 66건 통과(수정 전 54 통과·12 실패)
- `tests/unit/fit-points.test.ts` 추가, 단위 테스트 82건 통과
- lint, typecheck, build 통과

# Lessons Learned

- 제품 테스트는 CI에 없어서 실패가 쌓여도 모른다. 화면을 바꾸는 PR은 로컬 `test:product` 결과를 PR 본문에 적는다.
- 다른 기능의 query 결과를 빌려 쓰면 그 기능의 `enabled` 조건에 묶인다. 필요한 데이터는 같은 query key로 직접 구독한다.
- 카메라 이동처럼 사용자 조작을 덮어쓰는 effect는 의존성을 최소로 둔다.
