# Problem

휴대폰(폭 700px 이하)에서 검색한 뒤 지도를 옮기면 나오는 "현 지도에서 검색" 버튼이 위아래로 길게 늘어나 지도를 덮었다. Expo 앱의 같은 버튼은 화면 가운데가 아니라 왼쪽으로 치우쳐 있었다.

# Cause

- 웹: 모바일 CSS에 현재 위치 버튼을 아래에 붙이려는 `.food-map-app .map-pane > .button { bottom: 12px !important; }` 규칙이 있었다. "현 지도에서 검색" 버튼도 `.map-pane` 바로 아래의 `.button`이라 이 규칙이 함께 걸렸다. 버튼 자체 규칙의 `top: 48px`과 이 `bottom: 12px`가 둘 다 잡혀, 절대 위치 요소가 위아래로 늘어났다.
- 앱: `left: "28%"`로 위치를 정해, 버튼 폭과 화면 폭에 따라 가운데에서 벗어났다.

# Solution

- 웹: 넓은 선택자를 현재 위치 버튼만 가리키게(`.map-pane > .map-locate-button`) 바꿨다. 현재 위치 버튼은 인라인 style 대신 `.map-locate-button` 클래스로 위치를 정한다. "현 지도에서 검색"은 칩 줄 아래 가운데의 알약 버튼으로 `top`만 정한다(`docs/features/naver-style-map.md`).
- 앱: 가로 전체 줄(`left: 0; right: 0; alignItems: center`, `pointerEvents="box-none"`) 안에서 버튼을 가운데 정렬했다.

# Verification

- 375×812 미리보기에서 검색 → 지도 이동 후 버튼 크기 97×48px, 칩 줄 아래(위 172px)에 놓임을 확인했다.
- 제품 테스트의 지도 범위 검색(`viewport-search.spec.ts`)이 모바일·데스크톱 프로젝트에서 버튼을 찾아 누른다.

# Lessons Learned

- `.map-pane > .button`처럼 넓은 선택자에 `!important`로 위치를 박으면, 나중에 같은 자리에 들어오는 다른 버튼이 함께 깨진다. 위치 규칙은 그 요소만의 클래스에 건다.
- 절대 위치 요소는 `top`과 `bottom`을 함께 잡으면 높이가 늘어난다. 둘 중 하나만 정하는지 확인한다.
