# Expo 앱 작업 규칙

루트 `CLAUDE.md`의 규칙(FSD, feature 폴더, 승인, 문서화)을 그대로 따른다. 이 문서는 앱에만 해당하는 내용이다.

## Expo는 기억으로 쓰지 않는다

Expo는 SDK마다 breaking change가 있다. Expo, EAS, React Native API를 쓰기 전에:

1. `apps/mobile/package.json`에서 `expo`의 major 버전을 확인한다.
2. 그 버전의 문서를 본다: `https://docs.expo.dev/versions/v<major>.0.0/`
3. 그 밖의 내용은 `https://docs.expo.dev/llms.txt`에서 해당 문서를 찾아 따라간다.

## 명령

이 프로젝트는 npm을 쓴다. 의존성은 `apps/mobile/package-lock.json`으로 별도 관리한다.

```bash
npx expo install <package>  # 패키지 추가는 항상 이것으로: SDK와 호환되는 버전을 고른다
npm run mobile:start        # 루트에서 개발 서버 시작
npm run mobile:lint         # 루트에서 lint
npm run mobile:typecheck    # 루트에서 타입 검사
npm run mobile:doctor       # 의존성·설정 진단
```

작업을 끝내기 전에 lint와 typecheck를 실행한다.

## 구조

- 라우팅은 Expo Router를 쓴다. `src/app/`의 파일은 모두 화면이고 `_layout.tsx`가 navigator다. 화면이 아닌 코드는 `src/app/` 밖에 둔다.
- `Link`, `router`, `useLocalSearchParams`는 `expo-router`에서 가져온다.
- 웹과 공유하는 계약은 `packages/registration/`에 있다. 공통 코드를 바꾸면 앱 시작/export 전에 `scripts/sync-mobile-core.mjs`로 동기화된다.
- 기능 폴더 이름은 웹의 `src/features/`와 같은 기능이면 같은 이름을 쓴다.
- 계층 구성:
  - `app/` 화면 라우트
  - `widgets/` 화면 조합(`registration`, `catalog`)
  - `features/` 사용자 기능(`account-access`, `account-security`, `operator-access`). 각 기능은 `ui/`와 `index.ts`를 둔다.
  - `shared/` API 클라이언트, 세션 context(`session.ts`), 지도 프레임(`map/`), 현재 위치 hook, 공통 UI
- feature끼리 직접 import하지 않는다. 필요하면 `app/`이나 `widgets/`에서 props로 조합한다(예: `_layout.tsx`가 `AuthGate`에 복구 화면을 넘긴다).

## 네이티브 설정

- `ios/`, `android/`는 Continuous Native Generation으로 생성된다. 손으로 만들거나 고치지 않고 `app.json`과 config plugin으로 설정한다.
- Expo Go에는 기본 내장 네이티브 모듈만 있다. 네이티브 코드가 있는 라이브러리를 추가하면 development build가 필요하다.
- 서드파티 라이브러리보다 Expo 공식 모듈을 우선한다.

## 지도와 보안

- 앱 지도는 인증된 Maps JavaScript 프레임을 WebView로 표시한다. 별도 Apple Maps/Android Maps SDK 키를 쓰지 않는다.
- 프레임과는 메시지로 상태를 주고받고, 토큰이나 좌표를 URL에 넣지 않는다.
- 릴리스 API 주소는 HTTPS여야 한다. 서버 Places 키를 앱에 넣지 않는다.

## 빌드

EAS로 빌드, 서명, 제출, OTA 업데이트를 한다(`npx eas-cli@latest <command>`). 실제 빌드, 제출, 계정 연결은 승인이 필요하다. `npm run mobile:export`는 번들 생성일 뿐 IPA/APK나 실기기 검증이 아니다.
