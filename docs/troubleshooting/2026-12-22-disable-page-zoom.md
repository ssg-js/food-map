# Problem

모바일에서 두 손가락으로 벌리거나 두 번 탭하면 지도뿐 아니라 화면 전체(머리글, 검색창, 버튼)가 확대·축소됐다. 확대된 상태에서는 머리글과 버튼이 화면 밖으로 밀려 앱처럼 쓰기 어려웠다. 입력칸(글자 크기 16px 미만)을 누르면 iOS Safari가 화면을 자동으로 키우는 문제도 있었다.

# Cause

- `viewport`에 `maximum-scale`·`user-scalable` 설정이 없어 브라우저 기본 확대가 그대로 허용됐다.
- iOS Safari는 접근성 때문에 `user-scalable=no`를 무시하고 두 손가락 확대를 계속 허용한다. viewport 설정만으로는 막을 수 없다.
- 앱(Expo)의 지도는 웹 `/map-search`를 WebView로 띄우므로 같은 문제가 앱 지도 화면에도 있었다. Android WebView는 내장 확대 설정이 따로 있다.

# Solution

- `src/app/layout.tsx`: viewport에 `maximumScale: 1`, `userScalable: false`를 넣었다. Android Chrome의 확대와 iOS의 입력칸 자동 확대를 막는다.
- `src/app/globals.css`: `html { touch-action: pan-x pan-y; }`. 스크롤은 그대로 두고, 브라우저가 처리하는 두 손가락 확대와 두 번 탭 확대를 막는다.
- `src/shared/ui/PageZoomLock.tsx`(Providers에 연결): iOS Safari의 `gesturestart/gesturechange/gestureend` 기본 동작을 막아 두 손가락 확대를 끈다.
- `apps/mobile/src/shared/map/MapFrame.tsx`: Android WebView에 `setBuiltInZoomControls={false}`.
- 지도(네이버 지도)는 자체 touch 이벤트로 확대·축소하므로 계속 두 손가락으로 확대할 수 있다. 확대 버튼도 그대로다.

# Verification

- 제품 테스트 `tests/product/default-location.spec.ts`: viewport에 `maximum-scale=1`, `user-scalable=no`가 있고 `html`의 `touch-action`이 `pan-x pan-y`인지 확인한다.
- 실제 iPhone·Android 기기에서의 두 손가락 제스처는 자동 테스트로 재현할 수 없어 기기에서 확인한다.

# Lessons Learned

- iOS Safari에서 화면 확대를 막으려면 viewport 설정, `touch-action`, `gesture*` 이벤트 세 가지가 함께 필요하다.
- 화면 확대를 막으면 저시력 사용자가 글자를 키우는 방법이 줄어든다. 글자는 OS의 글자 크기 설정과 데스크톱 브라우저 확대(Ctrl/⌘ +)로 키울 수 있게 두었고, 본문 글자를 너무 작게 쓰지 않는다.
