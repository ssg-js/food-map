import { ServicePolicyLinks } from "../../../shared/ServicePolicyLinks";
import { router } from "expo-router";
import { View, Text, Linking } from "react-native";
import {
  ADMIN_ENTRY_PATH,
  OPERATOR_ACCOUNT_BADGE,
  isOperatorRole,
} from "@food-map/registration";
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
      {operator ? (
        <Text
          accessibilityRole="text"
          style={{
            alignSelf: "flex-start",
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: "#fff4e5",
            color: "#b25e09",
            fontWeight: "700",
          }}
        >
          {OPERATOR_ACCOUNT_BADGE}
        </Text>
      ) : null}
      <Text>내 계정의 맛집과 카테고리예요.</Text>
      {operator ? (
        // 어드민은 브라우저 세션 + 패스키 확인으로만 열린다. 앱 토큰으로는 들어갈 수 없어 웹으로 연다.
        <ActionButton
          secondary
          label="관리자 페이지(웹에서 열기)"
          onPress={() => {
            setError("");
            void Linking.openURL(apiBaseUrl + ADMIN_ENTRY_PATH).catch(() =>
              setError("관리자 페이지를 열지 못했어요. 연결을 확인해주세요."),
            );
          }}
        />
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
