"use client";

import { themeToggleCopy } from "@/lib/theme";
import type { Theme } from "@/lib/types";

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.5 14.2A8.2 8.2 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" />
    </svg>
  );
}

export function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const copy = themeToggleCopy(theme);
  return (
    <button
      className="theme-toggle"
      type="button"
      data-theme-toggle=""
      aria-pressed={theme === "dark"}
      aria-label={copy.label}
      onClick={onToggle}
      suppressHydrationWarning
    >
      {copy.icon === "sun" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
