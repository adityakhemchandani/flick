import { z } from "zod";

/**
 * Versioned `localStorage` key storing the persisted light/dark theme preference.
 */
export const THEME_STORAGE_KEY = "flick.theme.v1";

/**
 * Zod boundary schema validating persisted theme values from `localStorage`.
 */
export const ThemeSchema = z.enum(["light", "dark"]);

/**
 * Supported UI color theme (`"light"` or `"dark"`).
 */
export type Theme = z.infer<typeof ThemeSchema>;

/**
 * Server-safe default theme used during SSR and when `matchMedia` is unavailable.
 */
export const DEFAULT_THEME: Theme = "light";

const listeners = new Set<() => void>();
// Cache the last raw string and resolved theme so useSyncExternalStore gets a
// stable snapshot and retains in-session toggles if localStorage throws.
let cachedRaw: string | null | undefined;
let cachedSnapshot: Theme | undefined;

function getPreferredTheme(): Theme {
  if (typeof window === "undefined") {
    return DEFAULT_THEME;
  }

  try {
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } catch {
    // Fall back to light if matchMedia throws in restricted or synthetic environments.
    return DEFAULT_THEME;
  }
}

function parseStoredTheme(raw: string | null | undefined): Theme {
  if (raw === null || raw === undefined) {
    return getPreferredTheme();
  }

  const result = ThemeSchema.safeParse(raw);
  if (!result.success) {
    console.warn(
      "Invalid flick theme preference in localStorage; falling back to system preference.",
      { issues: result.error.issues.length },
    );
    return getPreferredTheme();
  }

  return result.data;
}

/**
 * Synchronizes the root `<html>` `.dark` class with the active theme.
 */
export function applyThemeToDocument(theme: Theme): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.classList.toggle("dark", theme === "dark");
}

/**
 * Loads the theme preference from localStorage, falling back to system preference
 * (or `"light"` on SSR) when absent, invalid, or unreadable.
 */
export function loadTheme(): Theme {
  if (typeof window === "undefined") {
    return DEFAULT_THEME;
  }

  try {
    // Optional chaining guards against Node 25 jsdom stubs where window.localStorage may be incomplete.
    const raw = window.localStorage?.getItem(THEME_STORAGE_KEY);
    return parseStoredTheme(raw);
  } catch (error) {
    console.warn("Failed to read flick theme from localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return getPreferredTheme();
  }
}

/**
 * Returns the server-safe initial theme snapshot for deterministic SSR hydration.
 */
export function getServerThemeSnapshot(): Theme {
  return DEFAULT_THEME;
}

/**
 * Returns a stable theme snapshot for `useSyncExternalStore`, falling back to
 * the in-memory snapshot when `localStorage` access throws.
 */
export function getThemeSnapshot(): Theme {
  if (typeof window === "undefined") {
    return DEFAULT_THEME;
  }

  try {
    // Guard both window.localStorage access and getItem so restricted browser
    // contexts (e.g., SecurityError in sandboxed iframes) fall back without crashing.
    const raw = window.localStorage?.getItem(THEME_STORAGE_KEY) ?? null;
    if (cachedSnapshot !== undefined && raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = parseStoredTheme(raw);
    return cachedSnapshot;
  } catch (error) {
    console.warn("Failed to read flick theme snapshot.", {
      error: error instanceof Error ? error.message : String(error),
    });
    // Preserve any prior in-session toggle; otherwise resolve system preference once.
    if (cachedSnapshot === undefined) {
      cachedSnapshot = getPreferredTheme();
    }
    return cachedSnapshot;
  }
}

function handleStorageEvent(event: StorageEvent): void {
  // `event.key === null` fires when another tab calls `localStorage.clear()`.
  if (event.key !== THEME_STORAGE_KEY && event.key !== null) {
    return;
  }

  cachedRaw = undefined;
  cachedSnapshot = undefined;
  applyThemeToDocument(getThemeSnapshot());

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Subscribes to theme updates from in-tab toggles and cross-tab `storage` events.
 */
export function subscribeTheme(listener: () => void): () => void {
  // Attach a single shared window storage listener while any subscriber is active
  // so cross-tab updates invalidate the cache and sync <html> exactly once.
  const shouldAttach = listeners.size === 0;
  listeners.add(listener);

  if (shouldAttach && typeof window !== "undefined") {
    window.addEventListener("storage", handleStorageEvent);
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorageEvent);
    }
  };
}

/**
 * Persists the theme to localStorage, syncs `document.documentElement`, and
 * notifies subscribers while retaining the in-memory snapshot if storage writes fail.
 */
export function saveTheme(theme: Theme): void {
  if (typeof window === "undefined") {
    return;
  }

  // Update the in-memory snapshot and DOM class before attempting persistence so
  // quota or security errors never drop in-session toggles or desync <html>.
  cachedSnapshot = theme;
  applyThemeToDocument(theme);

  try {
    const storage = window.localStorage;
    if (storage) {
      storage.setItem(THEME_STORAGE_KEY, theme);
      // Only align cachedRaw after persistence succeeds so storage errors
      // keep cachedRaw synced with what localStorage actually holds.
      cachedRaw = theme;
    } else if (cachedRaw === undefined) {
      // Match the null raw value getThemeSnapshot() reads when localStorage is unavailable.
      cachedRaw = null;
    }
  } catch (error) {
    console.warn("Failed to save flick theme to localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    // If saveTheme runs before the first getThemeSnapshot() and setItem fails while
    // getItem succeeds, align cachedRaw with storage so the next snapshot keeps cachedSnapshot.
    if (cachedRaw === undefined) {
      try {
        cachedRaw = window.localStorage?.getItem(THEME_STORAGE_KEY) ?? null;
      } catch {
        // Leave cachedRaw undefined; getThemeSnapshot catches getItem and returns cachedSnapshot.
      }
    }
  }

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Toggles the theme between `"light"` and `"dark"` and returns the new theme.
 */
export function toggleTheme(): Theme {
  const next: Theme = getThemeSnapshot() === "dark" ? "light" : "dark";
  saveTheme(next);
  return next;
}

/**
 * Resets the internal theme snapshot cache (useful for isolated tests).
 */
export function resetThemeCache(): void {
  cachedRaw = undefined;
  cachedSnapshot = undefined;
}
