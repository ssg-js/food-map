import { useEffect, useState } from "react";
import { Animated, Text } from "react-native";

/** 지도가 멈춘 뒤 안내를 보여 주는 시간(웹 `MapToast`와 같다) */
const VISIBLE_MS = 2200;
const FADE_MS = 400;

/**
 * 지도 위 위치 안내. 내용만큼만 작게 위쪽 가운데 띄우고,
 * 지도가 멈추면(settleKey가 바뀌면) 잠깐 뒤 흐려지며 사라진다. hold면 기다린다.
 */
export function MapToast({
  message,
  settleKey,
  hold = false,
}: {
  message: string;
  settleKey: number;
  hold?: boolean;
}) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState(message);
  if (shown !== message) {
    setShown(message);
    setHidden(false);
  }
  useEffect(() => {
    Animated.timing(opacity, {
      toValue: hidden || !message ? 0 : 1,
      duration: hidden ? FADE_MS : 200,
      useNativeDriver: true,
    }).start();
  }, [hidden, message, opacity]);
  useEffect(() => {
    if (!message || hold || hidden) return;
    const timer = setTimeout(() => setHidden(true), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message, settleKey, hold, hidden]);
  if (!message) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={{
        position: "absolute",
        top: 12,
        alignSelf: "center",
        maxWidth: "90%",
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 999,
        backgroundColor: "rgba(25,31,40,0.9)",
        opacity,
      }}
    >
      <Text numberOfLines={1} style={{ color: "white", fontSize: 12 }}>
        {message}
      </Text>
    </Animated.View>
  );
}
