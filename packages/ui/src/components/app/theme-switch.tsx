import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { Moon, Sun } from "lucide-react";
import { useState } from "react";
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

/** Shows `theme` (`<html data-theme>`, the brand tokens' switch) and saves it. */
export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  window.localStorage.setItem(THEME_STORAGE_KEY, theme);
}

/**
 * Switches light and dark, as in the designs: an icon button named for what it switches to.
 * Needs the app's I18nProvider (`common.theme.*`).
 */
export function ThemeSwitch({ className }: { className?: string }) {
  const { t } = useI18n<SharedKey>();
  const [theme, setState] = useState<Theme>(currentTheme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <Button
      variant="outline"
      size="icon-sm"
      className={className}
      aria-label={t(next === "dark" ? "common.theme.dark" : "common.theme.light")}
      onClick={() => {
        setTheme(next);
        setState(next);
      }}
    >
      {theme === "dark" ? <Sun aria-hidden /> : <Moon aria-hidden />}
    </Button>
  );
}
