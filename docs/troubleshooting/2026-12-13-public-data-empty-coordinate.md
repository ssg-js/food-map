# Problem

공공데이터 가게 항목의 좌표가 빈 문자열(`""`)이면 위도 0으로 바뀌어 유효한 좌표로 통과했다. 같은 건물 조회에서 좌표 없는 가게가 목록에 섞였다.

# Cause

`toPlace`가 `Number(store.lat)`로 바꿨다. JavaScript에서 `Number("")`는 0이다.

# Solution

`coordinate()`가 빈 문자열과 null을 NaN으로 바꾼 뒤 범위를 검사한다. 숫자 값은 그대로 쓴다.

# Verification

`tests/unit/public-data-store.test.ts`의 "가게 항목을 Place로 바꾸고 좌표가 없는 항목은 버린다", "같은 건물: 건물관리번호로 음식점만 조회한다"가 CI에서 이 문제를 잡았고, 수정 후 통과한다.

# Lessons Learned

외부 응답의 숫자 필드는 문자열·빈 값으로 올 수 있다. `Number()` 변환 전에 빈 값을 먼저 걸러야 한다.
