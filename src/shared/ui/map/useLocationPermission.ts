"use client";
import { useEffect, useRef, useState } from "react";
import {
  fromBrowserPermission,
  permissionRestored,
  type LocationPermission,
} from "@food-map/registration";

/**
 * 브라우저 위치 권한 상태를 구독한다(Permissions API). 지원하지 않는 브라우저는 "unknown".
 * 막혀 있던 권한을 사용자가 설정에서 허용으로 바꾸면 onRestored를 부른다.
 */
export function useLocationPermission(onRestored: () => void) {
  const [permission, setPermission] = useState<LocationPermission>("unknown");
  const latest = useRef(onRestored);
  useEffect(() => {
    latest.current = onRestored;
  }, [onRestored]);
  useEffect(() => {
    if (!navigator.permissions?.query) return;
    let status: PermissionStatus | undefined;
    let before: LocationPermission = "unknown";
    let active = true;
    const changed = () => {
      if (!status) return;
      const after = fromBrowserPermission(status.state);
      const restored = permissionRestored(before, after);
      before = after;
      setPermission(after);
      if (restored) latest.current();
    };
    navigator.permissions
      .query({ name: "geolocation" })
      .then((result) => {
        if (!active) return;
        status = result;
        status.addEventListener("change", changed);
        changed();
      })
      .catch(() => {
        /* 일부 브라우저는 geolocation 조회를 지원하지 않는다: 위치 요청 결과로만 판단한다. */
      });
    return () => {
      active = false;
      status?.removeEventListener("change", changed);
    };
  }, []);
  return permission;
}
