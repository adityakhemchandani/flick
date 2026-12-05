import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SoundToggle } from "@/components/ui/SoundToggle";
import {
  SOUND_STORAGE_KEY,
  resetSoundPreferenceCache,
} from "@/lib/sound";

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

function createMockStorage(overrides: Partial<Storage>): Storage {
  return {
    length: 0,
    clear() {},
    getItem() {
      return null;
    },
    key() {
      return null;
    },
    removeItem() {},
    setItem() {},
    ...overrides,
  };
}

describe("SoundToggle", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSoundPreferenceCache();
  });

  afterEach(() => {
    resetSoundPreferenceCache();
  });

  it("toggles between enabled and muted, syncing localStorage and aria attributes", () => {
    render(<SoundToggle />);

    const muteBtn = screen.getByRole("button", { name: "Mute sound effects" });
    expect(muteBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(muteBtn);
    const unmuteBtn = screen.getByRole("button", {
      name: "Unmute sound effects",
    });
    expect(unmuteBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");

    fireEvent.click(unmuteBtn);
    const muteAgainBtn = screen.getByRole("button", {
      name: "Mute sound effects",
    });
    expect(muteAgainBtn).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("enabled");
  });

  it("stays in sync and keeps toggling when localStorage setItem throws QuotaExceededError", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const readOnlyStorage = createMockStorage({
      setItem() {
        throw new Error("QuotaExceededError");
      },
    });

    try {
      withLocalStorage(
        { value: readOnlyStorage, configurable: true, writable: true },
        () => {
          render(<SoundToggle />);

          fireEvent.click(
            screen.getByRole("button", { name: "Mute sound effects" }),
          );
          const unmuteBtn = screen.getByRole("button", {
            name: "Unmute sound effects",
          });
          expect(unmuteBtn).toHaveAttribute("aria-pressed", "true");

          fireEvent.click(unmuteBtn);
          const muteBtn = screen.getByRole("button", {
            name: "Mute sound effects",
          });
          expect(muteBtn).toHaveAttribute("aria-pressed", "false");
        },
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("stays in sync when both getItem and setItem throw or stored preference is muted", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const throwingStorage = createMockStorage({
      getItem() {
        throw new Error("SecurityError: getItem blocked");
      },
      setItem() {
        throw new Error("SecurityError: setItem blocked");
      },
    });
    const storedMutedThrowingWrite = createMockStorage({
      length: 1,
      getItem(key: string) {
        return key === SOUND_STORAGE_KEY ? "muted" : null;
      },
      setItem() {
        throw new Error("QuotaExceededError");
      },
    });

    try {
      withLocalStorage(
        { value: throwingStorage, configurable: true, writable: true },
        () => {
          const view = render(<SoundToggle />);
          fireEvent.click(
            screen.getByRole("button", { name: "Mute sound effects" }),
          );
          expect(
            screen.getByRole("button", { name: "Unmute sound effects" }),
          ).toHaveAttribute("aria-pressed", "true");
          view.unmount();
        },
      );

      resetSoundPreferenceCache();
      withLocalStorage(
        { value: storedMutedThrowingWrite, configurable: true, writable: true },
        () => {
          render(<SoundToggle />);
          const unmuteBtn = screen.getByRole("button", {
            name: "Unmute sound effects",
          });
          expect(unmuteBtn).toHaveAttribute("aria-pressed", "true");

          fireEvent.click(unmuteBtn);
          expect(
            screen.getByRole("button", { name: "Mute sound effects" }),
          ).toHaveAttribute("aria-pressed", "false");
        },
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("keeps toggling when window.localStorage is undefined", () => {
    withLocalStorage(
      { value: undefined, configurable: true, writable: true },
      () => {
        render(<SoundToggle />);

        fireEvent.click(
          screen.getByRole("button", { name: "Mute sound effects" }),
        );
        const unmuteBtn = screen.getByRole("button", {
          name: "Unmute sound effects",
        });
        expect(unmuteBtn).toHaveAttribute("aria-pressed", "true");

        fireEvent.click(unmuteBtn);
        expect(
          screen.getByRole("button", { name: "Mute sound effects" }),
        ).toHaveAttribute("aria-pressed", "false");
      },
    );
  });

  it("syncs aria state on cross-tab storage events and ignores unrelated keys", () => {
    render(<SoundToggle />);

    expect(
      screen.getByRole("button", { name: "Mute sound effects" }),
    ).toHaveAttribute("aria-pressed", "false");

    act(() => {
      window.localStorage.setItem(SOUND_STORAGE_KEY, "muted");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: SOUND_STORAGE_KEY,
          newValue: "muted",
        }),
      );
    });

    expect(
      screen.getByRole("button", { name: "Unmute sound effects" }),
    ).toHaveAttribute("aria-pressed", "true");

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "unrelated.key",
          newValue: "enabled",
        }),
      );
    });
    expect(
      screen.getByRole("button", { name: "Unmute sound effects" }),
    ).toHaveAttribute("aria-pressed", "true");

    act(() => {
      window.localStorage.clear();
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    expect(
      screen.getByRole("button", { name: "Mute sound effects" }),
    ).toHaveAttribute("aria-pressed", "false");
  });
});
