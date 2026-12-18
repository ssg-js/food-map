import { createContext, useContext } from "react";

export type PersonalAuth = {
  ownerId: string;
  /** 서버가 준 계정 권한. 화면 표시용이며, 권한 검사는 서버가 한다. */
  role: string;
  logout: () => Promise<void>;
  clearSession: () => Promise<void>;
};

export const PersonalAuthContext = createContext<PersonalAuth>({
  ownerId: "",
  role: "",
  logout: async () => {},
  clearSession: async () => {},
});

export const usePersonalAuth = () => useContext(PersonalAuthContext);
