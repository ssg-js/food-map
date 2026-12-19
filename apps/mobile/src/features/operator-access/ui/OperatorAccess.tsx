import { ServicePolicyLinks } from "../../../shared/ServicePolicyLinks";
import { router } from "expo-router";
import { View, Text, Linking, Pressable } from "react-native";
import { ADMIN_ENTRY_PATH, isOperatorRole } from "@food-map/registration";
import { apiBaseUrl } from "../../../shared/api";
import { useState } from "react";
import { usePersonalAuth } from "../../../shared/session";
import { ActionButton, Feedback } from "../../../shared/ui";
export function OperatorAccess() {
  const { logout, role } = usePersonalAuth(),
    operator = isOperatorRole(role),
    [error, setError] = useState("");
  return (
    <View style={{ padding: 16, gap: 12 }}>
      <Text>내 계정의 맛집과 카테고리예요.</Text>
      {operator ? (
        // 관리자 계정만 보는 서비스/관리자 전환. 어드민은 브라우저 세션 + 기기 확인으로만 열려 웹으로 연다.
        <View
          accessibilityRole="tablist"
          accessibilityLabel="서비스와 관리자 화면 전환"
          style={{
            flexDirection: "row",
            padding: 3,
            borderRadius: 999,
            backgroundColor: "#f2f4f6",
          }}
        >
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: true }}
            style={{
              flex: 1,
              minHeight: 40,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 999,
              backgroundColor: "#fff",
            }}
          >
            <Text style={{ fontWeight: "700", color: "#1b64da" }}>서비스</Text>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: false }}
            accessibilityHint="관리자 화면을 웹 브라우저로 열어요"
            onPress={() => {
              setError("");
              void Linking.openURL(apiBaseUrl + ADMIN_ENTRY_PATH).catch(() =>
                setError("관리자 화면을 열지 못했어요. 연결을 확인해주세요."),
              );
            }}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 40,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 999,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text style={{ fontWeight: "700", color: "#8b95a1" }}>
              관리자 ↗
            </Text>
          </Pressable>
        </View>
      ) : null}
      <ActionButton
        secondary
        label="계정 보안·비밀번호 변경"
        onPress={() => router.push("/account-security")}
      />
      <ActionButton
        secondary
        label="로그아웃"
        onPress={() => {
          void logout().catch(() =>
            setError("로그아웃에 실패했어요. 다시 시도해주세요."),
          );
        }}
      />
      <ServicePolicyLinks />
      {error ? <Feedback error>{error}</Feedback> : null}
    </View>
  );
}
