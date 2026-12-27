import { ServicePolicyLinks } from "../../../shared/ServicePolicyLinks";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import {
  PUBLIC_SAVES_NOTICE,
  SIGNUP_RULES_HINT,
  createAccountApi,
  passwordConfirmationHint,
  passwordLengthHint,
  signupInputError,
} from "@food-map/registration";
import { PasswordInput } from "./PasswordInput";
import { apiBaseUrl } from "../../../shared/api";
import { ActionButton, Feedback } from "../../../shared/ui";

const api = createAccountApi(apiBaseUrl);
const inputStyle = {
  padding: 16,
  borderWidth: 1,
  borderColor: "#d1d6db",
  borderRadius: 12,
} as const;

/** 공개 회원가입. 가입이 끝나면 signIn으로 같은 아이디·비밀번호로 바로 로그인한다. 웹: src/features/account-signup */
export function SignupScreen({
  onClose,
  signIn,
}: {
  onClose: () => void;
  signIn: (username: string, password: string) => Promise<void>;
}) {
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [acceptTerms, setAcceptTerms] = useState(false),
    // 비밀번호 칸을 처음 누른 순간부터 길이 안내를 보여 준다.
    [passwordTouched, setPasswordTouched] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const submit = async () => {
    const input = {
      username,
      password,
      passwordConfirmation: confirmation,
      acceptTerms,
    };
    const problem = signupInputError(input);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      await api.signup(input);
    } catch (e) {
      setBusy(false);
      return setError((e as Error).message);
    }
    try {
      await signIn(username.trim(), password);
    } catch {
      // 가입은 끝났다. 로그인 화면에서 다시 시도하게 한다.
      setBusy(false);
      setError("가입은 완료됐어요. 로그인 화면에서 다시 로그인해주세요.");
    }
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        padding: 28,
        backgroundColor: "#f2f4f6",
      }}
    >
      <View
        style={{
          backgroundColor: "white",
          padding: 24,
          borderRadius: 24,
          gap: 16,
        }}
      >
        <Text style={{ fontSize: 26, fontWeight: "700" }}>회원가입</Text>
        <TextInput
          accessibilityLabel="아이디"
          placeholder="아이디"
          autoCapitalize="none"
          autoComplete="username"
          value={username}
          onChangeText={setUsername}
          style={inputStyle}
        />
        <PasswordInput
          label="비밀번호"
          value={password}
          onChangeText={setPassword}
          onFocus={() => setPasswordTouched(true)}
          hint={
            passwordTouched || password ? passwordLengthHint(password) : null
          }
        />
        <PasswordInput
          label="비밀번호 확인"
          value={confirmation}
          onChangeText={setConfirmation}
          hint={passwordConfirmationHint(password, confirmation)}
        />
        <Text>{SIGNUP_RULES_HINT}</Text>
        <Text>{PUBLIC_SAVES_NOTICE}</Text>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acceptTerms }}
          onPress={() => setAcceptTerms((v) => !v)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            minHeight: 44,
          }}
        >
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 6,
              borderWidth: 2,
              borderColor: acceptTerms ? "#3182f6" : "#b0b8c1",
              backgroundColor: acceptTerms ? "#3182f6" : "white",
            }}
          />
          <Text style={{ flex: 1 }}>
            서비스 이용 안내와 데이터 처리 안내에 동의해요
          </Text>
        </Pressable>
        <ServicePolicyLinks />
        {error ? <Feedback error>{error}</Feedback> : null}
        <ActionButton
          label={busy ? "처리 중…" : "가입하기"}
          disabled={busy}
          onPress={() => submit()}
        />
        <ActionButton secondary label="로그인으로 돌아가기" onPress={onClose} />
      </View>
    </ScrollView>
  );
}
