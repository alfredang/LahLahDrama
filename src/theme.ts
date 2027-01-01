// Light, dark, or whatever the computer uses. Starts on light.
import { useCallback, useEffect, useState } from "react";
import type { Theme } from "../shared/types";
import { api } from "./api";

export const THEME_NAMES: Record<Theme, string> = { light: "Light", dark: "Dark", system: "System" };
export const THEME_ICONS = { light: "sun", dark: "theme", system: "screen" } as const;
export const NEXT_THEME: Record<Theme, Theme> = { light: "dark", dark: "system", system: "light" };
export interface ThemeControl { theme: Theme; set: (t: Theme) => void }

export function useTheme(saved: Theme | undefined): ThemeControl {
  const [picked, pick] = useState<Theme | null>(null);
  const theme = picked ?? saved ?? "light";
  useEffect(() => {
    const os = matchMedia("(prefers-color-scheme: dark)");
    const root = document.documentElement;
    const apply = () => {
      root.classList.add("theme-change");
      root.dataset.theme = theme === "system" ? (os.matches ? "dark" : "light") : theme;
      setTimeout(() => root.classList.remove("theme-change"), 50);
    };
    apply();
    os.addEventListener("change", apply);
    return () => os.removeEventListener("change", apply);
  }, [theme]);
  const set = useCallback((t: Theme) => {
    pick(t);
    api.saveSettings({ theme: t }).catch(() => undefined); // it still shows; only the next start forgets it
  }, []);
  return { theme, set };
}
