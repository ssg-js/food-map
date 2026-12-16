import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import * as Location from "expo-location";
import { permissionRestored } from "@food-map/registration";

const LOCATION_TIMEOUT_MS = 12_000;

/**
 * 단발 현재 위치 요청. docs/features/location-permission.md
 * 거절돼 다시 물을 수 없으면(canAskAgain=false) blocked가 되고, 설정을 열 수 있다.
 * 설정에서 허용하고 앱으로 돌아오면 onRestored를 불러 바로 위치를 다시 찾게 한다.
 */
export function useCurrentLocation(onRestored?: () => void) {
  const [locating, setLocating] = useState(false);
  const [permission, setPermission] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [message, setMessage] = useState("");
  const busy = useRef(false);
  const latestRestored = useRef(onRestored);
  useEffect(() => {
    latestRestored.current = onRestored;
  }, [onRestored]);
  const requestPosition = useCallback(async (): Promise<{
    latitude: number;
    longitude: number;
  } | null> => {
    if (busy.current) return null;
    busy.current = true;
    setLocating(true);
    setMessage("");
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const granted = await Location.requestForegroundPermissionsAsync();
      if (granted.status !== "granted") {
        setBlocked(!granted.canAskAgain);
        setMessage("위치 권한 없이도 장소를 검색하고 등록할 수 있어요.");
        return null;
      }
      setBlocked(false);
      setPermission(true);
      const location = await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(
            () => reject(new Error("Location timeout")),
            LOCATION_TIMEOUT_MS,
          );
        }),
      ]);
      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      };
    } catch {
      setMessage("현재 위치를 확인하지 못했어요. 기본 지도를 표시해요.");
      return null;
    } finally {
      busy.current = false;
      clearTimeout(timeout);
      setLocating(false);
    }
  }, []);
  // 설정에서 돌아왔을 때 권한이 허용으로 바뀌었으면 막힘을 풀고 위치를 다시 찾는다.
  useEffect(() => {
    if (!blocked) return;
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      void Location.getForegroundPermissionsAsync().then((current) => {
        const after = current.status === "granted" ? "granted" : "blocked";
        if (!permissionRestored("blocked", after)) return;
        setBlocked(false);
        setMessage("");
        latestRestored.current?.();
      });
    });
    return () => subscription.remove();
  }, [blocked]);
  const openSettings = useCallback(() => {
    if (Platform.OS !== "web") void Linking.openSettings();
  }, []);
  return {
    locating,
    permission,
    blocked,
    message,
    requestPosition,
    openSettings,
  };
}
