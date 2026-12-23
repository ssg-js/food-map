# Problem

지도를 옮긴 뒤 '현 지도에서 검색'을 누르면, 버튼이 옆으로 밀리거나 지도 너비만큼 늘어났다가 결과가 오면 사라졌다. 특히 휴대폰에서 눈에 띄었다.

# Cause

버튼 자체에 가운데 정렬(`position: absolute; left: 50%; transform: translateX(-50%)`)을 걸어 두었는데, 공통 버튼 효과 두 가지가 이 값을 덮어썼다.

1. 누르는 순간 효과(`[data-pressed]`, `.button:active`)가 `transform: scale(...)`을 줘서 `translateX(-50%)`가 사라졌다. 그래서 버튼이 오른쪽으로 반 폭만큼 밀렸다.
2. 응답을 기다리는 동안 표시(`button[data-busy]`)가 `position: relative`를 줬다. 선택자 우선순위가 더 높아 `position: absolute`가 풀렸고, 버튼이 지도 칸 안에서 일반 블록처럼 놓여 늘어나 보였다.
3. 글자도 '검색 중…'으로 바뀌어 폭이 달라졌다.

# Solution

- 가운데 정렬을 감싸는 줄(`.search-this-map-row`: 좌우 끝까지 펼친 `flex` 줄, `pointer-events: none`)에 맡기고, 버튼에는 위치·`transform`을 두지 않았다. 이제 누름·기다림 효과가 무엇을 바꿔도 자리가 흔들리지 않는다.
- 글자는 '현 지도에서 검색'으로 고정하고, 기다림은 누름 피드백의 스피너와 `aria-busy`로 보여준다.
- 나타날 때 0.18초 흐리게 들어오게 했다. 결과가 오면 사라지는 것은 그대로다(지금 보는 지도에서 이미 찾았으므로).

# Verification

- `tests/product/viewport-search.spec.ts`의 'search-here button keeps its size and place…': 누른 채·응답 대기 중에 버튼 폭이 지도의 60% 미만이고 가운데(오차 4px)에 있는지, 폭이 그대로인지 확인한다. 데스크톱·모바일 모두.
- 미리보기(375px)에서 `data-pressed`·`data-busy`를 붙인 상태로 버튼이 가운데 폭 125px에 머무는 것을 확인했다.

# Lessons Learned

- 공통 효과(누름·기다림)가 `transform`이나 `position`을 쓰면, 그 속성으로 자리를 잡는 요소와 부딪친다. 자리는 감싸는 요소가 잡고, 효과는 안쪽 요소에 주는 식으로 역할을 나눈다.
- 같은 날 고친 `2026-12-23-search-here-button-stretched.md`(위치 버튼용 `bottom !important` 충돌)와 같은 종류의 문제다. 지도 위에 떠 있는 버튼은 감싸는 줄로 자리를 잡는 방식으로 맞춘다.
