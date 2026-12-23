import { useState } from "react";
import { LocationBlockedNotice } from "./LocationBlockedNotice";
import { View, Text, Pressable } from "react-native";
import type { RegistrationController } from "@food-map/registration";
import { useSearchMap } from "./useSearchMap";
import { MapFrame } from "./MapFrame";
import { MapToast } from "./MapToast";
export function SearchMap({
  flow,
  height,
}: {
  flow: RegistrationController;
  height: number;
}) {
  const map = useSearchMap(flow),
    [showHelp, setShowHelp] = useState(false),
    [error, setError] = useState("");
  return (
    <View
      style={{
        height,
        position: "relative",
        backgroundColor: "#e8edf1",
        flexShrink: 0,
      }}
    >
      <MapFrame
        state={map.state}
        onEvent={map.receive}
        onError={() =>
          setError(
            "지도를 불러오지 못했어요. API 서버 연결과 로그인을 확인해주세요.",
          )
        }
      />
      {flow.viewportDirty && (
        // 화면 폭과 상관없이 가운데에 오도록 가로 전체 줄 안에서 가운데 정렬한다(예전 left: 28%는 폭에 따라 치우쳤다).
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            top: 48,
            left: 0,
            right: 0,
            alignItems: "center",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="현 지도에서 검색"
            disabled={flow.busy || flow.search.isFetching}
            onPress={flow.searchHere}
            style={({ pressed }) => ({
              backgroundColor: "#3182f6",
              paddingVertical: 10,
              paddingHorizontal: 16,
              borderRadius: 999,
              opacity: pressed ? 0.85 : 1,
              shadowColor: "#000",
              shadowOpacity: 0.16,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            })}
          >
            <Text style={{ color: "white", fontWeight: "600" }}>
              {flow.search.isFetching ? "검색 중…" : "현 지도에서 검색"}
            </Text>
          </Pressable>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="현재 위치 표시"
        disabled={map.locating}
        onPress={() => {
          setShowHelp(true);
          void map.locate();
        }}
        style={{
          position: "absolute",
          right: 8,
          bottom: 8,
          backgroundColor: "white",
          padding: 10,
          borderRadius: 12,
        }}
      >
        <Text>{map.locating ? "위치 확인 중" : "현재 위치 표시"}</Text>
      </Pressable>
      {!error && map.blocked && showHelp && !flow.submittedQuery ? (
        <LocationBlockedNotice bottom={50} onOpenSettings={map.openSettings} />
      ) : error ? (
        <Text
          style={{
            position: "absolute",
            left: 8,
            bottom: 50,
            right: 8,
            fontSize: 11,
            backgroundColor: "white",
            padding: 4,
          }}
        >
          {error}
        </Text>
      ) : null}
      {!error && !flow.submittedQuery && (
        <MapToast
          message={map.message}
          settleKey={map.settleKey}
          hold={map.locating}
        />
      )}
    </View>
  );
}
