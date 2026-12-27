/**
 * 장소 검색 결과 수 한도와 안내. docs/features/search-result-limit.md
 * 서버는 지도 범위 안에서 이름이 잘 맞고 지도 가운데에 가까운 순으로 이 수만큼만 돌려준다.
 * 응답에는 "더 있음" 표시가 없으므로, 결과가 한도만큼 오면 더 있을 수 있다고 안내한다.
 */
export const SEARCH_RESULT_LIMIT = 100;
/** 목록에 처음 보여주는 수이자 "더 보기"를 누를 때마다 늘어나는 수. 지도 핀은 처음부터 모두 보인다. */
export const SEARCH_LIST_STEP = 30;

export const SEARCH_RESULTS_CAPPED_NOTICE = `가까운 순으로 ${SEARCH_RESULT_LIMIT}곳까지 보여줘요. 찾는 가게가 없으면 지도를 확대하거나 가게 이름을 더 정확히 입력해주세요.`;

/** 결과가 한도에 닿아 일부만 보였을 수 있는지 */
export function searchResultsCapped(count: number): boolean {
  return count >= SEARCH_RESULT_LIMIT;
}
