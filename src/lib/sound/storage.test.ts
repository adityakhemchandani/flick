import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SOUND_PREFERENCE,
  SOUND_STORAGE_KEY,
  getServerSoundPreferenceSnapshot,
  getSoundPreferenceSnapshot,
  isSoundMuted,
  loadSoundPreference,
  resetSoundPreferenceCache,
  saveSoundPreference,
  subscribeSoundPreference,
  toggleSoundPreference,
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

describe("sound preference storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSoundPreferenceCache();
  });

  it("defaults to enabled when localStorage is empty and on server snapshot", () => {
    expect(DEFAULT_SOUND_PREFERENCE).toBe("enabled");
    expect(loadSoundPreference()).toBe("enabled");
    expect(getSoundPreferenceSnapshot()).toBe("enabled");
    expect(getServerSoundPreferenceSnapshot()).toBe("enabled");
    expect(isSoundMuted()).toBe(false);
  });

  it("persists and reloads valid muted and enabled preferences", () => {
    saveSoundPreference("muted");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
    expect(loadSoundPreference()).toBe("muted");
    expect(getSoundPreferenceSnapshot()).toBe("muted");
    expect(isSoundMuted()).toBe(true);

    saveSoundPreference("enabled");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("enabled");
    expect(loadSoundPreference()).toBe("enabled");
    expect(getSoundPreferenceSnapshot()).toBe("enabled");
    expect(isSoundMuted()).toBe(false);
  });

  it("toggles between enabled and muted and notifies subscribers", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSoundPreference(listener);

    expect(toggleSoundPreference()).toBe("muted");
    expect(isSoundMuted()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    expect(toggleSoundPreference()).toBe("enabled");
    expect(isSoundMuted()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    toggleSoundPreference();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("notifies subscribers and invalidates cache on cross-tab storage events", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSoundPreference(listener);

    expect(getSoundPreferenceSnapshot()).toBe("enabled");

    window.localStorage.setItem(SOUND_STORAGE_KEY, "muted");
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: SOUND_STORAGE_KEY,
        newValue: "muted",
      }),
    );

    expect(listener).toHaveBeenCalledTimes(1);
    expect(getSoundPreferenceSnapshot()).toBe("muted");

    // Unrelated storage key is ignored
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "other.key",
        newValue: "foo",
      }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    // Full storage clear (key === null) invalidates cache
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getSoundPreferenceSnapshot()).toBe("enabled");

    unsubscribe();
  });

  it("falls back safely to enabled on invalid stored preference", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.localStorage.setItem(SOUND_STORAGE_KEY, "invalid-value");

    expect(loadSoundPreference()).toBe("enabled");
    expect(getSoundPreferenceSnapshot()).toBe("enabled");
    // Cached snapshot read does not warn again
    expect(getSoundPreferenceSnapshot()).toBe("enabled");
    expect(warnSpy).toHaveBeenCalledTimes(2);

    warnSpy.mockRestore();
  });

  it("handles localStorage read/write and getter errors while preserving in-session state", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const throwingStorage = createMockStorage({
      getItem() {
        throw new Error("Quota or security error");
      },
      setItem() {
        throw new Error("Quota exceeded");
      },
    });

    try {
      withLocalStorage(
        { value: throwingStorage, configurable: true, writable: true },
        () => {
          expect(loadSoundPreference()).toBe("enabled");
          expect(getSoundPreferenceSnapshot()).toBe("enabled");
          saveSoundPreference("muted");
          expect(getSoundPreferenceSnapshot()).toBe("muted");
          expect(isSoundMuted()).toBe(true);
        },
      );

      resetSoundPreferenceCache();
      withLocalStorage(
        {
          get() {
            throw new Error("SecurityError: localStorage denied");
          },
          configurable: true,
        },
        () => {
          saveSoundPreference("muted");
          expect(getSoundPreferenceSnapshot()).toBe("muted");
        },
      );
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("preserves in-session mute toggles when window.localStorage is undefined (with and without prior read)", () => {
    withLocalStorage(
      { value: undefined, configurable: true, writable: true },
      () => {
        // Without a prior getSoundPreferenceSnapshot() read (cachedRaw === undefined):
        saveSoundPreference("muted");
        expect(getSoundPreferenceSnapshot()).toBe("muted");
        expect(isSoundMuted()).toBe(true);

        // After a prior snapshot read (cachedRaw === null):
        resetSoundPreferenceCache();
        expect(getSoundPreferenceSnapshot()).toBe("enabled");
        saveSoundPreference("muted");
        expect(getSoundPreferenceSnapshot()).toBe("muted");
        expect(toggleSoundPreference()).toBe("enabled");
        expect(getSoundPreferenceSnapshot()).toBe("enabled");
      },
    );
  });

  it("preserves in-session preference when setItem throws before any prior snapshot read or after storage event", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const readOnlyStorage = createMockStorage({
      length: 1,
      getItem(key: string) {
        return key === SOUND_STORAGE_KEY ? "enabled" : null;
      },
      key() {
        return SOUND_STORAGE_KEY;
      },
      setItem() {
        throw new Error("QuotaExceededError");
      },
    });

    try {
      withLocalStorage(
        { value: readOnlyStorage, configurable: true, writable: true },
        () => {
          // Before any prior getSoundPreferenceSnapshot() call (cachedRaw === undefined):
          saveSoundPreference("muted");
          expect(getSoundPreferenceSnapshot()).toBe("muted");
          expect(isSoundMuted()).toBe(true);

          // After a cross-tab storage event resets cachedRaw to undefined:
          const listener = vi.fn();
          const unsubscribe = subscribeSoundPreference(listener);
          window.dispatchEvent(
            new StorageEvent("storage", {
              key: SOUND_STORAGE_KEY,
              newValue: "enabled",
            }),
          );
          saveSoundPreference("muted");
          expect(getSoundPreferenceSnapshot()).toBe("muted");
          unsubscribe();
        },
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("uses a single shared window storage listener across multiple subscribers", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const listenerA = vi.fn();
    const listenerB = vi.fn();

    try {
      const unsubA = subscribeSoundPreference(listenerA);
      const unsubB = subscribeSoundPreference(listenerB);

      const storageAdds = addSpy.mock.calls.filter(
        ([type]) => type === "storage",
      );
      expect(storageAdds).toHaveLength(1);

      window.localStorage.setItem(SOUND_STORAGE_KEY, "muted");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: SOUND_STORAGE_KEY,
          newValue: "muted",
        }),
      );
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(1);
      expect(getSoundPreferenceSnapshot()).toBe("muted");

      // Unsubscribing one listener keeps the shared window listener active.
      unsubA();
      expect(
        removeSpy.mock.calls.filter(([type]) => type === "storage"),
      ).toHaveLength(0);

      window.localStorage.setItem(SOUND_STORAGE_KEY, "enabled");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: SOUND_STORAGE_KEY,
          newValue: "enabled",
        }),
      );
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(2);

      // Unsubscribing the final listener detaches the shared window listener once.
      unsubB();
      unsubB();
      expect(
        removeSpy.mock.calls.filter(([type]) => type === "storage"),
      ).toHaveLength(1);
    } finally {
      addSpy.mockRestore();
      removeSpy.mockRestore();
    }
  });
});
