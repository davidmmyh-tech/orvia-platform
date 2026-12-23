import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../ui/button";

export type Theme = "light" | "dark";

/** Where the chosen theme is kept. Each app's index.html reads it before the first paint. */
export const THEME_STORAGE_KEY = "orvistra.theme";

/** The saved theme, else the device's (prefers-color-scheme). */
export function currentTheme(): Theme {
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Said on the window when the theme changes, so every switch shows it (the command search changes it too). */
export const THEME_EVENT = "orvistra:theme";

/** Shows `theme` (`<html data-theme>`, the brand tokens' switch) and saves it. */
export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Remembering is a convenience: the page shows it either way.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** The theme shown now, following every change (this switch, a menu, the command search). */
export function useTheme(): Theme {
  const [theme, setState] = useState<Theme>(currentTheme);
  useEffect(() => {
    const follow = () => setState(currentTheme());
    window.addEventListener(THEME_EVENT, follow);
    return () => window.removeEventListener(THEME_EVENT, follow);
  }, []);
  return theme;
}

/**
 * Switches light and dark, as in the designs: an icon button named for what it switches to.
 * Needs the app's I18nProvider (`common.theme.*`).
 */
export function ThemeSwitch({ className }: { className?: string }) {
  const { t } = useI18n<SharedKey>();
  const theme = useTheme();
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <Button
      variant="outline"
      size="icon-sm"
      className={className}
      aria-label={t(next === "dark" ? "common.theme.dark" : "common.theme.light")}
      onClick={() => setTheme(next)}
    >
      {theme === "dark" ? <Sun aria-hidden /> : <Moon aria-hidden />}
    </Button>
  );
}
