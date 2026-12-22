import useAppController from "@/hooks/useAppController";
import { createContext, useContext } from "react";
const AppContext = createContext(null);
export function useApp() {
  return useContext(AppContext);
}
export function AppProvider({ children }) {
  const value = useAppController();
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
