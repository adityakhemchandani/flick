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

  it("handles localStorage read and write errors gracefully without throwing", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      window,
      "localStorage",
    );
    const throwingStorage: Storage = {
      get length() {
        return 0;
      },
      clear() {},
      getItem() {
        throw new Error("Quota or security error");
      },
      key() {
        return null;
      },
      removeItem() {},
      setItem() {
        throw new Error("Quota exceeded");
      },
    };

    Object.defineProperty(window, "localStorage", {
      value: throwingStorage,
      configurable: true,
      writable: true,
    });

    try {
      expect(() => loadSoundPreference()).not.toThrow();
      expect(loadSoundPreference()).toBe("enabled");
      expect(() => getSoundPreferenceSnapshot()).not.toThrow();
      expect(() => saveSoundPreference("muted")).not.toThrow();
      expect(warnSpy).toHaveBeenCalledTimes(4);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, "localStorage", originalDescriptor);
      }
      warnSpy.mockRestore();
    }
  });
});
