import { createContext, useContext } from "react";

export type PersonalAuth = {
  ownerId: string;
  logout: () => Promise<void>;
  clearSession: () => Promise<void>;
};

export const PersonalAuthContext = createContext<PersonalAuth>({
  ownerId: "",
  logout: async () => {},
  clearSession: async () => {},
});

export const usePersonalAuth = () => useContext(PersonalAuthContext);
