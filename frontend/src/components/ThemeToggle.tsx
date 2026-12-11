"use client";

import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  function toggleTheme() {
    const root = document.documentElement;

    const nextTheme =
      root.dataset.theme === "light" ? "dark" : "light";

    root.dataset.theme = nextTheme;

    try {
      localStorage.setItem("finance360-theme", nextTheme);
    } catch {
      // Theme remains functional without browser storage.
    }
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Switch color theme"
      title="Switch color theme"
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-f360-border bg-f360-panel text-f360-secondary hover:bg-f360-surface active:scale-95 focus-visible:outline-2 focus-visible:outline-emerald-500 transition"
    >
      <span className="theme-dark-only inline-flex" aria-hidden="true">
        <Sun className="h-5 w-5 text-amber-500" />
      </span>

      <span className="theme-light-only" aria-hidden="true">
        <Moon className="h-5 w-5 text-f360-purple" />
      </span>
    </button>
  );
}
