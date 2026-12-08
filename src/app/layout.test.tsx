import { isValidElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RootLayout from "@/app/layout";
import {
  THEME_STORAGE_KEY,
  loadTheme,
  resetThemeCache,
} from "@/lib/theme/storage";

vi.mock("next/font/google", () => ({
  Geist: () => ({ variable: "--font-geist-sans" }),
  Geist_Mono: () => ({ variable: "--font-geist-mono" }),
  Capriola: () => ({ variable: "--font-display" }),
}));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function findInlineScriptHtml(node: unknown): string | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findInlineScriptHtml(child);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }

  if (!isValidElement(node) || !isRecord(node.props)) {
    return null;
  }

  if (node.type === "script" && isRecord(node.props.dangerouslySetInnerHTML)) {
    const html = node.props.dangerouslySetInnerHTML.__html;
    if (typeof html === "string") {
      return html;
    }
  }

  return findInlineScriptHtml(node.props.children);
}

function getThemeInitScript(): string {
  const tree = RootLayout({
    children: null,
    params: Promise.resolve({}),
  });
  const script = findInlineScriptHtml(tree);
  if (!script) {
    throw new Error("Expected RootLayout to render an inline theme init script.");
  }
  return script;
}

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

describe("RootLayout pre-paint THEME_INIT_SCRIPT", () => {
  const script = getThemeInitScript();

  function runThemeInitScript(): void {
    new Function(script)();
  }

  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
    resetThemeCache();
  });

  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
    resetThemeCache();
  });

  it.each<{
    label: string;
    stored: string | null;
    prefersDark: boolean;
    expectedDark: boolean;
  }>([
    { label: '"dark" with light OS preference', stored: "dark", prefersDark: false, expectedDark: true },
    { label: '"dark" with dark OS preference', stored: "dark", prefersDark: true, expectedDark: true },
    { label: '"light" with light OS preference', stored: "light", prefersDark: false, expectedDark: false },
    { label: '"light" with dark OS preference', stored: "light", prefersDark: true, expectedDark: false },
    { label: "null (unset) with light OS preference", stored: null, prefersDark: false, expectedDark: false },
    { label: "null (unset) with dark OS preference", stored: null, prefersDark: true, expectedDark: true },
    { label: 'empty string "" with light OS preference', stored: "", prefersDark: false, expectedDark: false },
    { label: 'empty string "" with dark OS preference', stored: "", prefersDark: true, expectedDark: true },
    { label: 'invalid "sepia" with light OS preference', stored: "sepia", prefersDark: false, expectedDark: false },
    { label: 'invalid "sepia" with dark OS preference', stored: "sepia", prefersDark: true, expectedDark: true },
    { label: 'invalid "system" with light OS preference', stored: "system", prefersDark: false, expectedDark: false },
    { label: 'invalid "system" with dark OS preference', stored: "system", prefersDark: true, expectedDark: true },
    { label: 'case-mismatched "DARK" with light OS preference', stored: "DARK", prefersDark: false, expectedDark: false },
    { label: 'case-mismatched "LIGHT" with dark OS preference', stored: "LIGHT", prefersDark: true, expectedDark: true },
    { label: 'JSON-quoted "\\"dark\\"" with light OS preference', stored: '"dark"', prefersDark: false, expectedDark: false },
  ])(
    "matches ThemeSchema/parseStoredTheme for $label",
    ({ stored, prefersDark, expectedDark }) => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      const restoreMatchMedia = mockPrefersDark(prefersDark);
      try {
        if (stored !== null) {
          window.localStorage.setItem(THEME_STORAGE_KEY, stored);
        }

        runThemeInitScript();

        expect(document.documentElement.classList.contains("dark")).toBe(
          expectedDark,
        );
        // Lock 1:1 pre-paint and post-hydration theme resolution parity so neither flashes on mount.
        expect(loadTheme() === "dark").toBe(expectedDark);
      } finally {
        restoreMatchMedia();
        warnSpy.mockRestore();
      }
    },
  );

  it("falls back to OS preference when localStorage.getItem throws", () => {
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
      setItem() {},
    };

    const restoreDark = mockPrefersDark(true);
    try {
      withLocalStorage(
        { value: throwingStorage, configurable: true, writable: true },
        () => {
          expect(() => runThemeInitScript()).not.toThrow();
          expect(document.documentElement.classList.contains("dark")).toBe(true);
        },
      );
    } finally {
      restoreDark();
    }

    document.documentElement.classList.remove("dark");
    const restoreLight = mockPrefersDark(false);
    try {
      withLocalStorage(
        { value: throwingStorage, configurable: true, writable: true },
        () => {
          expect(() => runThemeInitScript()).not.toThrow();
          expect(document.documentElement.classList.contains("dark")).toBe(false);
        },
      );
    } finally {
      restoreLight();
    }
  });

  it("falls back to OS preference when window.localStorage getter throws or is undefined", () => {
    const restoreDark = mockPrefersDark(true);
    try {
      withLocalStorage(
        {
          get() {
            throw new Error("SecurityError: localStorage denied");
          },
          configurable: true,
        },
        () => {
          expect(() => runThemeInitScript()).not.toThrow();
          expect(document.documentElement.classList.contains("dark")).toBe(true);
        },
      );

      document.documentElement.classList.remove("dark");

      withLocalStorage(
        { value: undefined, configurable: true, writable: true },
        () => {
          expect(() => runThemeInitScript()).not.toThrow();
          expect(document.documentElement.classList.contains("dark")).toBe(true);
        },
      );
    } finally {
      restoreDark();
    }
  });

  it("still applies stored dark theme and does not throw when matchMedia throws", () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => {
        throw new Error("matchMedia unsupported");
      },
    });

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
      expect(() => runThemeInitScript()).not.toThrow();
      expect(document.documentElement.classList.contains("dark")).toBe(true);

      document.documentElement.classList.remove("dark");
      window.localStorage.setItem(THEME_STORAGE_KEY, "sepia");
      expect(() => runThemeInitScript()).not.toThrow();
      expect(document.documentElement.classList.contains("dark")).toBe(false);

      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: undefined,
      });
      expect(() => runThemeInitScript()).not.toThrow();
      expect(document.documentElement.classList.contains("dark")).toBe(false);
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });
});
