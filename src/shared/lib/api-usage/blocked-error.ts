/** 사용량 한도·설정·DB 확인 실패로 외부 API 호출을 막았을 때 던지는 오류. 응답 코드는 클라이언트와 공유한다. */
export class SearchBlockedError extends Error {
  constructor(
    public code:
      | "SEARCH_BUDGET_UNCONFIGURED"
      | "SEARCH_LIMIT_REACHED"
      | "SEARCH_BUDGET_UNAVAILABLE",
    message: string,
    public resetAt?: string,
  ) {
    super(message);
    this.name = "SearchBlockedError";
  }
}
