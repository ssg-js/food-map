# Problem

위치 권한을 한 번 거절하면 브라우저와 앱 모두 다시 묻지 않는다. 그런데 화면은

- 웹: "브라우저 설정에서 위치를 허용해주세요"라는 한 줄을 보여줬고, 검색 지도에서는 이 문장이 말줄임으로 잘렸다. 어디서 바꾸는지 몰랐고, 설정에서 허용해도 버튼을 다시 눌러야 했다.
- 앱: 거절된 뒤 `현재 위치 표시`를 눌러도 권한 창 없이 같은 안내만 반복됐다. 설정으로 갈 방법이 없었다.

# Why

현재 위치는 "지금 여기 근처 맛집"을 찾는 시작점이다. 권한을 되살리는 길이 막혀 있으면 사용자는 지도를 손으로 옮겨야 한다. 다만 위치 없이도 검색·저장은 되므로, 안내가 지도를 가려서는 안 된다.

# Decision

- **막힘을 구분한다.** 웹은 위치 요청이 `PERMISSION_DENIED`로 끝나거나 Permissions API가 `denied`이면, 앱은 `canAskAgain=false`이면 "막힘"이다.
- **안내는 사용자가 요청했을 때만 크게 보여준다.** 화면을 열 때 자동으로 위치를 찾다가 막히면 기존 한 줄 안내와 `허용 방법` 버튼만 보여준다. `현재 위치 표시`를 눌렀는데 막혀 있으면 방법을 모두 펼친다(말줄임 없이, `다시 시도`·`닫기`). 저장한 맛집 화면의 작은 지도를 자동 안내가 가리던 문제를 이렇게 피했다.
- **허용으로 바뀌면 바로 위치를 찾는다.** 웹은 Permissions API의 `change` 이벤트, 앱은 설정에서 돌아올 때(`AppState` active) 권한을 다시 확인해 `막힘 → 허용`일 때만 자동으로 찾는다. 처음부터 허용된 상태에서 다시 찾지는 않는다(`permissionRestored`).
- **앱은 설정을 연다.** `설정에서 위치 허용` 버튼이 `Linking.openSettings()`로 이 앱의 설정 화면을 연다. 앱의 웹 렌더러는 브라우저 안내 문구를 쓴다.
- 문구와 판단은 `packages/registration`에 두고 웹·앱이 함께 쓴다.
- 검색 지도의 한 줄 안내는 오른쪽 확대·축소 버튼을 가리지 않게 64px을 비운다(좁은 화면에서 버튼이 아래로 내려온다).

# Implementation

| 위치 | 역할 |
|---|---|
| `packages/registration/src/location-permission.ts` | `LocationPermission`, 안내 문구, `permissionRestored`, `fromBrowserPermission` |
| `src/shared/ui/map/useLocationPermission.ts` | 웹 Permissions API 구독, 허용으로 바뀌면 콜백 |
| `src/shared/ui/map/SelectedPlaceMap.tsx` | 막힘 판단, `허용 방법`·권한 안내 패널, 수동/자동 요청 구분 |
| `src/app/globals.css` | `.location-help` |
| `apps/mobile/src/shared/useCurrentLocation.ts` | `blocked`, `openSettings`, 설정에서 돌아왔을 때 다시 확인 |
| `apps/mobile/src/shared/map/LocationBlockedNotice.tsx` | 앱 지도 위 권한 안내 |
| `apps/mobile/src/shared/map/useSearchMap.ts`, `usePreviewMap.ts`, `SearchMap.tsx`, `SearchMap.web.tsx`, `PlaceMapPreview.tsx` | 앱 지도에 연결 |

성능: Permissions API 구독 하나와 앱 상태 리스너 하나(막혔을 때만)가 늘었다. 위치 요청 횟수는 그대로다(허용으로 바뀔 때 한 번).

# Result

- 웹: 막혔을 때 브라우저에서 허용하는 방법을 보고, 허용하면 버튼 없이 현재 위치로 이동한다.
- 앱: 설정을 바로 열고, 허용하고 돌아오면 현재 위치를 찾는다.
- 테스트: `tests/unit/location-permission.test.ts`, `tests/product/default-location.spec.ts`("blocked location shows how to allow it…": 자동 막힘은 안내를 펼치지 않음 → 허용 방법 → 다시 시도 → 권한 변경 이벤트로 자동 위치)

# Retrospective

- 앱의 설정 열기와 복귀 후 자동 위치는 실기기에서 확인하지 못했다(Expo 웹 렌더러는 설정 화면이 없다).
- Safari는 Permissions API의 `change` 이벤트를 보내지 않을 수 있다. 그때는 `다시 시도`로 찾는다.
