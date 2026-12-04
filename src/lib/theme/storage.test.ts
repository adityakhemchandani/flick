import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getServerThemeSnapshot,
  getThemeSnapshot,
  loadTheme,
  resetThemeCache,
  saveTheme,
  subscribeTheme,
  toggleTheme,
} from "@/lib/theme/storage";

function mockPrefersDark(matches: boolean): () => void {
  const originalMatchMedia = window.matchMedia;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query === "(prefers-color-scheme: dark)" ? matches : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
  return () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  };
}

function withLocalStorage(
  descriptor: PropertyDescriptor,
  run: () => void,
): void {
  const original = Object.getOwnPropertyDescriptor(window, "localStorage");
  Object.defineProperty(window, "localStorage", descriptor);
  try {
    run();
  } finally {
    if (original) {
      Object.defineProperty(window, "localStorage", original);
    }
  }
}

describe("theme storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
    resetThemeCache();
  });

  afterEach(() => {
    document.documentElement.classList.remove("dark");
    resetThemeCache();
  });

  it("defaults to light when empty and prefers-color-scheme is light, and returns light on server snapshot", () => {
    expect(DEFAULT_THEME).toBe("light");
    expect(getServerThemeSnapshot()).toBe("light");
    expect(loadTheme()).toBe("light");
    expect(getThemeSnapshot()).toBe("light");
  });

  it("falls back to dark when storage is empty and prefers-color-scheme is dark", () => {
    const restoreMatchMedia = mockPrefersDark(true);
    try {
      expect(loadTheme()).toBe("dark");
      expect(getThemeSnapshot()).toBe("dark");
    } finally {
      restoreMatchMedia();
    }
  });

  it("persists valid themes, updates documentElement class, and toggles cleanly", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeTheme(listener);

    saveTheme("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(getThemeSnapshot()).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    expect(toggleTheme()).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(getThemeSnapshot()).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    saveTheme("dark");
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid stored values via Zod and falls back to system preference", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const restoreMatchMedia = mockPrefersDark(true);
    window.localStorage.setItem(THEME_STORAGE_KEY, "sepia");

    try {
      expect(loadTheme()).toBe("dark");
      expect(getThemeSnapshot()).toBe("dark");
      // Second snapshot read uses cached value without logging another warning.
      expect(getThemeSnapshot()).toBe("dark");
      expect(warnSpy).toHaveBeenCalledTimes(2);
    } finally {
      restoreMatchMedia();
      warnSpy.mockRestore();
    }
  });

  it("syncs snapshot, subscribers, and documentElement on cross-tab storage events", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeTheme(listener);

    expect(getThemeSnapshot()).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: THEME_STORAGE_KEY,
        newValue: "dark",
      }),
    );

    expect(listener).toHaveBeenCalledTimes(1);
    expect(getThemeSnapshot()).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    // Unrelated keys must be ignored.
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "other.key",
        newValue: "light",
      }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    // Full storage clear (`key === null`) resets snapshot and DOM to system preference.
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getThemeSnapshot()).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    unsubscribe();
  });

  it("preserves in-session toggles when both getItem and setItem throw", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const unsubscribe = subscribeTheme(listener);
    const throwingStorage: Storage = {
      get length() {
        return 0;
      },
      clear() {},
      getItem() {
        throw new Error("SecurityError: getItem blocked");
      },
      key() {
        return null;
      },
      removeItem() {},
      setItem() {
        throw new Error("QuotaExceededError: setItem blocked");
      },
    };

    try {
      withLocalStorage(
        { value: throwingStorage, configurable: true, writable: true },
        () => {
          expect(getThemeSnapshot()).toBe("light");

          saveTheme("dark");
          expect(getThemeSnapshot()).toBe("dark");
          expect(document.documentElement.classList.contains("dark")).toBe(true);
          expect(listener).toHaveBeenCalledTimes(1);

          saveTheme("light");
          expect(getThemeSnapshot()).toBe("light");
          expect(document.documentElement.classList.contains("dark")).toBe(
            false,
          );
          expect(listener).toHaveBeenCalledTimes(2);
        },
      );
    } finally {
      unsubscribe();
      warnSpy.mockRestore();
    }
  });

  it("handles a throwing window.localStorage getter while honoring initial dark system preference", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const restoreMatchMedia = mockPrefersDark(true);

    try {
      withLocalStorage(
        {
          get() {
            throw new Error("SecurityError: localStorage denied");
          },
          configurable: true,
        },
        () => {
          expect(getThemeSnapshot()).toBe("dark");
          saveTheme("light");
          expect(getThemeSnapshot()).toBe("light");
          expect(document.documentElement.classList.contains("dark")).toBe(
            false,
          );
        },
      );
    } finally {
      restoreMatchMedia();
      warnSpy.mockRestore();
    }
  });

  it("retains in-session theme when setItem throws QuotaExceededError while getItem still succeeds", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const readOnlyStorage: Storage = {
      get length() {
        return 0;
      },
      clear() {},
      getItem() {
        return null;
      },
      key() {
        return null;
      },
      removeItem() {},
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };

    try {
      withLocalStorage(
        { value: readOnlyStorage, configurable: true, writable: true },
        () => {
          // Even before any prior getThemeSnapshot() call, saveTheme keeps cachedRaw aligned.
          saveTheme("dark");
          expect(getThemeSnapshot()).toBe("dark");
          expect(document.documentElement.classList.contains("dark")).toBe(true);

          saveTheme("light");
          expect(getThemeSnapshot()).toBe("light");
          expect(document.documentElement.classList.contains("dark")).toBe(
            false,
          );
        },
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("handles undefined window.localStorage and throwing matchMedia safely", () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => {
        throw new Error("matchMedia unsupported");
      },
    });

    try {
      withLocalStorage(
        { value: undefined, configurable: true, writable: true },
        () => {
          expect(getThemeSnapshot()).toBe("light");
          saveTheme("dark");
          expect(getThemeSnapshot()).toBe("dark");
          expect(document.documentElement.classList.contains("dark")).toBe(true);

          applyThemeToDocument("light");
          expect(document.documentElement.classList.contains("dark")).toBe(false);
        },
      );
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });
});
