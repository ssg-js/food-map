# 맛집지도 · Claude 작업 규칙

## 이 프로젝트

맛집을 저장하고 별점·리뷰를 남기며, 입맛이 맞는 사람을 팔로우해 함께 찾는 공공 맛집 지도 서비스다. Next.js 웹/PWA(`src/`), Expo 앱(`apps/mobile/`), 웹과 앱이 함께 쓰는 API 계약(`packages/registration/`)으로 이루어진다.

CRUD 연습 프로젝트가 아니다. 제품적 사고, 프론트엔드 아키텍처, 상태 관리, 성능, 확장성, 유지보수성을 보여주는 실서비스 수준을 목표로 한다. 기능 구현보다 사용자 문제 해결을 우선한다.

## 기준 문서 (코드에 없는 맥락)

작업 전에 관련 문서를 먼저 확인하고, 이미 내린 결정을 다시 만들지 않는다.

| 무엇 | 어디 |
|---|---|
| 현재 요구사항과 완료 기준 | `docs/product/personal-service-spec-v1.md` §17, 해당 기능 문서와 테스트 |
| 최신 상태와 남은 작업 | `docs/audits/2026-11-17-*.md`, `docs/00_project-management/` 중 날짜가 가장 최근인 인수인계 |
| 배포·마이그레이션·키·복원 절차 | `docs/deployment/README.md` |
| 기능별 결정과 구현 | `docs/features/` |
| 아키텍처 결정 | `docs/adr/` |
| 이전에 해결한 버그 | `docs/troubleshooting/` |
| mock 전략 | `docs/testing/mock-strategy.md` |
| 디자인 기준 | `디자인/디자인기준.md`, `디자인/README.md` |

- `docs/00_project-management/mvp-roadmap.md`(MVP 1~)와 과거 공용 목록 문서는 **이력**이다. 현재 동작의 기준은 개인 서비스 명세와 최신 감사·인수인계다.
- `tests/e2e`의 공용 목록 계약도 이력이다. `test:e2e`는 개인 서비스 제품 테스트로 연결되어 있다.
- `디자인/보관/초기-v1/`은 참고 자료다. 그 안의 `이전-AGENTS.md`는 현재 프로젝트 규칙이 아니다.

## 버전과 설정은 코드에서 읽는다

이 문서에는 라이브러리 목록이나 버전을 적지 않는다. 필요할 때 아래 파일을 직접 확인한다.

- 웹/API: `package.json`, `.nvmrc`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `prisma/schema.prisma`, `prisma.config.ts`
- 앱: `apps/mobile/package.json`, `apps/mobile/app.json`, `apps/mobile/app.config.ts`
- 환경 변수 목록: `env.example`, `apps/mobile/env.example`
- 실행·검증 명령: `package.json`의 `scripts`, `README.md`

Next.js와 Expo는 학습 데이터보다 최신 버전이다. 기억으로 코드를 쓰지 않는다.

- Next.js: `node_modules/next/dist/docs/`에서 관련 문서를 먼저 읽는다. deprecated API를 피하고, Server Component를 기본으로 하며 Client Component는 상호작용이 필요할 때만 쓴다.
- Expo: `apps/mobile/CLAUDE.md`를 따른다.

## 아키텍처: Feature-Sliced Design

```
src/
  app/       라우팅, provider, Route Handler
  widgets/   페이지 조합
  features/  사용자 기능(행동)
  entities/  비즈니스 모델
  shared/    재사용 인프라
```

- UI 컴포넌트 안에 비즈니스 로직을 두지 않는다.
- import는 위에서 아래로만 한다(`app → widgets → features → entities → shared`). 같은 계층의 다른 slice를 직접 import하지 않는다.
- 아키텍처 변경은 설명과 승인 없이 하지 않는다.

### feature 폴더 규칙

**폴더 이름만 보고 어떤 기능의 코드가 어디 있는지 알 수 있어야 한다.** 새 코드는 반드시 이 규칙을 따르고, 기존 코드를 수정할 때도 이 방향으로 맞춘다.

1. **한 폴더에는 한 기능만 둔다.** `src/features/{feature-name}/`은 사용자가 쓰는 기능 하나를 나타낸다(예: `place-registration`, `saved-restaurants`, `category-management`, `account-security`). 성격이 다른 기능을 `catalog`, `common` 같은 넓은 이름으로 묶지 않는다. 여러 기능이 함께 쓰는 UI나 유틸은 `shared/`로 옮긴다.
2. **이름은 무슨 기능인지 드러나는 kebab-case로 짓는다.** 새 기능 문서는 같은 이름(`docs/features/{feature-name}.md`)을 쓴다. 웹과 앱(`apps/mobile/src/features/`)에 같은 기능이 있으면 이름도 같게 한다.
3. **내부 구조를 통일한다.** 필요한 것만 만든다.
   - `ui/` 컴포넌트
   - `model/` 상태, 타입, query key, 순수 로직
   - `api/` 서버 요청 함수
   - `hooks/` React hook
   - `lib/` 기능 전용 유틸
   - `index.ts` 외부에 공개하는 API

   폴더 루트에 구현 파일을 흩어 두지 않는다.
4. **다른 계층은 `index.ts`로만 가져다 쓴다.** 내부 파일 경로를 직접 import하지 않는다(`@/features/saved-restaurants` ○, `@/features/saved-restaurants/ui/SavedRestaurants` ×). `index.ts` 첫 줄에는 이 기능이 무엇인지와 관련 문서 경로를 한 줄 주석으로 적는다.
5. **빈 폴더를 만들지 않는다.** 구현이 생길 때 폴더를 만들고, 기능이 사라지면 폴더도 지우고 결과 보고에 적는다.
6. **기능 문서에 코드 위치를 적는다.** `docs/features/{feature-name}.md`의 `# Implementation`에 이 기능을 구성하는 폴더와 API 경로(`src/features/…`, `src/app/api/…`, `apps/mobile/src/features/…`)를 나열한다.
7. **기존 구조를 이 규칙으로 옮기는 리팩터링은 범위를 제안하고 승인받은 뒤에 진행한다.** 한 번에 하나의 기능씩 옮긴다.

## 상태 관리

- 서버 상태는 TanStack Query, 클라이언트 상태는 Zustand로 관리한다.
- 서버 상태를 Zustand에 복제하지 않는다.
- 저장된 상태보다 파생 상태를 우선하고, 불필요한 `useEffect`를 피한다.

## 작업 흐름

1. 요구와 범위를 확인한다. 작업 전에 범위, 결과물, 예상 시간과 변수를 안내한다. 사용자가 해당 작업의 실행을 요청하면 그 범위 안에서는 승인된 것으로 본다. 읽기 전용 조사는 바로 해도 된다.
2. 기존 구조와 문서(ADR, 기능 문서, 트러블슈팅)를 먼저 확인한다.
3. 구현 전에 문제 → 이유 → 선택지 비교 → 결정을 먼저 설명한다. 바로 코드부터 만들지 않는다.
4. 작은 기능 단위로 구현한다. 합의된 범위를 넘는 기능을 추가하지 않는다. 큰 구조 변경이나 리팩터링은 분석을 먼저 제안한다.
5. 승인된 범위 안의 세부 사항은 합리적으로 정해 검증까지 진행한다. 범위가 크게 바뀌거나 추가 비용, 계정 연결이 필요하면 확인한다.
6. 끝나면 변경된 파일 트리, 각 파일을 바꾼 이유, 데이터 흐름, 문서 변경, 커밋 메시지, 검증 결과를 정리한다.

사용자가 `작업 프롬프트`라고만 입력하면 루트 `작업 프롬프트.md`의 양식을 한국어 코드 블록으로 보여준다. 호출만으로 구현하지 않는다.

## 승인 규칙

**작업 단위로 한 번 승인받는다.** 사용자가 작업을 요청하거나 제안을 승인하면, 그 범위 안에서는 확인 없이 먼저 실행하고 끝난 뒤 보고한다.

**확인 없이 진행하고 결과 보고에 적는 것**(요청한 작업 범위 안일 때)

- 브랜치 생성, 커밋, feature 브랜치 push, PR 생성
- PR의 CI가 통과하면 main 병합과 로컬 main 동기화. CI가 실패하면 병합하지 않고 고친다. 고칠 수 없으면 원인을 보고하고 멈춘다.
- 파일 삭제, 패키지 추가·제거, 웹 문서·공식 문서 조회
- 로컬 DB의 스키마 변경과 마이그레이션, 로컬 테스트 데이터 정리
- 작업에 필요한 범위의 리팩터링과 라이브러리 사용 방식 변경

결과 보고 끝에 **"확인 없이 진행한 항목"** 을 따로 적어 무엇을 왜 했는지 알린다.

**먼저 묻고 답을 기다리는 것**

- 실제 배포, 운영 DB 접속·변경, 운영 데이터 삭제
- 유료 API·유료 플랜 연결, 새 외부 서비스·인프라 도입, 계정 연결
- 비밀값(`.env`, 키) 생성·변경·노출이 필요한 일
- `git push --force`, main 직접 커밋처럼 되돌리기 어려운 Git 작업
- 요청 범위를 벗어난 변경, 아키텍처의 큰 방향 전환

물을 때는 문제, 제안, 영향받는 파일, 예상 영향, 위험, 검증 계획을 함께 제시한다.

`.claude/settings.json`의 `deny` 규칙(`.env` 읽기, 강제 push, 운영 마이그레이션 적용, DB 초기화)은 권한 모드와 관계없이 막힌다. 개인 설정은 `.claude/settings.local.json`에 둔다(커밋하지 않음).

## Git

- GitHub Flow를 쓴다. `main`은 항상 배포 가능한 상태로 두고, 개발은 `feature/*` 브랜치에서 한다. main에 직접 커밋하지 않는다.
- PR은 작은 작업 단위로 올린다. 여러 작업을 한 브랜치에 쌓아 두지 않는다. 한 작업 안의 단계는 커밋으로 나눈다.
- 흐름: 브랜치 생성 → 구현 → 문서 갱신 → 검증 → 커밋 → push·PR(`gh`) → CI 통과 → 병합 → 로컬 main 동기화(`git checkout main && git pull --ff-only`, 병합된 로컬 브랜치 삭제) → 결과 보고.
- main은 CI 통과가 병합 조건이고, 병합된 브랜치는 GitHub가 자동으로 지운다.
- 커밋 형식: `feat|fix|refactor|docs|test|chore(scope): description`
- 서비스 버전은 루트 `package.json`에서 관리한다(1.0.0부터, 유의적 버전: 큰 변화.기능 추가.수정). 버전을 올리면 `README.md`의 "업데이트 사항" 맨 위에 같은 버전과 바뀐 점을 적는다.
- 결과 보고에는 PR 번호, 변경 요약, 수정 파일, 영향, CI 결과를 담는다.

## 검증

커밋 전에 아래를 실행하고, 실패하면 커밋하지 않고 고친다. 고칠 수 없으면 오류를 보고한다. CI(`.github/workflows/ci.yml`)는 단위 테스트까지만 돌리므로, 통합·제품 테스트는 로컬에서 직접 실행한다.

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

앱을 건드렸다면 `npm run mobile:lint`, `npm run mobile:typecheck`도 실행한다. 인증, 소유권, 한도, DB 쿼리 관련 변경은 `npm run test:integration`, `npm run test:product`로 확인한다. 스키마를 바꿨다면 `npm run db:generate && npm run db:migrate:local`을 먼저 실행한다.

- 테스트 종류·실행 방법·기능별 테스트 위치는 `docs/testing/README.md`를 따른다. 새 기능은 단위 테스트(CI)와, 화면이 바뀌면 제품 테스트를 함께 작성하고 그 표에 추가한다.
- 통합/제품 테스트는 로컬의 분리된 DB 스키마로만 한다. 운영 DB로 테스트하지 않는다.
- 외부 API(공공데이터 상가정보, 네이버 지도)만 mock으로 대체한다. 기본 모드는 mock이고, 키 없이도 개발과 테스트가 가능하다.
- 제품/앱 테스트 러너는 고정 포트를 쓰므로 동시에 여러 개를 실행하지 않는다.

## 보안과 데이터

- `.env`는 읽거나 출력하거나 커밋하지 않는다. 필요한 변수는 `env.example`로 파악한다.
- 개인 데이터 API는 로그인 세션과 ownerId 조건으로 보호한다. 다른 사람에게 보이는 값은 `src/shared/lib/community.ts`에서만 만들고, 공개를 끈 저장 목록은 관리자도 볼 수 없다. 로그인 아이디와 내부 계정 id는 다른 사용자에게 보내지 않는다.
- 가게는 공공데이터 상가업소번호와 저장 시점의 가게 정보(공공데이터 스냅샷), 사용자 분류를 저장한다. 이전 Google Place ID 행은 읽기 전용 이력으로 둔다.
- `NEXT_PUBLIC_*`에 서버 비밀을 넣지 않는다. 공공데이터 서비스 키를 앱이나 브라우저에 복사하지 않는다.

## 성능

새 기능마다 불필요한 렌더, API 요청 빈도, 번들 크기, 지도 마커 렌더 비용, lazy loading과 code splitting을 고려하고 영향을 설명한다. 큰 성능 결정은 ADR로 남긴다.

## 코드 품질

strict TypeScript를 쓰고 `any`를 피한다. 영리한 코드보다 읽기 쉬운 코드를 쓴다. 매직 넘버를 피하고 의미 있는 이름을 쓴다. 중복보다 조합을 택한다.

## 문서화

문서는 코드와 항상 함께 갱신한다.

- 기능을 만들면 `docs/features/{feature-name}.md`를 쓴다. 목차는 `# Problem`, `# Why`, `# Decision`, `# Implementation`(코드 위치 포함), `# Result`, `# Retrospective`.
- 버그를 고치면 `docs/troubleshooting/YYYY-MM-DD-{issue-name}.md`를 쓴다. 목차는 `# Problem`, `# Cause`, `# Solution`, `# Verification`, `# Lessons Learned`.
- 중요한 아키텍처 결정은 `docs/adr/YYYY-MM-DD-{decision}.md`로 남긴다. 목차는 `# Context`, `# Options`, `# Decision`, `# Consequences`.

## 디자인

- 작업 중인 시안은 `디자인/수정중/{웹,앱}/{페이지명}/`에서 관리한다. 사용자가 확정한 것만 `디자인/확정/{웹,앱}/`에 반영한다.
- 메인 화면을 먼저 검토한 뒤 공통 컴포넌트를 다른 페이지에 재사용한다.
