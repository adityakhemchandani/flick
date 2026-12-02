"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/Button";

const THEME_STORAGE_KEY = "flick.theme.v1";
const listeners = new Set<() => void>();

function getThemeSnapshot(): "light" | "dark" {
  if (typeof window === "undefined") {
    return "light";
  }
  try {
    const stored = window.localStorage?.getItem(THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light") {
      return stored;
    }
  } catch {
    // Ignore storage read errors in restricted contexts.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function getServerThemeSnapshot(): "light" | "dark" {
  return "light";
}

function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Toggles light/dark mode on documentElement and persists the preference.
 */
export function ThemeToggle() {
  // useSyncExternalStore keeps SSR hydration deterministic and satisfies React 19 set-state-in-effect.
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  const handleToggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    if (typeof window !== "undefined") {
      try {
        window.localStorage?.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage write errors in restricted contexts.
      }
      document.documentElement.classList.toggle("dark", next === "dark");
    }
    for (const listener of listeners) {
      listener();
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={handleToggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="h-8 w-8 p-0"
    >
      {theme === "dark" ? (
        <Sun className="h-4 w-4" />
      ) : (
        <Moon className="h-4 w-4" />
      )}
    </Button>
  );
}
