import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { THEME_STORAGE_KEY, resetThemeCache } from "@/lib/theme/storage";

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

describe("ThemeToggle", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
    resetThemeCache();
  });

  afterEach(() => {
    document.documentElement.classList.remove("dark");
    resetThemeCache();
  });

  it("toggles between light and dark mode, syncing localStorage and documentElement", () => {
    render(<ThemeToggle />);

    const toDarkBtn = screen.getByRole("button", {
      name: "Switch to dark mode",
    });
    expect(toDarkBtn).toHaveAttribute("title", "Switch to dark mode");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    fireEvent.click(toDarkBtn);
    const toLightBtn = screen.getByRole("button", {
      name: "Switch to light mode",
    });
    expect(toLightBtn).toBeInTheDocument();
    expect(toLightBtn).toHaveAttribute("title", "Switch to light mode");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    fireEvent.click(toLightBtn);
    const backToDarkBtn = screen.getByRole("button", {
      name: "Switch to dark mode",
    });
    expect(backToDarkBtn).toBeInTheDocument();
    expect(backToDarkBtn).toHaveAttribute("title", "Switch to dark mode");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("falls back safely on invalid stored theme values", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.localStorage.setItem(THEME_STORAGE_KEY, "invalid-theme");

    try {
      render(<ThemeToggle />);
      const fallbackBtn = screen.getByRole("button", {
        name: "Switch to dark mode",
      });
      expect(fallbackBtn).toBeInTheDocument();
      expect(fallbackBtn).toHaveAttribute("title", "Switch to dark mode");
      expect(document.documentElement.classList.contains("dark")).toBe(false);
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("stays in sync and keeps toggling when localStorage setItem throws QuotaExceededError", () => {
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
          render(<ThemeToggle />);

          fireEvent.click(
            screen.getByRole("button", { name: "Switch to dark mode" }),
          );
          const quotaDarkBtn = screen.getByRole("button", {
            name: "Switch to light mode",
          });
          expect(quotaDarkBtn).toBeInTheDocument();
          expect(quotaDarkBtn).toHaveAttribute("title", "Switch to light mode");
          expect(document.documentElement.classList.contains("dark")).toBe(true);

          fireEvent.click(quotaDarkBtn);
          const quotaLightBtn = screen.getByRole("button", {
            name: "Switch to dark mode",
          });
          expect(quotaLightBtn).toBeInTheDocument();
          expect(quotaLightBtn).toHaveAttribute("title", "Switch to dark mode");
          expect(document.documentElement.classList.contains("dark")).toBe(
            false,
          );
        },
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("stays in sync and keeps toggling when localStorage getItem and setItem both throw", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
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
        throw new Error("SecurityError: setItem blocked");
      },
    };

    try {
      withLocalStorage(
        { value: throwingStorage, configurable: true, writable: true },
        () => {
          render(<ThemeToggle />);

          fireEvent.click(
            screen.getByRole("button", { name: "Switch to dark mode" }),
          );
          const quotaDarkBtn = screen.getByRole("button", {
            name: "Switch to light mode",
          });
          expect(quotaDarkBtn).toBeInTheDocument();
          expect(quotaDarkBtn).toHaveAttribute("title", "Switch to light mode");
          expect(document.documentElement.classList.contains("dark")).toBe(true);

          fireEvent.click(quotaDarkBtn);
          const quotaLightBtn = screen.getByRole("button", {
            name: "Switch to dark mode",
          });
          expect(quotaLightBtn).toBeInTheDocument();
          expect(quotaLightBtn).toHaveAttribute("title", "Switch to dark mode");
          expect(document.documentElement.classList.contains("dark")).toBe(
            false,
          );
        },
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("updates aria-label and documentElement class on cross-tab storage events", () => {
    render(<ThemeToggle />);

    expect(
      screen.getByRole("button", { name: "Switch to dark mode" }),
    ).toBeInTheDocument();
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    act(() => {
      window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "dark",
        }),
      );
    });

    const darkStorageBtn = screen.getByRole("button", {
      name: "Switch to light mode",
    });
    expect(darkStorageBtn).toBeInTheDocument();
    expect(darkStorageBtn).toHaveAttribute("title", "Switch to light mode");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    // Unrelated storage events leave theme unchanged.
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "unrelated.key",
          newValue: "light",
        }),
      );
    });
    const unchangedDarkBtn = screen.getByRole("button", {
      name: "Switch to light mode",
    });
    expect(unchangedDarkBtn).toBeInTheDocument();
    expect(unchangedDarkBtn).toHaveAttribute("title", "Switch to light mode");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    // Clearing storage in another tab (`key === null`) resets to system preference ("light").
    act(() => {
      window.localStorage.clear();
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    const resetLightBtn = screen.getByRole("button", {
      name: "Switch to dark mode",
    });
    expect(resetLightBtn).toBeInTheDocument();
    expect(resetLightBtn).toHaveAttribute("title", "Switch to dark mode");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("hydrates from stored dark theme and keeps toggling when setItem throws over existing storage", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storedDarkThrowingWrite: Storage = {
      get length() {
        return 1;
      },
      clear() {},
      getItem(key: string) {
        return key === THEME_STORAGE_KEY ? "dark" : null;
      },
      key(index: number) {
        return index === 0 ? THEME_STORAGE_KEY : null;
      },
      removeItem() {},
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };

    try {
      withLocalStorage(
        { value: storedDarkThrowingWrite, configurable: true, writable: true },
        () => {
          render(<ThemeToggle />);
          const hydratedDarkBtn = screen.getByRole("button", {
            name: "Switch to light mode",
          });
          expect(hydratedDarkBtn).toBeInTheDocument();
          expect(hydratedDarkBtn).toHaveAttribute(
            "title",
            "Switch to light mode",
          );
          expect(document.documentElement.classList.contains("dark")).toBe(
            true,
          );

          fireEvent.click(hydratedDarkBtn);
          const toggledLightBtn = screen.getByRole("button", {
            name: "Switch to dark mode",
          });
          expect(toggledLightBtn).toBeInTheDocument();
          expect(toggledLightBtn).toHaveAttribute(
            "title",
            "Switch to dark mode",
          );
          expect(document.documentElement.classList.contains("dark")).toBe(
            false,
          );
        },
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("renders deterministic SSR aria-label and title matching light mode and hydrates dark mode cleanly without mismatch", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    const html = renderToString(<ThemeToggle />);
    expect(html).toContain('aria-label="Switch to dark mode"');
    expect(html).toContain('title="Switch to dark mode"');

    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ThemeToggle />);
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();
      const hydratedBtn = within(container).getByRole("button", {
        name: "Switch to light mode",
      });
      expect(hydratedBtn).toHaveAttribute("title", "Switch to light mode");
      expect(document.documentElement.classList.contains("dark")).toBe(true);
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });
});
