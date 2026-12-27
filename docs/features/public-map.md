# Problem

저장한 맛집이 계정마다 갇혀 있어, 다른 사람의 평가를 볼 수도 입맛이 맞는 사람을 따라갈 수도 없었다.

# Why

혼자 쓰는 지도는 내가 이미 아는 가게만 보여준다. 사람들의 저장·별점·키워드를 모으면 처음 가는 동네에서도 고를 수 있고, 팔로워 수는 기록을 남긴 사람에게 보상이 된다.

# Decision

결정의 배경과 선택지는 `docs/adr/2026-12-27-public-map.md`에 있다.

- **닉네임**: 한글·영문·숫자·밑줄 2~12자. 대소문자만 다르면 같은 것으로 본다. 운영자로 보이는 이름과 내 로그인 아이디는 막는다. 리뷰를 쓰려면 필요하고, 읽기와 팔로우에는 필요 없다.
- **리뷰·별점**: 별점 1~5(필수), 글 500자(선택). 가게마다 한 사람 하나이고 다시 쓰면 고쳐진다. 적재되지 않은 가게 번호는 공공데이터로 확인한 뒤에만 받는다.
- **키워드**: 공개한 사람들의 카테고리 이름(음식 종류·대표 메뉴·방문 목적)을 "이름 + 사람 수"로 모은다. 분류 전은 뺀다.
- **공개 스위치**: 기본은 켜짐. 끄면 프로필·팔로잉 지도·저장 수·키워드에서 바로 빠진다. 이미 쓴 리뷰는 남는다(직접 지울 수 있음).
- **팔로우**: 프로필에서 누른다. 지도의 "팔로잉" 칩을 켜면 지금 지도 범위에서 팔로우한 사람들이 저장한 가게가 나오고, 같은 가게는 하나로 묶는다. 검색 결과·내 맛집·팔로잉은 한 번에 하나만 보인다.
- **운영자 삭제**: 운영자는 등록된 기기(패스키)로 확인한 뒤 남의 리뷰를 내릴 수 있다.

# Implementation

- 공용 계약: `packages/registration/src/community.ts`(닉네임 규칙, 타입, query key, API 함수)
- 서버: `src/shared/lib/community.ts`(조회·집계·변경), `src/shared/lib/community-route.ts`(로그인·출처·입력 확인)
- API
  - `src/app/api/profile/route.ts` 내 프로필
  - `src/app/api/places/social/route.ts` 가게 여러 곳의 별점·저장 수·키워드
  - `src/app/api/places/[id]/reviews/route.ts`, `src/app/api/reviews/[id]/route.ts` 리뷰
  - `src/app/api/users/[nickname]/route.ts`와 그 아래 `restaurants`, `follow`
  - `src/app/api/following/restaurants/route.ts` 팔로잉 지도
- 웹 기능: `src/features/place-reviews/`, `src/features/followed-places/`, `src/features/user-profile/`
- 화면: `src/app/profile/`, `src/app/users/[nickname]/`, 조합은 `src/widgets/registration/ui/RegistrationWorkspace.tsx`
- DB: `Review`, `Follow`, `User.nickname·nicknameKey·publicSaves`(마이그레이션 `20261227000000_public_map`)

# Result

- 검색 결과에 별점·저장한 사람 수·키워드가 붙고, 장소 카드에서 리뷰를 읽고 쓴다.
- 성능: 목록의 별점·키워드는 가게 수와 상관없이 요청 1번(쿼리 3번)이고, 팔로잉은 칩을 켰을 때만 최대 100곳을 부른다. 새 의존성은 없다.
- 테스트: `tests/unit/community.test.ts`, `tests/product/public-map.spec.ts`

# Retrospective

- 비로그인 둘러보기(현재 위치 주변만)는 요청 제한을 설계한 뒤 연다.
- 취향이 비슷한 사람 추천과 사용자 신고 접수는 아직 없다.
- Expo 앱에는 아직 이 화면이 없다. API와 규칙은 공용이라 화면만 만들면 된다.
