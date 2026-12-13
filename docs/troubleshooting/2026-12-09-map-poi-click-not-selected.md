# Problem

지도에서 가게 아이콘을 누르면 그 가게가 아니라 주변 음식점 목록이 나왔다. 카페처럼 음식점 유형이 아닌 가게를 누르면 아무것도 선택되지 않았고, 선택 표시(핀)도 뜨지 않았다.

# Cause

가게 아이콘(POI) 클릭도 건물 클릭과 같이 반경 50m의 `restaurant` 유형 Nearby Search로 처리했다. Nearby Search는 누른 가게가 아니라 반경 안의 음식점을 거리순으로 돌려주므로, 누른 가게가 음식점 유형이 아니면 결과에서 빠졌다. 결과에 없으니 바로 선택(`pickPreferred`)도 되지 않았다.

# Solution

지도가 POI 클릭 이벤트로 주는 Place ID를 그대로 쓴다. `loadPickCandidates`가 Place ID가 있으면 `GET /api/places/{id}`로 그 장소 하나만 조회하고, 없을 때(건물·빈 곳)만 Nearby Search를 쓴다. 조회한 장소는 후보 목록에 하나만 들어가므로 바로 선택되고 지도 핀으로 강조된다.

# Verification

`tests/unit/map-pick.test.ts`: POI는 상세 조회 1회, 건물은 주변 검색 1회를 부르는지, Place ID가 URL에 인코딩되는지, 잘못된 응답을 거절하는지 확인한다. 모의 지도에는 POI가 없어 실제 POI 클릭은 live 지도에서 확인한다.

# Lessons Learned

지도 SDK가 이미 아는 정보(Place ID)를 버리고 좌표로 다시 찾으면, 사용자가 누른 대상과 다른 결과가 나온다. 누른 대상이 분명하면 그 식별자로 바로 조회한다.

# 후속 (2026-12-13)

건물·빈 곳 클릭 시의 반경 50m 주변 검색도 제거했다. 사용자가 특정 장소를 누르지 않았는데 주변 가게 목록이 나오는 것은 예상할 수 있는 동작이 아니었다. 이제 지도 클릭으로는 장소 아이콘(Place ID가 있는 POI)만 선택되고, 그 밖의 클릭은 아무것도 조회하지 않는다. `loadPickCandidates`, `/api/places/nearby`, Nearby Search 핸들러는 삭제했다. 현재 동작은 `docs/features/map-place-pick.md`.
