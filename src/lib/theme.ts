import type { Theme } from "./types";

export const THEME_KEY = "kubectl-theme";
export const THEME_COLOR = {
  light: "#f4f7f8",
  dark: "#121a24",
} as const;

export function isTheme(value: string | null | undefined): value is Theme {
  return value === "light" || value === "dark";
}

export function resolveTheme(saved: string | null | undefined, prefersDark: boolean): Theme {
  if (isTheme(saved)) return saved;
  return prefersDark ? "dark" : "light";
}

export function themeToggleCopy(theme: Theme): { label: string; icon: "sun" | "moon" } {
  return theme === "dark"
    ? { icon: "sun", label: "Switch to light mode" }
    : { icon: "moon", label: "Switch to dark mode" };
}

export function themeColor(theme: Theme): string {
  return THEME_COLOR[theme];
}

export const THEME_BOOT_SCRIPT = `(() => {
  const saved = localStorage.getItem("${THEME_KEY}");
  const theme = saved === "light" || saved === "dark"
    ? saved
    : (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === "dark" ? "${THEME_COLOR.dark}" : "${THEME_COLOR.light}";
})();`;

export function applyTheme(theme: Theme, persist = false): Theme {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  document.documentElement.style.colorScheme = next;
  if (persist) localStorage.setItem(THEME_KEY, next);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", themeColor(next));
  emitThemeChange();
  return next;
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

const themeListeners = new Set<() => void>();

export function subscribeTheme(listener: () => void): () => void {
  themeListeners.add(listener);
  return () => {
    themeListeners.delete(listener);
  };
}

export function emitThemeChange(): void {
  for (const listener of themeListeners) listener();
}

export function getServerTheme(): Theme {
  return "light";
}
