"use client";

import { setTheme, THEME_CHOICES, type ThemeChoice, useIsDark, useThemeChoice } from "../lib/theme";

/**
 * Header button: sun morphs into moon. The rays fold in and a mask circle
 * slides over the disc to cut the crescent. CSS transitions only, so it
 * needs no animation library and respects reduced motion via globals.css.
 */
export function ThemeToggle() {
  const isDark = useIsDark();
  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Light mode" : "Dark mode"}
      className="theme-toggle inline-flex size-11 items-center justify-center rounded-sm text-text-muted transition-colors duration-150 hover:bg-surface hover:text-text"
      data-dark={isDark}
    >
      <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <mask id="theme-toggle-cut">
          <rect width="24" height="24" fill="white" />
          <circle className="theme-toggle__cut" cx="24" cy="4" r="7" fill="black" />
        </mask>
        <circle className="theme-toggle__disc" cx="12" cy="12" r="5" fill="currentColor" stroke="none" mask="url(#theme-toggle-cut)" />
        <g className="theme-toggle__rays">
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </g>
      </svg>
    </button>
  );
}

const LABEL: Record<ThemeChoice, string> = { system: "Same as device", light: "Light", dark: "Dark" };

/** Profile setting (phones): plain words, no icon puzzle. */
export function ThemeSetting() {
  const choice = useThemeChoice();
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 type-heading">Appearance</legend>
      <div className="grid grid-cols-3 gap-1 rounded-md border border-sage p-1">
        {THEME_CHOICES.map((c) => (
          <label
            key={c}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-sm px-2 text-center text-sm font-semibold text-text-muted transition-colors duration-150 has-[:checked]:bg-action has-[:checked]:text-on-action has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-text"
          >
            <input type="radio" name="theme" value={c} checked={choice === c} onChange={() => setTheme(c)} className="sr-only" />
            {LABEL[c]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
