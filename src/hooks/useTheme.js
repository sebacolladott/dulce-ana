import { useSyncExternalStore } from "react";
import { subscribeTheme, getTheme, setTheme } from "@/lib/theme";
export function useTheme() {
  return [useSyncExternalStore(subscribeTheme, getTheme), setTheme];
}
