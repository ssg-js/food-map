# Problem

`npm run test:mobile-ui`를 실행하면 10건 중 4건이 main에서도 실패했다(Pixel 7·iPad Mini 각 2건).

- `tests/mobile-ui/frontend-session.spec.ts:29`: `/saved` 화면에서 `1. 모의 파스타 성수점` 같은 지도 장소 버튼을 30초 안에 찾지 못했다.
- `tests/mobile-ui/registration.spec.ts:2`: 30초 시간 초과.

CI는 단위 테스트까지만 돌리므로 이 실패는 CI에 보이지 않았다.

# Cause

테스트도 앱도 문제가 아니었다. **테스트가 예전 앱 번들을 띄우고 있었다.**

- 3200 포트 서버(`scripts/mobile-qa-server.mjs`)는 `apps/mobile/dist-web`의 정적 파일을 그대로 내보낸다.
- `dist-web`은 `npm run mobile:qa:export`로만 만들어지고, 러너(`scripts/mobile-test-run.mjs`)는 Next 서버만 새로 빌드하고 앱 번들은 다시 만들지 않았다.
- 문서도 두 명령을 따로 실행하라고 안내해서, export를 잊으면 한 달 전(2026-11-18) 번들로 테스트가 돌았다. 그 사이 저장 화면의 지도 장소 목록과 등록 화면이 바뀌어 새 테스트가 예전 화면에서 요소를 찾지 못했다.

확인: 같은 코드에서 예전 `dist-web`으로 실행하면 4건 실패, `mobile:qa:export`로 다시 만든 뒤에는 10건 모두 통과했다.

# Solution

`scripts/mobile-test-run.mjs`가 테스트 전에 `sync-mobile-core.mjs`(공통 계약 동기화)와 `mobile-qa-export.mjs`(웹 번들 export)를 먼저 실행한다. 이제 `npm run test:mobile-ui` 하나로 항상 현재 소스를 테스트한다. `README.md`, `docs/testing/README.md`, `docs/deployment/README.md`의 실행 안내에서 별도 export 단계를 뺐다.

export가 실행마다 수십 초 늘지만, 잘못된 결과(예전 화면으로 실패하거나 통과)를 막는 쪽이 낫다고 판단했다.

# Verification

- 예전 번들: 4 failed, 6 passed
- 수정한 러너로 `npm run test:mobile-ui`: 10 passed
- `npm run mobile:lint`, `npm run mobile:typecheck` 통과

# Lessons Learned

- 빌드 산출물을 쓰는 테스트는 러너가 직접 산출물을 만들게 한다. "먼저 이 명령을 실행하세요"라는 문서 안내는 쉽게 빠진다.
- UI 테스트가 갑자기 여러 건 실패하면 테스트와 앱을 고치기 전에 테스트 대상이 현재 소스인지부터 확인한다.
