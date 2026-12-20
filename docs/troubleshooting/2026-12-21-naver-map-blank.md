# Problem

live 모드로 전환한 운영(`https://flavor-storage-map.vercel.app`)에서 지도 영역이 비어 있었다. 인증 실패나 불러오기 실패 문구도 뜨지 않았다. 네이버 콘솔의 Web 서비스 URL에는 운영 주소가 등록돼 있었다.

# Cause

`NaverMapProvider.initialize`가 지도를 만들 때 `minZoom: options.minZoom`, `maxZoom: options.maxZoom`을 항상 넘겼다. 호출하는 쪽은 이 값을 정하지 않아 `undefined`가 들어갔다.

네이버 지도 JavaScript API v3는 키가 있으면 값이 `undefined`여도 그 값을 쓴다. 그 결과 확대 수준이 `null`이 되고 중심이 서해(37.57, 126.98 → 38.62, 124.27)로 틀어져 타일이 1장만 그려졌다. 지도 객체는 정상으로 만들어지고 인증도 통과하므로 `ready` 상태가 되어 오류 문구가 뜨지 않았다.

mock 모드와 제품 테스트는 모의 지도를 쓰기 때문에 이 경로를 실행하지 않았다.

# Solution

`minZoom`, `maxZoom`은 값이 있을 때만 옵션 객체에 넣는다(`src/shared/lib/map/naver-map-provider.ts`).

# Verification

- 운영 주소에서 네이버 지도 스크립트를 직접 불러와 두 옵션을 비교했다. 기본 옵션은 확대 16·타일 16장이었고, `minZoom/maxZoom: undefined`를 넣으면 확대 `null`·타일 1장이었다.
- 같은 페이지에서 키 인증(`navermap_authFailure` 미발생)과 지도 크기 변화 대응도 정상임을 확인했다.
- 단위 테스트 `tests/unit/map-lifecycle.test.ts`에 "정하지 않은 확대 한계는 옵션 키 자체를 넘기지 않는다"를 추가했다.

# Lessons Learned

- 외부 지도 SDK에는 값이 없는 옵션을 `undefined`로 넘기지 말고 키를 빼서 넘긴다. "키가 있음"과 "값이 없음"을 다르게 다루는 라이브러리가 있다.
- live 전용 코드 경로는 mock 테스트로 검증되지 않는다. live 전환 직후에는 실제 지도를 한 번 눈으로 확인한다.
