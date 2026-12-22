# Problem

가게 데이터가 공공데이터 상가정보(국내 좌표)로 바뀌었는데 지도는 Google Maps였다. 국내 지도 품질(건물·상호 표기, 도보 길)이 아쉽고, 지도 키와 장소 키가 같은 Google 계정 비용에 묶여 있었다. 사용자는 Google 키를 없애기로 했다.

# Why

- 국내 맛집 서비스라 국내 지도가 길·건물 표기가 정확하고 익숙하다.
- 지도와 장소 데이터를 Google에서 떼어내야 Google 결제·모니터링 코드를 걷어낼 수 있다.
- 지도 SDK는 이미 `IMapProvider`로 감싸 두었으므로 어댑터만 바꾸면 화면 코드는 그대로 쓸 수 있다.

# Decision

- 웹 지도는 **NAVER Maps JavaScript API v3**(네이버 클라우드 플랫폼 Maps, Dynamic Map)를 쓴다. 키는 `NEXT_PUBLIC_NAVER_MAP_KEY_ID`(Client ID, 브라우저 공개 값) 하나다. 비밀 키는 쓰지 않는다.
- 스크립트는 `oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=…`로 한 번만 불러온다. 인증이 실패하면 네이버가 부르는 `window.navermap_authFailure`에서 `food-map-naver-auth-error` 이벤트를 보내 지도 영역에 원인(웹 서비스 URL 등록)을 안내한다.
- 핀은 HTML 마커로 그린다. 강조할 때는 아이콘과 zIndex만 바꾸고 카메라를 움직이거나 마커를 다시 만들지 않는다(기존 Google 동작과 같음).
- **지도의 장소 아이콘을 눌러 고르기(map-place-pick)는 제거했다.** 네이버 지도는 POI 클릭 시 장소 ID를 주지 않고, 가게 ID도 공공데이터 상가업소번호라 연결할 방법이 없다. 가게는 검색어 + 지도 범위 검색으로 고른다.
- "지도에서 보기" 링크는 네이버 지도(`map.naver.com`)로 연다.
- **축척 막대**: 네이버 지도처럼 지금 확대 수준의 실제 거리(예: 50m, 1km)를 막대로 보인다. 네이버 기본 축척 컨트롤(`scaleControl`)을 켜고, 오른쪽 아래는 "현재 위치 표시" 버튼 자리라 네이버 로고가 있는 왼쪽 아래(`Position.BOTTOM_LEFT`)에 둔다. 확대·축소 버튼, 지도 종류, 지도 데이터 컨트롤은 계속 끈다. mock 지도에는 축척을 그리지 않는다(개발용).
- 앱(Expo)은 서버의 지도 프레임(`/map-search`, `/map-preview`)을 WebView로 띄우므로 앱에는 지도 키가 필요 없다.
- mock 모드(`EXTERNAL_API_MODE=mock`)에서는 키 없이 `MockPointMap`을 그린다.

# Implementation

- `src/shared/lib/map/naver-maps-types.ts` — 쓰는 부분만 정의한 네이버 지도 타입과 좌표 변환
- `src/shared/lib/map/load-naver-maps.ts` — 스크립트 로더, 인증 실패 이벤트
- `src/shared/lib/map/naver-map-provider.ts` — `IMapProvider` 구현(마커·강조·fitPoints·이벤트)
- `src/shared/ui/map/PointMap.tsx` — live/mock 지도 컴포넌트(이전 `GooglePointMap`)
- `src/shared/ui/map/SelectedPlaceMap.tsx` — 네이버 지도 링크
- `src/features/map-frame/` — 앱 WebView용 지도 프레임
- `src/shared/config/deployment.ts` — live 모드에서 `NEXT_PUBLIC_NAVER_MAP_KEY_ID` 확인(`BROWSER_MAP_KEY`)
- 제거: `google-map-provider.ts`, `google-maps-types.ts`, `load-google-maps.ts`, `packages/registration/src/map-pick.ts`, 지도 브리지 `pick` 이벤트, `useRegistration.pickOnMap`
- 테스트: `tests/unit/map-lifecycle.test.ts`(초기화 경쟁·리스너 정리·마커 강조·아이콘 기준점·축척 막대 옵션)

# Result

- 지도 키 하나(`NEXT_PUBLIC_NAVER_MAP_KEY_ID`)로 웹·앱 지도가 동작한다. 화면 코드는 `IMapProvider` 덕분에 import 이름만 바뀌었다.
- 번들: 네이버 지도 스크립트는 live 지도가 처음 뜰 때만 불러온다(기존과 같은 lazy 로드).

# Retrospective

- 지도 SDK를 추상화해 둔 덕에 교체 범위가 어댑터와 키 설정으로 좁았다.
- POI 고르기는 지도 SDK가 주는 데이터에 기대는 기능이라 SDK와 함께 사라졌다. 같은 경험이 필요하면 지도 클릭 좌표 주변 상가를 공공데이터로 찾는 방식이 있지만, 사용자가 예상하기 어려운 동작이라 이전에 50m 주변 검색을 없앤 결정과 맞지 않아 넣지 않았다.
