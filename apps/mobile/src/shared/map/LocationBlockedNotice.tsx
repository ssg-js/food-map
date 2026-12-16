import { Platform, Pressable, Text, View } from "react-native";
import {
  LOCATION_BLOCKED_HELP_APP,
  LOCATION_BLOCKED_HELP_WEB,
  LOCATION_DENIED_MESSAGE,
} from "@food-map/registration";

/** 위치 권한이 막혔을 때 지도 위 안내. 앱은 설정을 열고, 웹 렌더러는 브라우저에서 바꾸는 방법을 보여준다. 웹: SelectedPlaceMap */
export function LocationBlockedNotice({
  bottom,
  onOpenSettings,
}: {
  bottom: number;
  onOpenSettings: () => void;
}) {
  const web = Platform.OS === "web";
  return (
    <View
      accessibilityLabel="위치 권한 안내"
      style={{
        position: "absolute",
        left: 8,
        right: 8,
        bottom,
        gap: 6,
        padding: 12,
        borderRadius: 12,
        backgroundColor: "white",
      }}
    >
      <Text
        accessibilityRole="alert"
        style={{ fontWeight: "700", fontSize: 13 }}
      >
        {LOCATION_DENIED_MESSAGE}
      </Text>
      <Text style={{ fontSize: 12, lineHeight: 18, color: "#4e5968" }}>
        {web ? LOCATION_BLOCKED_HELP_WEB : LOCATION_BLOCKED_HELP_APP}
      </Text>
      {!web && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="설정에서 위치 허용"
          onPress={onOpenSettings}
          style={{
            alignSelf: "flex-start",
            minHeight: 44,
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#1b64da", fontWeight: "700" }}>
            설정에서 위치 허용
          </Text>
        </Pressable>
      )}
    </View>
  );
}
