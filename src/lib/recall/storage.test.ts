import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BLIND_RECALL_STORAGE_KEY,
  DEFAULT_BLIND_RECALL,
  getBlindRecallSnapshot,
  getServerBlindRecallSnapshot,
  loadBlindRecall,
  resetBlindRecallCache,
  saveBlindRecall,
  subscribeBlindRecall,
  toggleBlindRecall,
} from "@/lib/recall/storage";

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

describe("blind recall preference storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetBlindRecallCache();
  });

  it("defaults to false when localStorage is empty and on server snapshot", () => {
    expect(DEFAULT_BLIND_RECALL).toBe(false);
    expect(loadBlindRecall()).toBe(false);
    expect(getBlindRecallSnapshot()).toBe(false);
    expect(getServerBlindRecallSnapshot()).toBe(false);
  });

  it("persists and reloads valid enabled and disabled preferences", () => {
    saveBlindRecall(true);
    expect(window.localStorage.getItem(BLIND_RECALL_STORAGE_KEY)).toBe(
      "enabled",
    );
    expect(loadBlindRecall()).toBe(true);
    expect(getBlindRecallSnapshot()).toBe(true);

    saveBlindRecall(false);
    expect(window.localStorage.getItem(BLIND_RECALL_STORAGE_KEY)).toBe(
      "disabled",
    );
    expect(loadBlindRecall()).toBe(false);
    expect(getBlindRecallSnapshot()).toBe(false);
  });

  it("toggles between false and true and notifies subscribers", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeBlindRecall(listener);

    expect(toggleBlindRecall()).toBe(true);
    expect(getBlindRecallSnapshot()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    expect(toggleBlindRecall()).toBe(false);
    expect(getBlindRecallSnapshot()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    toggleBlindRecall();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("notifies subscribers and invalidates cache on cross-tab storage events", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeBlindRecall(listener);

    expect(getBlindRecallSnapshot()).toBe(false);

    window.localStorage.setItem(BLIND_RECALL_STORAGE_KEY, "enabled");
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: BLIND_RECALL_STORAGE_KEY,
        newValue: "enabled",
      }),
    );

    expect(listener).toHaveBeenCalledTimes(1);
    expect(getBlindRecallSnapshot()).toBe(true);

    // Unrelated storage key is ignored.
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "other.key",
        newValue: "disabled",
      }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    // Full storage clear (key === null) invalidates cache.
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getBlindRecallSnapshot()).toBe(false);

    unsubscribe();
  });

  it("falls back safely to false on invalid stored preference", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.localStorage.setItem(BLIND_RECALL_STORAGE_KEY, "true");

    expect(loadBlindRecall()).toBe(false);
    expect(getBlindRecallSnapshot()).toBe(false);
    // Cached snapshot read does not warn again.
    expect(getBlindRecallSnapshot()).toBe(false);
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
          expect(loadBlindRecall()).toBe(false);
          expect(getBlindRecallSnapshot()).toBe(false);
          saveBlindRecall(true);
          expect(getBlindRecallSnapshot()).toBe(true);
        },
      );

      resetBlindRecallCache();
      withLocalStorage(
        {
          get() {
            throw new Error("SecurityError: localStorage denied");
          },
          configurable: true,
        },
        () => {
          saveBlindRecall(true);
          expect(getBlindRecallSnapshot()).toBe(true);
        },
      );
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("preserves in-session toggles when window.localStorage is undefined (with and without prior read)", () => {
    withLocalStorage(
      { value: undefined, configurable: true, writable: true },
      () => {
        // Without a prior getBlindRecallSnapshot() read (cachedRaw === undefined):
        saveBlindRecall(true);
        expect(getBlindRecallSnapshot()).toBe(true);

        // After a prior snapshot read (cachedRaw === null):
        resetBlindRecallCache();
        expect(getBlindRecallSnapshot()).toBe(false);
        saveBlindRecall(true);
        expect(getBlindRecallSnapshot()).toBe(true);
        expect(toggleBlindRecall()).toBe(false);
        expect(getBlindRecallSnapshot()).toBe(false);
      },
    );
  });

  it("preserves in-session preference when setItem throws before any prior snapshot read or after storage event", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const readOnlyStorage = createMockStorage({
      length: 1,
      getItem(key: string) {
        return key === BLIND_RECALL_STORAGE_KEY ? "disabled" : null;
      },
      key() {
        return BLIND_RECALL_STORAGE_KEY;
      },
      setItem() {
        throw new Error("QuotaExceededError");
      },
    });

    try {
      withLocalStorage(
        { value: readOnlyStorage, configurable: true, writable: true },
        () => {
          // Before any prior getBlindRecallSnapshot() call (cachedRaw === undefined):
          saveBlindRecall(true);
          expect(getBlindRecallSnapshot()).toBe(true);

          // After a cross-tab storage event resets cachedRaw to undefined:
          const listener = vi.fn();
          const unsubscribe = subscribeBlindRecall(listener);
          window.dispatchEvent(
            new StorageEvent("storage", {
              key: BLIND_RECALL_STORAGE_KEY,
              newValue: "disabled",
            }),
          );
          saveBlindRecall(true);
          expect(getBlindRecallSnapshot()).toBe(true);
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
      const unsubA = subscribeBlindRecall(listenerA);
      const unsubB = subscribeBlindRecall(listenerB);

      const storageAdds = addSpy.mock.calls.filter(
        ([type]) => type === "storage",
      );
      expect(storageAdds).toHaveLength(1);

      window.localStorage.setItem(BLIND_RECALL_STORAGE_KEY, "enabled");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: BLIND_RECALL_STORAGE_KEY,
          newValue: "enabled",
        }),
      );
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(1);
      expect(getBlindRecallSnapshot()).toBe(true);

      // Unsubscribing one listener keeps the shared window listener active.
      unsubA();
      expect(
        removeSpy.mock.calls.filter(([type]) => type === "storage"),
      ).toHaveLength(0);

      window.localStorage.setItem(BLIND_RECALL_STORAGE_KEY, "disabled");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: BLIND_RECALL_STORAGE_KEY,
          newValue: "disabled",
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

  it("handles server environments safely when window is undefined", () => {
    vi.stubGlobal("window", undefined);
    try {
      expect(loadBlindRecall()).toBe(false);
      expect(getBlindRecallSnapshot()).toBe(false);
      saveBlindRecall(true);
      expect(getBlindRecallSnapshot()).toBe(false);

      const unsubscribe = subscribeBlindRecall(() => {});
      expect(() => unsubscribe()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
