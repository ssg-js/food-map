# Problem

서비스 화면마다 아이디·계정 보안·이용 안내·로그아웃이 든 계정 카드가 본문 맨 위에 큰 블록으로 놓였다. 지도 화면에서는 지도 영역을 줄였고, 좁은 화면에서는 줄바꿈이 깨졌다.

# Why

계정 동작은 자주 쓰지 않는다. 본문이 아니라 머리글 한쪽에 두고, 필요할 때 펼치는 편이 화면을 덜 차지한다.

# Decision

- 머리글 오른쪽에 계정 버튼(이니셜 원 + 아이디)을 두고, 누르면 메뉴가 펼쳐진다. 좁은 화면은 이니셜 원만 보인다.
- 메뉴: 아이디와 "내 계정의 맛집만 표시돼요." 안내, 계정 보안·비밀번호 변경, 이용·데이터 안내, 로그아웃.
- 바깥을 누르거나 Esc를 누르면 닫힌다. 메뉴 안 링크를 누르면 이동과 함께 닫힌다.
- 관리자 계정의 서비스/관리자 전환 토글은 좁은 화면에서 이 메뉴 맨 위에 들어간다(`docs/features/admin-entry.md`).
- 아이디는 서버가 세션에서 읽어 넘긴다. 메뉴를 그리려고 세션 API를 따로 부르지 않는다.

# Implementation

| 위치 | 내용 |
|---|---|
| `src/features/account-menu/` | 계정 버튼과 펼침 메뉴, 로그아웃 |
| `src/widgets/service-header/` | 서비스 화면 머리글 오른쪽 조합 |
| `src/widgets/admin/ui/AdminShell.tsx` | 관리자 화면 머리글에도 같은 메뉴 |
| `src/app/globals.css` (머리글·계정 메뉴 구역) | 모양과 펼침 움직임 |

앱은 계정 메뉴가 화면 아래쪽 계정 영역에 있어 그대로 둔다(`apps/mobile/src/features/operator-access/`).

# Result

- 서비스 화면 본문에서 계정 카드가 빠져, 지도와 목록이 화면을 더 넓게 쓴다.
- 테스트: `tests/product/frontend-readiness.spec.ts`(계정 메뉴를 열어 로그아웃), `admin-entry.spec.ts`, `account-signup.spec.ts`.

# Retrospective

- 메뉴는 간단한 펼침 영역이다. 화살표 키 이동 같은 메뉴 위젯 동작은 넣지 않았고, Tab 순서로 접근한다.
