/**
 * 위치 권한을 다시 받는 흐름의 공통 문구와 판단. docs/features/location-permission.md
 * 브라우저·앱 모두 한 번 거절된 권한은 다시 물을 수 없어서, 설정에서 바꾸는 방법을 알려주고
 * 사용자가 허용으로 바꾸면 현재 위치를 다시 찾는다.
 */

/** 위치 권한 상태. blocked: 거절돼 다시 물을 수 없음(설정에서 바꿔야 함) */
export type LocationPermission = "unknown" | "prompt" | "granted" | "blocked";

export const LOCATION_DENIED_MESSAGE =
  "위치 권한이 꺼져 있어 기본 지도를 표시해요.";
/** 웹 브라우저에서 위치를 다시 허용하는 방법 */
export const LOCATION_BLOCKED_HELP_WEB =
  "주소창 왼쪽의 사이트 정보(자물쇠) 아이콘을 눌러 위치를 '허용'으로 바꾸면 바로 현재 위치를 찾아요. 휴대폰은 기기 설정에서 브라우저의 위치 접근도 켜져 있어야 해요.";
/** 앱에서 위치를 다시 허용하는 방법 */
export const LOCATION_BLOCKED_HELP_APP =
  "설정에서 이 앱의 위치 권한을 허용하고 돌아오면 바로 현재 위치를 찾아요. 위치 없이도 검색과 저장은 할 수 있어요.";

/** 권한이 막혀 있다가 허용으로 바뀌었는지. 이때만 자동으로 위치를 다시 찾는다(사용자가 방금 허용했다는 뜻). */
export function permissionRestored(
  before: LocationPermission,
  after: LocationPermission,
): boolean {
  return before === "blocked" && after === "granted";
}

/** 브라우저 Permissions API 상태를 공통 상태로 바꾼다. */
export function fromBrowserPermission(
  state: "granted" | "denied" | "prompt",
): LocationPermission {
  return state === "denied" ? "blocked" : state;
}
