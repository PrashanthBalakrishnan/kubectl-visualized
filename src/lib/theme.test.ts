import { describe, expect, it } from "vitest";
import { isTheme, resolveTheme, themeColor, themeToggleCopy, THEME_BOOT_SCRIPT, THEME_KEY } from "./theme";

describe("theme helpers", () => {
  it("uses a saved light or dark theme before system preference", () => {
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
  });

  it("falls back to the system preference when nothing is saved", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(undefined, false)).toBe("light");
    expect(resolveTheme("sepia", true)).toBe("dark");
  });

  it("shows a moon in light mode and a sun in dark mode", () => {
    expect(themeToggleCopy("light")).toEqual({ icon: "moon", label: "Switch to dark mode" });
    expect(themeToggleCopy("dark")).toEqual({ icon: "sun", label: "Switch to light mode" });
  });

  it("exposes theme colors and a boot script that persists only a saved choice", () => {
    expect(isTheme("light")).toBe(true);
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("system")).toBe(false);
    expect(themeColor("light")).toBe("#f4f7f8");
    expect(themeColor("dark")).toBe("#121a24");
    expect(THEME_KEY).toBe("kubectl-theme");
    expect(THEME_BOOT_SCRIPT).toContain("localStorage.getItem");
    expect(THEME_BOOT_SCRIPT).toContain("prefers-color-scheme: dark");
    expect(THEME_BOOT_SCRIPT).not.toContain("localStorage.setItem");
  });
});
