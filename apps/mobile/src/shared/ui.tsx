import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useState, type ReactNode } from "react";
import { theme as t } from "./theme";
export function ActionButton({
  label,
  onPress,
  disabled,
  loading,
  secondary = false,
  testID,
}: {
  label: string;
  /** Promise를 돌려주면 끝날 때까지 스피너를 보이고 다시 누르지 못하게 한다. */
  onPress: () => unknown;
  disabled?: boolean;
  loading?: boolean;
  secondary?: boolean;
  testID?: string;
}) {
  // 누른 버튼이 응답을 기다리는 동안 스스로 기다림을 표시한다.
  const [pending, setPending] = useState(false);
  const busy = Boolean(loading) || pending;
  const blocked = Boolean(disabled) || busy;
  return (
    <Pressable
      accessibilityRole="button"
      aria-disabled={blocked}
      aria-busy={busy}
      accessibilityLabel={label}
      accessibilityState={{
        disabled: blocked,
        busy,
      }}
      disabled={blocked}
      onPress={() => {
        const result = onPress();
        if (!(result instanceof Promise)) return;
        setPending(true);
        result.finally(() => setPending(false)).catch(() => undefined);
      }}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        disabled && styles.disabled,
        pressed && !blocked && styles.pressed,
      ]}
    >
      {busy && <ActivityIndicator color={secondary ? t.muted : "white"} />}
      <Text style={[styles.label, secondary && styles.secondaryLabel]}>
        {label}
      </Text>
    </Pressable>
  );
}
export function Feedback({
  children,
  error = false,
  onRetry,
}: {
  children: ReactNode;
  error?: boolean;
  onRetry?: () => void;
}) {
  return (
    <View
      style={[styles.feedback, error && styles.error]}
      accessibilityLiveRegion="polite"
      accessibilityRole={error ? "alert" : "text"}
    >
      <Text style={[styles.message, error && styles.errorText]}>
        {children}
      </Text>
      {onRetry && (
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={styles.retry}
        >
          <Text style={styles.retryText}>다시 시도</Text>
        </Pressable>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    backgroundColor: t.blueDark,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  secondary: { backgroundColor: t.background },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  label: { color: "white", fontSize: 15, fontWeight: "700" },
  secondaryLabel: { color: "#4e5968" },
  feedback: {
    backgroundColor: t.background,
    padding: 12,
    borderRadius: 12,
    marginTop: 12,
  },
  error: { backgroundColor: t.errorBackground },
  message: { color: t.muted, fontSize: 13, lineHeight: 21 },
  errorText: { color: t.error },
  retry: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  retryText: { color: t.blueDark, fontSize: 13, fontWeight: "600" },
});
