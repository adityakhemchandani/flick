"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  applyThemeToDocument,
  getServerThemeSnapshot,
  getThemeSnapshot,
  saveTheme,
  subscribeTheme,
} from "@/lib/theme/storage";

/**
 * Toggles light/dark mode on `document.documentElement` and persists the preference.
 */
export function ThemeToggle() {
  // useSyncExternalStore keeps SSR hydration deterministic and satisfies React 19 set-state-in-effect.
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  // Keep <html> aligned with the resolved client theme (e.g., if invalid storage falls back to system preference).
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const handleToggle = () => {
    saveTheme(theme === "dark" ? "light" : "dark");
  };

  // Derive a single label so aria-label and native hover title stay identical (including deterministic SSR "Switch to dark mode").
  const toggleLabel =
    theme === "dark" ? "Switch to light mode" : "Switch to dark mode";

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={handleToggle}
      aria-label={toggleLabel}
      title={toggleLabel}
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
