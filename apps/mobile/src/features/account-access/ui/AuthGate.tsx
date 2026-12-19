import { ServicePolicyLinks } from "../../../shared/ServicePolicyLinks";
import { PersonalAuthContext } from "../../../shared/session";
import {
  useRef,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  AppState,
  Platform,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { useQueryClient } from "@tanstack/react-query";
import { setSessionToken } from "@food-map/registration";
import { catalogApi as api } from "../../../shared/catalog-api";
import { ActionButton, Feedback } from "../../../shared/ui";
// Web preview uses session memory only; native persists in encrypted platform storage.
const readToken = () =>
  Platform.OS === "web"
    ? Promise.resolve("")
    : SecureStore.getItemAsync("food-map-session");
const storeToken = (token: string) =>
  Platform.OS === "web"
    ? Promise.resolve()
    : token
      ? SecureStore.setItemAsync("food-map-session", token)
      : SecureStore.deleteItemAsync("food-map-session");
export function AuthGate({
  children,
  renderRecovery,
  Signup,
}: {
  children: ReactNode;
  /** 로그인 전 계정 복구 화면. 복구 기능은 account-security가 제공한다. */
  renderRecovery: (onClose: () => void) => ReactNode;
  /** 로그인 전 회원가입 화면. 가입 기능은 account-signup이 제공하고, 가입 뒤 signIn으로 바로 로그인한다. */
  Signup: ComponentType<{
    onClose: () => void;
    signIn: (username: string, password: string) => Promise<void>;
  }>;
}) {
  const c = useQueryClient(),
    [ready, setReady] = useState(false),
    [recover, setRecover] = useState(false),
    [signup, setSignup] = useState(false),
    [user, setUser] = useState<{
      id: string;
      username: string;
      role: string;
    } | null>(null),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const currentUser = useRef<string | null>(null);
  const sessionVersion = useRef(0);
  const clear = async () => {
    sessionVersion.current++;
    setSessionToken("");
    currentUser.current = null;
    c.clear();
    setUser(null);
    await storeToken("");
  };
  useEffect(() => {
    let active = true;
    const applySession = async (next: typeof user, version: number) => {
      if (!active || version !== sessionVersion.current) return;
      if (!next || (currentUser.current && currentUser.current !== next.id)) {
        setSessionToken("");
        currentUser.current = null;
        c.clear();
        setUser(null);
        await storeToken("").catch(() => {
          if (active)
            setError(
              "기기에 저장된 로그인 정보를 지우지 못했어요. 다시 로그인해주세요.",
            );
        });
      } else {
        currentUser.current = next.id;
        setUser(next);
      }
    };
    const initialVersion = ++sessionVersion.current;
    void readToken()
      .then(async (t) => {
        if (!active || initialVersion !== sessionVersion.current) return;
        setSessionToken(t || "");
        await applySession((await api.session()).user, initialVersion);
      })
      .catch(() => {
        if (active) setError("로그인 연결을 확인해주세요.");
      })
      .finally(() => {
        if (active) setReady(true);
      });
    const verify = () => {
      const version = ++sessionVersion.current;
      void api
        .session()
        .then((s) => applySession(s.user, version))
        .catch(() => {});
    };
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") verify();
    });
    if (Platform.OS === "web") window.addEventListener("focus", verify);
    return () => {
      active = false;
      sub.remove();
      if (Platform.OS === "web") window.removeEventListener("focus", verify);
    };
  }, [c]);
  if (!ready)
    return (
      <View style={{ padding: 32 }}>
        <Text>계정을 확인하고 있어요.</Text>
      </View>
    );
  /** 로그인하고 세션을 확인한다. 실패하면 저장한 토큰을 비우고 오류를 그대로 던진다. */
  const signIn = async (name: string, secret: string) => {
    sessionVersion.current++;
    try {
      const token = await api.login(name, secret);
      await storeToken(token);
      const s = await api.session();
      if (!s.user) throw new Error("세션을 확인하지 못했어요.");
      c.clear();
      setPassword("");
      currentUser.current = s.user.id;
      setUser(s.user);
    } catch (e) {
      setSessionToken("");
      throw e;
    }
  };
  if (!user && recover) return renderRecovery(() => setRecover(false));
  if (!user && signup)
    return <Signup onClose={() => setSignup(false)} signIn={signIn} />;
  if (!user)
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
          <Text style={{ fontSize: 26, fontWeight: "700" }}>
            나만의 맛집 지도
          </Text>
          <Text>아이디로 로그인해요</Text>
          <TextInput
            accessibilityLabel="아이디"
            placeholder="아이디"
            autoCapitalize="none"
            autoComplete="username"
            value={username}
            onChangeText={setUsername}
            style={{
              padding: 16,
              borderWidth: 1,
              borderColor: "#d1d6db",
              borderRadius: 12,
            }}
          />
          <TextInput
            accessibilityLabel="비밀번호"
            placeholder="비밀번호"
            secureTextEntry
            autoComplete="current-password"
            value={password}
            onChangeText={setPassword}
            style={{
              padding: 16,
              borderWidth: 1,
              borderColor: "#d1d6db",
              borderRadius: 12,
            }}
          />
          {error ? <Feedback error>{error}</Feedback> : null}
          <ActionButton
            label={busy ? "로그인 중…" : "로그인"}
            disabled={!username || !password}
            loading={busy}
            onPress={() => {
              setBusy(true);
              setError("");
              void signIn(username, password)
                .catch((e: Error) => setError(e.message))
                .finally(() => setBusy(false));
            }}
          />
          <ActionButton
            secondary
            label="아이디·비밀번호 찾기"
            onPress={() => {
              setPassword("");
              setRecover(true);
            }}
          />
          <ActionButton
            secondary
            label="처음이에요 · 회원가입"
            onPress={() => {
              setPassword("");
              setError("");
              setSignup(true);
            }}
          />
          <ServicePolicyLinks />
        </View>
      </ScrollView>
    );
  return (
    <PersonalAuthContext.Provider
      key={user.id}
      value={{
        ownerId: user.id,
        role: user.role,
        clearSession: clear,
        logout: async () => {
          try {
            await api.logout();
          } finally {
            await clear();
          }
        },
      }}
    >
      {children}
    </PersonalAuthContext.Provider>
  );
}
