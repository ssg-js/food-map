import type { NaverMapsApi } from "./naver-maps-types";

const SCRIPT_ID = "naver-maps-javascript-api";
const SCRIPT_URL = "https://oapi.map.naver.com/openapi/v3/maps.js";
/** 키 인증 실패를 화면에 알리는 브라우저 이벤트 이름 */
export const NAVER_AUTH_FAILURE_EVENT = "food-map-naver-auth-error";

let naverMapsPromise: Promise<NaverMapsApi> | null = null;

/** 네이버 클라우드 콘솔 Maps Application의 Client ID(ncpKeyId). 브라우저에 공개되는 값이다. */
export function naverMapKeyId(): string | undefined {
  return process.env.NEXT_PUBLIC_NAVER_MAP_KEY_ID?.trim() || undefined;
}

/** NAVER Maps JavaScript API v3 스크립트를 한 번만 불러온다. */
export function loadNaverMaps(): Promise<NaverMapsApi> {
  if (window.naver?.maps) return Promise.resolve(window.naver.maps);
  if (naverMapsPromise) return naverMapsPromise;
  const keyId = naverMapKeyId();
  if (!keyId)
    return Promise.reject(
      new Error("NEXT_PUBLIC_NAVER_MAP_KEY_ID is not configured."),
    );
  naverMapsPromise = new Promise<NaverMapsApi>((resolve, reject) => {
    const done = () =>
      window.naver?.maps
        ? resolve(window.naver.maps)
        : reject(new Error("NAVER Maps API failed to initialize."));
    const fail = () => {
      naverMapsPromise = null;
      reject(new Error("NAVER Maps API failed to load."));
    };
    const existing = document.getElementById(SCRIPT_ID);
    if (existing) {
      existing.addEventListener("load", done);
      existing.addEventListener("error", fail);
      return;
    }
    window.navermap_authFailure = () =>
      window.dispatchEvent(new Event(NAVER_AUTH_FAILURE_EVENT));
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = `${SCRIPT_URL}?${new URLSearchParams({ ncpKeyId: keyId })}`;
    script.async = true;
    script.addEventListener("load", done);
    script.addEventListener("error", fail);
    document.head.appendChild(script);
  });
  return naverMapsPromise;
}
