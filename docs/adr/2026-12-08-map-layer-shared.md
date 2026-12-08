# Context

지도 코드가 계층 규칙을 거슬렀다.

- `features/map`의 `GooglePointMap`이 상위 계층인 `widgets/map`의 SDK provider를 import했다.
- `features/saved-restaurants`가 다른 feature인 `features/map`의 `SelectedPlaceMap`을 import했다.
- `widgets/map`의 대부분(`MapContainer`, `MapProvider`, context, stub provider)과 `features/map`의 `MapView` 계열, `shared/store/map-store`는 MVP 1 이후 어디에서도 쓰이지 않았다.

# Options

1. `widgets/map`을 유지하고 import 방향만 예외로 둔다. 변경은 적지만 규칙과 실제 구조가 계속 어긋난다.
2. 지도 SDK 추상화와 지도 표시 컴포넌트를 `shared`로 내리고, 앱용 지도 프레임만 feature로 남긴다.

# Decision

2번을 택한다.

| 위치 | 내용 |
|---|---|
| `shared/lib/map/` | Google Maps 로더, `GoogleMapProvider`, `IMapProvider` 인터페이스, 마커·좌표 타입 |
| `shared/ui/map/` | `GooglePointMap`, `MockPointMap`, `SelectedPlaceMap`. props로만 데이터를 받는 표시 컴포넌트 |
| `features/map-frame/` | 앱 WebView와 iframe용 프레임 `MapPreviewFrame`, `SearchMapBridge` (`/map-preview`, `/map-search`) |

`IMapProvider` 인터페이스는 지도 SDK 교체 가능성을 위해 유지한다(2026-06-20 ADR). 쓰이지 않던 stub provider와 provider 생성 함수, React context, `MapView` 계열, `map-store`, `AdminLogin`은 삭제했다.

# Consequences

- `widgets/map` 폴더가 사라지고 feature 사이 직접 import가 없어졌다.
- `zustand`를 쓰는 코드가 없어졌다. 의존성은 클라이언트 상태 관리 기준(CLAUDE.md)에 따라 남겨 두고, 필요할 때 다시 쓴다.
- `docs/features/map-exploration.md` 등 이전 기능 문서의 경로는 작성 당시 기록이며 현재 경로는 이 ADR을 따른다.

# Follow-up · 앱 폴더 정리

`apps/mobile/src`도 같은 원칙으로 정리했다.

| 이전 | 이후 |
|---|---|
| `features/auth/AuthGate.tsx` | `features/account-access/` (세션 context는 `shared/session.ts`로 분리) |
| `features/auth/AccountTools.tsx` | `features/account-security/` |
| `features/catalog/OperatorAccess.tsx` | `features/operator-access/` |
| `features/catalog/CatalogScreen.tsx` | `widgets/catalog/` (저장 목록과 카테고리 두 화면을 조합) |
| `features/catalog/api.ts`, `features/legal/ServicePolicyLinks.tsx`, `features/location/useCurrentLocation.ts` | `shared/` |
| `widgets/map/` | `shared/map/` (등록·목록 두 widget이 함께 사용) |

`AuthGate`가 `AccountTools`를 직접 import하던 것은 `renderRecovery` prop으로 바꾸고 `app/_layout.tsx`에서 주입한다. 동작은 같다.

남은 일: `widgets/catalog/CatalogScreen.tsx`(562줄)는 `mode`로 저장 목록과 카테고리 관리를 함께 처리한다. 웹처럼 `saved-restaurants`, `category-management` feature로 나누는 작업은 화면 로직 분리가 필요해 별도로 진행한다.
