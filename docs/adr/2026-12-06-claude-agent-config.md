# Context

이 프로젝트는 ChatGPT(Codex)와 Cursor로 개발되었고, 에이전트 규칙이 `AGENTS.md`, `apps/mobile/AGENTS.md`, `.cursor/rules/*.mdc`에 흩어져 있었다. `CLAUDE.md`는 `@AGENTS.md` 한 줄로 그 내용을 불러오기만 했다. 앞으로는 Claude로 개발하기로 했다.

기존 규칙에는 다음 문제가 있었다.

- 기술 스택 목록처럼 `package.json`에서 바로 읽을 수 있는 정보가 중복되어, 코드와 어긋날 수 있었다.
- Cursor 전용 규칙(명령어 옵션 주석 스타일, 작업 프롬프트 호출)은 Claude가 읽지 않는다.
- 현재 요구사항(개인 서비스 명세)과 이력 문서(MVP 로드맵)의 구분이 규칙 파일에 드러나지 않았다.
- `src/features/`에 빈 폴더와 여러 기능을 묶은 폴더(`catalog`)가 있어, 폴더만으로 기능의 코드 위치를 알기 어려웠다.

# Options

1. `CLAUDE.md`가 `AGENTS.md`를 계속 import한다. 도구 간 호환은 유지되지만 Cursor 규칙이 빠지고 중복 정보가 남는다.
2. 규칙을 `CLAUDE.md`로 합치고 Codex/Cursor 설정 파일을 제거한다. 한 곳에서 관리할 수 있다.

# Decision

2번을 택한다.

- 루트 `CLAUDE.md`와 `apps/mobile/CLAUDE.md`가 유일한 에이전트 규칙이다.
- 버전과 설정 정보는 적지 않고, 코드의 어느 파일에서 읽을지만 안내한다.
- 코드에 없는 맥락(현재 기준 문서, 이력 문서 구분, 승인·검증·디자인 절차)만 남긴다.
- 명령어 옵션 주석 스타일은 제거한다. 작업 프롬프트 호출과 디자인 폴더 절차는 `CLAUDE.md`로 옮긴다.
- feature 폴더 규칙을 추가한다: 한 폴더에 한 기능, 기능 문서와 같은 이름, 고정된 내부 구조, `index.ts` 공개 API, 빈 폴더 금지, 기능 문서에 코드 위치 기재.

# Consequences

- 삭제: `AGENTS.md`, `apps/mobile/AGENTS.md`, `.cursor/rules/output-style.mdc`, `.cursor/rules/work-prompt.mdc`.
- Codex나 Cursor로 다시 작업하면 규칙을 읽지 못한다. 필요하면 `AGENTS.md`에서 `CLAUDE.md`를 가리키게 하면 된다.
- 기존 `src/features/`는 아직 새 규칙과 맞지 않는다(빈 폴더 `favorite-restaurant`, `filter-restaurant`, `search-restaurant`, 여러 기능이 섞인 `catalog`, 루트에 파일이 흩어진 `auth`, `components/` 세그먼트 이름). 기능 단위로 승인받아 순차 정리한다.

# Follow-up · 2026-12-06 웹 feature 폴더 1차 정리

브랜치 `feature/refactor-feature-folders`. 파일 이동과 import 경로만 바꿨고 컴포넌트 동작은 바꾸지 않았다.

| 이전 | 이후 |
|---|---|
| `features/auth/AccountForm.tsx` | `features/account-access/` |
| `features/auth/AccountSecurityForm.tsx` | `features/account-security/` |
| `features/auth/SessionGuard.tsx` | `features/session-guard/` |
| `features/auth/model/session-change.ts` | `shared/lib/session-change.ts` (세 곳에서 사용) |
| `features/catalog/components/SavedRestaurants.tsx` | `features/saved-restaurants/` |
| `features/catalog/components/CategoryManager.tsx` | `features/category-management/` |
| `features/catalog/components/OperatorAccess.tsx`, `features/admin/components/AdminLogin.tsx` | `features/operator-access/` |
| `features/catalog/components/{CatalogShell,ConfirmDialog}.tsx` | `shared/ui/` (두 기능이 공유) |
| `features/legal/components/ServicePolicy.tsx` | `features/service-policy/`, 링크 컴포넌트는 `shared/ui/ServicePolicyLinks.tsx` |
| `features/{map,place-registration,pwa}/components/` | 각 기능의 `ui/` |
| 빈 폴더 `features/{favorite,filter,search}-restaurant`, `widgets/{restaurant-detail,restaurant-list}` | 삭제 |

모든 기능에 `index.ts`를 두고, 외부 import를 `@/features/{feature-name}`로 바꿨다. 이로써 feature 사이의 직접 import는 `saved-restaurants → map` 하나만 남았다.

남은 정리(별도 승인):

- **지도 계층**: `features/map`이 `widgets/map`(지도 SDK provider 추상화)을 import한다. 상위 계층 import이므로, SDK 추상화를 `shared/`로, 지도 표시 컴포넌트를 공유 위치로 옮기는 구조 변경이 필요하다. 그러면 `saved-restaurants → map` 의존도 해소된다.
- **사용되지 않는 코드**: `features/map/ui/MapView.tsx`와 이것만 쓰는 `useContainerSize`, `useCurrentLocation`, `MapCurrentLocationButton`, `UserLocationMarker`, `lib/project-coordinate.ts`, `widgets/map`의 `MapContainer`/`MapProvider`, 그리고 `operator-access/ui/AdminLogin.tsx`는 어디에서도 import되지 않는다. 삭제는 승인 후 진행한다.
- **앱**: `apps/mobile/src/features/{auth,catalog,legal,location}`도 웹과 같은 이름으로 맞춘다.
- `SavedRestaurants.tsx`(451줄)는 필터, 목록, 수정, 삭제, 지도를 한 파일에 담고 있어 내부 분리가 필요하다.
