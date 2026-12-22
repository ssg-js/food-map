# Problem

- 지도 위 위치 안내("현재 위치를 표시했어요", "위치 권한이 꺼져 있어…")가 지도 아래쪽에 넓은 상자로 계속 떠 있었다. 휴대폰에서는 오른쪽의 확대·축소 버튼과 "현재 위치 표시" 버튼 바로 옆에 붙어 배치가 어색했다.
- 장소 찾기에 입력칸이 세 개(음식 종류로 찾기, 대표 메뉴로 찾기, 장소 검색) 있었다. 세 칸의 내용은 결국 띄어쓰기로 이어 붙여 한 번에 검색했기 때문에, 칸이 나뉘어 있어도 결과는 같고 화면만 번잡했다.

# Why

- 위치 안내는 "지금 지도가 어디를 보여 주는지" 알려 주는 일회성 정보다. 지도가 자리를 잡은 뒤에도 남아 있으면 지도와 버튼을 가린다.
- 지명 검색(`place-name-search.md`) 뒤로는 "성수동 짬뽕"처럼 동네·메뉴·가게 이름을 한 줄에 쓰는 것이 기본 사용법이 되었다. 칸을 나누면 오히려 어디에 무엇을 써야 하는지 고민하게 만든다.

# Decision

**위치 안내 → 잠깐 뜨고 사라지는 작은 안내(토스트)**

- 내용만큼만 너비를 갖는 작은 알약 모양으로, 지도 위쪽 가운데에 띄운다. 오른쪽 버튼 열과 겹치지 않는다.
- 위치를 확인하는 동안에는 기다리고, 결과가 나오면 지도 범위가 확정된 때부터 2.2초 뒤 0.4초 동안 흐려지며 사라진다. 그사이 지도를 또 움직이면 멈춘 뒤부터 다시 잰다.
- 이미 사라진 안내는 지도를 움직여도 다시 띄우지 않는다. 새 안내(다시 위치 찾기 등)가 생길 때만 다시 뜬다.
- 권한이 꺼져 있으면 안내 안에 "허용 방법"을 함께 둔다. 사라진 뒤에도 "현재 위치 표시"를 누르면 자세한 허용 안내가 열린다.
- 움직임 줄이기 설정에서는 흐려지는 효과 없이 바로 사라진다.

**검색창 하나로 합치기**

- 장소 찾기에는 검색창 하나만 둔다. 안내 문구: "동네·역, 가게 이름, 메뉴", "동네·역 이름을 함께 쓰면 그곳에서, 없으면 지금 지도에서 찾아요".
- 서버 검색 방식은 바뀌지 않는다. 예전에도 세 칸을 이어 붙인 한 줄을 보냈다.
- 웹과 앱이 같은 공용 상태(`packages/registration`)를 쓰므로 `foodQuery`, `dishQuery`를 없애고 `searchInput` 하나만 남겼다. `composedQuery`는 입력값의 공백을 정리한 값이다.
- "내 맛집" 탭의 검색은 저장한 맛집을 거르는 다른 기능이라 그대로 둔다.

# Implementation

- 웹 위치 안내: `src/shared/ui/map/MapToast.tsx`(새로 만듦), `src/shared/ui/map/SelectedPlaceMap.tsx`(지도 범위가 확정될 때마다 `settleKey`를 올려 토스트에 넘김), `src/app/globals.css`의 `.map-toast`
- 앱 위치 안내: `apps/mobile/src/shared/map/MapToast.tsx`(Animated로 흐려짐), `apps/mobile/src/shared/map/useSearchMap.ts`(`settleKey`), `apps/mobile/src/shared/map/SearchMap.tsx`, `SearchMap.web.tsx`
- 검색창: `packages/registration/src/use-registration.ts`, `src/features/place-registration/ui/PlaceRegistrationPanel.tsx`, `apps/mobile/src/widgets/registration/RegistrationScreen.tsx`
- 테스트: `tests/product/default-location.spec.ts`(안내가 사라지는지), 검색창을 쓰던 제품·앱 화면 테스트의 선택자를 "장소 검색"으로 바꿈

# Result

- 휴대폰 375px에서 안내가 위쪽 가운데 한 줄(높이 32px)로 뜨고, 확대·축소 버튼(위쪽 155px부터)과 겹치지 않는다.
- 안내는 약 2.2초 보인 뒤 흐려져 사라진다(미리보기에서 시간별 투명도로 확인).
- 장소 찾기 화면이 입력칸 하나와 검색 버튼으로 줄었다.

# Retrospective

- 렌더링 비용: 지도 범위가 확정될 때마다 숫자 하나가 바뀌어 토스트만 다시 그린다. 지도 범위 보고는 원래 지도가 멈췄을 때만 오므로 빈도가 낮다.
- 앱은 실기기에서 흐려지는 움직임을 확인하지 못했다.
