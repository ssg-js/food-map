import type { FieldHint } from "@food-map/registration";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

const hintColor = {
  neutral: "#6b7684",
  ok: "#1b8a4b",
  error: "#d32f2f",
} as const;

/** 보기 버튼과 바로 보이는 안내가 붙은 비밀번호 칸. 웹: src/features/account-signup/ui/PasswordField.tsx */
export function PasswordInput({
  label,
  value,
  onChangeText,
  onFocus,
  hint,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  onFocus?: () => void;
  hint: FieldHint | null;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderWidth: 1,
          borderColor: hint?.tone === "error" ? "#f04452" : "#d1d6db",
          borderRadius: 12,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          placeholder={label}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          value={value}
          onChangeText={onChangeText}
          onFocus={onFocus}
          style={{ flex: 1, padding: 16 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible ? `${label} 숨기기` : `${label} 보기`}
          accessibilityState={{ selected: visible }}
          hitSlop={6}
          onPress={() => setVisible((v) => !v)}
          style={{
            minWidth: 56,
            minHeight: 44,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              color: visible ? "#333d4b" : "#8b95a1",
              fontWeight: "600",
            }}
          >
            {visible ? "숨기기" : "보기"}
          </Text>
        </Pressable>
      </View>
      {hint ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: hintColor[hint.tone], fontSize: 13 }}
        >
          {hint.tone === "ok" ? "✓ " : ""}
          {hint.text}
        </Text>
      ) : null}
    </View>
  );
}
