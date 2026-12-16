/** 브라우저 요청의 Origin이 이 서버(Host)와 같은지 확인한다. 쿠키 세션 변경 요청의 CSRF 방어에 쓴다. */
export function sameOrigin(request: Request) {
  try {
    const origin = new URL(request.headers.get("origin") ?? "");
    // Next may normalize request.url to its internal bind hostname. Host is the
    // browser-facing authority; do not accept arbitrary forwarded-host headers.
    const host = request.headers.get("host") ?? new URL(request.url).host;
    return (
      ["http:", "https:"].includes(origin.protocol) &&
      origin.host.toLowerCase() === host.toLowerCase()
    );
  } catch {
    return false;
  }
}
